"""Teste sequencial de previsões para jogos simples. Apenas biblioteca padrão."""

import argparse
import hashlib
import json
import math
from collections import Counter
from datetime import date
from itertools import combinations, product
from pathlib import Path
from random import Random
from statistics import NormalDist, mean, stdev


HISTORICO = Path(__file__).resolve().parents[3] / "web/src/data/history"
CORTE_PUBLICO = "2026-12-09"
HORIZONTE = 200
LIMIAR = 60
MODALIDADES = {
    "megasena": (((60, 6),), 3063, "c8ba05bd22ce09028caa2f797b58eacbb07dc53961ad9b42374b444ce6d930ee"),
    "quina": (((80, 5),), 7149, "d39b2497f83aa87352d063841bb99f390d6b274952739e37eb7abdaeab14e76e"),
    "maismilionaria": (((50, 6), (6, 2)), 393, "06b51bbef42e3c77de6c37b5fd25d289e13337807e0d91735b75463538ca52c6"),
}


def ler(pasta, nome):
    urnas, total, esperado = MODALIDADES[nome]
    dados = json.loads((pasta / (nome + ".json")).read_bytes())
    prefixo = json.dumps(dados[:total], separators=(",", ":")).encode()
    if hashlib.sha256(prefixo).hexdigest() != esperado:
        raise ValueError(f"{nome}: o histórico diverge do prefixo congelado em d254065")
    for numero, linha in enumerate(dados, 1):
        if len(linha) != 2 + len(urnas) or type(linha[0]) is not int or linha[0] != numero:
            raise ValueError(f"{nome}: registro incompatível no concurso {numero}")
        if date.fromisoformat(linha[1]).isoformat() != linha[1]:
            raise ValueError(f"{nome}: data fora do formato ISO no concurso {numero}")
        for valores, (n, k) in zip(linha[2:], urnas, strict=True):
            if (len(valores) != k or any(type(x) is not int or not 1 <= x <= n for x in valores)
                    or len(set(valores)) != k):
                raise ValueError(f"{nome}: urna inválida no concurso {numero}")
    return dados


def grupo_fixo(treino, coluna, n, k):
    contagem = Counter(x for linha in treino for x in linha[coluna])
    return set(sorted(range(1, n + 1), key=lambda x: (-contagem[x], x))[:k])


def tabela_log_razoes(n, k, theta):
    """log₂[Q(S)/U(S)] indexado por h. O grupo marcado tem tamanho k."""
    z = sum(math.comb(k, j) * math.comb(n-k, k-j) * theta**j
            for j in range(max(0, 2*k-n), k+1))
    base = math.log2(math.comb(n, k) / z)
    return [base + h * math.log2(theta) for h in range(k+1)]


def mistura_bits(acumulados, componentes):
    # 0 = uniforme, 1/2 = grupo fixo +/−, 3/4 = concurso anterior +/−.
    logs = [sum(urna[i] for urna, i in zip(acumulados, modelo, strict=True))
            for modelo in componentes]
    maior = max(logs)
    return maior + math.log2(sum(2**(x-maior) for x in logs) / len(logs))


def diagnostico(acertos, n, k):
    teorico = k*k / n
    m = len(acertos)
    observado = mean(acertos) if m else None
    intervalo = None
    if m >= 2:
        margem = NormalDist().inv_cdf(1 - 0.05/8) * stdev(acertos) / math.sqrt(m)
        intervalo = [observado - teorico - margem, observado - teorico + margem]
    return dict(media_observada=observado, media_uniforme=teorico, intervalo_delta=intervalo)


def poder_grupo_conhecido(n, k):
    """Sensibilidade no horizonte fixo, para uma alternativa simples conhecida."""
    theta = 4/3
    pesos = [math.comb(k, h)*math.comb(n-k, k-h)*theta**h for h in range(k+1)]
    z = sum(pesos)
    probabilidades = [p/z for p in pesos]
    # Convolução da quantidade de elementos marcados em sorteios independentes.
    massa = [1.0]
    for _ in range(HORIZONTE):
        nova = [0.0]*(len(massa)+k)
        for h, p in enumerate(probabilidades):
            for total, q in enumerate(massa):
                nova[total+h] += p*q
        massa = nova
    base = tabela_log_razoes(n, k, theta)[0] * HORIZONTE
    return sum(q for h, q in enumerate(massa) if base+h*math.log2(theta) >= math.log2(LIMIAR))


def avaliar(dados, urnas, corte, *, futuro=False):
    treino = dados[:corte]
    fixos = [grupo_fixo(treino, i+2, n, k) for i, (n, k) in enumerate(urnas)]
    anteriores = list(map(set, treino[-1][2:]))
    data_anterior = max(linha[1] for linha in treino)
    tabelas = [(tabela_log_razoes(n, k, 4/3), tabela_log_razoes(n, k, 3/4)) for n, k in urnas]
    componentes = [indices for indices in product(range(5), repeat=len(urnas)) if any(indices)]
    acumulados = [[0.0]*5 for _ in urnas]
    acertos = [[] for _ in urnas]
    excluidos = []
    inicio = fim = primeiro_alerta = None
    completos = pontuados = aquecimento = 0
    pico = bits = 0.0
    for linha in dados[corte:]:
        concurso, dia, *bolas = linha
        if dia <= data_anterior:
            excluidos.append(concurso)
            continue
        data_anterior = dia
        realizados = list(map(set, bolas))
        if futuro and dia <= CORTE_PUBLICO:
            aquecimento += 1
            anteriores = realizados
            continue
        for i, sorteio in enumerate(realizados):
            h_fixo = len(sorteio & fixos[i])
            h_anterior = len(sorteio & anteriores[i])
            favor, contra = tabelas[i]
            for j, aumento in enumerate((favor[h_fixo], contra[h_fixo],
                                         favor[h_anterior], contra[h_anterior]), 1):
                acumulados[i][j] += aumento
            acertos[i].append(h_fixo)
        bits = mistura_bits(acumulados, componentes)
        if primeiro_alerta is None and bits >= math.log2(LIMIAR):
            primeiro_alerta = concurso
        pico = max(pico, bits)
        completos += realizados == fixos
        pontuados += 1
        inicio = inicio or concurso
        fim = concurso
        anteriores = realizados
        if futuro and pontuados == HORIZONTE:
            break
    estado = "retrospectivo"
    if futuro:
        estado = "aguardando concursos" if pontuados < HORIZONTE else "janela encerrada"
    return dict(estado=estado, treino=corte, primeiro=inicio, ultimo=fim,
                avaliados=pontuados, excluidos_por_data=excluidos, aquecimento=aquecimento,
                espaco=math.prod(math.comb(n, k) for n, k in urnas),
                log2_e_final=bits, log2_e_max=pico, primeiro_alerta=primeiro_alerta,
                bits_por_concurso=bits/pontuados if pontuados else None,
                criterio_futuro=(bits >= math.log2(LIMIAR) and bits/HORIZONTE >= math.log2(1.01))
                if futuro and pontuados == HORIZONTE else None,
                bilhete_fixo=dict(integrais=completos, urnas=[
                    diagnostico(serie, n, k) for serie, (n, k) in zip(acertos, urnas, strict=True)]))


def controles():
    # Enumeração independente da soma combinatória.
    espaco = list(combinations(range(1, 8), 3))
    marcado = {1, 2, 3}
    for theta in (1, 4/3, 3/4):
        tabela = tabela_log_razoes(7, 3, theta)
        total = sum(2**tabela[len(marcado.intersection(s))] for s in espaco) / len(espaco)
        if not math.isclose(total, 1, abs_tol=1e-12):
            raise ValueError("Falha na normalização da urna")
    # Média dos 24 produtos em duas urnas com razões acumuladas conhecidas.
    valores = [1, 2, 3, 4, 5], [1, 4, 2, 3, 5]
    modelos = [m for m in product(range(5), repeat=2) if any(m)]
    esperado = (sum(valores[0])*sum(valores[1])-1)/24
    logs = [[math.log2(x) for x in urna] for urna in valores]
    if not math.isclose(2**mistura_bits(logs, modelos), esperado, rel_tol=1e-12):
        raise ValueError("Falha na mistura conjunta")
    # Sorteios independentes entre concursos, sem reposição dentro de cada um.
    painel = {}
    for nome, theta in (("uniforme", 1.0), ("vies_conhecido", 4/3)):
        rng = Random(20261209)
        pesos = [theta**len(marcado.intersection(s)) for s in espaco]
        sorteios = rng.choices(espaco, weights=pesos, k=1200)
        linhas = [[i+1, date.fromordinal(730120+i).isoformat(), s] for i, s in enumerate(sorteios)]
        r = avaliar(linhas, ((7, 3),), 400)
        painel[nome] = {k: r[k] for k in ("avaliados", "primeiro_alerta", "bits_por_concurso")}
    if painel["vies_conhecido"]["primeiro_alerta"] is None:
        raise ValueError("Controle positivo não detectado. Suspender interpretação.")
    return painel


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dados", type=Path, default=HISTORICO)
    parser.add_argument("--futuro", action="store_true", help="Pontuar só após 09/12/2026")
    args = parser.parse_args()
    saida = {"controles": controles(), "modalidades": {}}
    for nome, (urnas, total, sha256) in MODALIDADES.items():
        linhas = ler(args.dados, nome)
        if not args.futuro:
            linhas = linhas[:total]
        r = avaliar(linhas, urnas, total if args.futuro else total//2, futuro=args.futuro)
        saida["modalidades"][nome] = dict(sha256_prefixo=sha256, **r,
            poder_200_grupo_conhecido_por_urna=[poder_grupo_conhecido(n, k) for n, k in urnas])
    print(json.dumps(saida, indent=2, ensure_ascii=False, allow_nan=False))


if __name__ == "__main__":
    main()
