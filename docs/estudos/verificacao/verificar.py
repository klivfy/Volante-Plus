"""Reproduz os controles e as nove confirmações do protocolo v1. Python 3."""
import argparse
import hashlib
import json
import random
from collections import Counter
from itertools import combinations
from math import comb, floor, fsum
from pathlib import Path

HISTORICO = Path(__file__).resolve().parents[3] / "web/src/data/history"
REGRAS = {"megasena": (60, 6), "quina": (80, 5), "maismilionaria": (50, 6)}
REGRAS_SERIES = {**REGRAS, "trevos": (6, 2)}
ALFA = 0.05 / 9


def cauda_binomial(n, p, observado):
    """Normaliza as massas pela moda, evitando a perda de precisão de 1 − CDF."""
    moda = floor((n + 1) * p)
    massas = [0.0] * (n + 1)
    massas[moda] = 1.0
    for i in range(moda, n):
        massas[i+1] = massas[i] * ((n-i)/(i+1)) * (p/(1-p))
    for i in range(moda, 0, -1):
        massas[i-1] = massas[i] * (i/(n-i+1)) * ((1-p)/p)
    return fsum(massas[observado:]) / fsum(massas)


def frequente(contagens):
    return min(contagens, key=lambda candidato: (-contagens[candidato], candidato))


def resultado_binomial(n, eventos, p, minimo):
    valor = cauda_binomial(n, p, eventos)
    return dict(n=n, observados=eventos, esperados=n*p, p=valor,
                alerta=valor <= ALFA and eventos/n - p >= minimo)


def sensibilidade_par(n, p):
    """Diagnóstico de poder condicional a o par enviesado já ter sido selecionado."""
    baixo, alto = 0, n
    while baixo < alto:
        meio = (baixo + alto) // 2
        if meio/n >= 1.2*p and cauda_binomial(n, p, meio) <= ALFA:
            alto = meio
        else:
            baixo = meio + 1
    return dict(minimo_observado=baixo, poder_com_excesso_20=cauda_binomial(n, 1.2*p, baixo))


def avaliar(series):
    resultados = {}
    for nome, (universo, k) in REGRAS_SERIES.items():
        serie = series[nome]
        corte = len(serie) // 2
        treino, validacao = serie[:corte], serie[corte:]
        pares = Counter(par for sorteio in treino for par in combinations(sorteio, 2))
        escolhido = frequente(pares)
        p = k*(k-1)/(universo*(universo-1))
        quantidade = sum(all(x in sorteio for x in escolhido) for sorteio in validacao)
        registro = resultado_binomial(len(validacao), quantidade, p, 0.2*p)
        registro.update(par=escolhido, candidatos=comb(universo, 2),
                        n_selecao=corte, observados_selecao=pares[escolhido],
                        p_ingenuo=cauda_binomial(corte, p, pares[escolhido]))
        resultados[nome + "_par"] = registro
        repetidos = sum(not set(a).isdisjoint(b) for a, b in zip(validacao, validacao[1:]))
        p = 1 - comb(universo-k, k)/comb(universo, k)
        resultados[nome + "_repeticao"] = resultado_binomial(len(validacao)-1, repetidos, p, 0.05)

    dezenas = series["maismilionaria"]
    trevos = series["trevos"]
    corte = len(trevos)//2
    combinacoes = Counter((dezena, dupla) for jogo, dupla in zip(dezenas[:corte], trevos[:corte])
                          for dezena in jogo)
    dezena, dupla = frequente(combinacoes)
    n = len(trevos)-corte
    linha = sum(dezena in jogo for jogo in dezenas[corte:])
    coluna = trevos[corte:].count(dupla)
    juntos = sum(dezena in jogo and par == dupla
                 for jogo, par in zip(dezenas[corte:], trevos[corte:]))
    p = sum(comb(linha,i)*comb(n-linha,coluna-i) for i in range(juntos,min(linha,coluna)+1)) / comb(n,coluna)
    numerador = juntos*(n-linha-coluna+juntos)
    denominador = (linha-juntos)*(coluna-juntos)
    razao = numerador/denominador if denominador else ("infinita" if numerador else None)
    resultados["associacao_urnas"] = dict(
        dezena=dezena, dupla=dupla, candidatos=750, observados_selecao=combinacoes[dezena,dupla],
        n=n, observados=juntos, total_dezena=linha, total_dupla=coluna, esperados=linha*coluna/n,
        razao_de_chances=razao, p=p, alerta=p <= ALFA and numerador > 0 and numerador >= 2*denominador)
    return resultados


def simular(semente, n, distorcido):
    rng = random.Random(semente)
    series = {nome: [] for nome in REGRAS_SERIES}
    for nome, (universo, k) in REGRAS.items():
        for i in range(n):
            if distorcido and i and rng.random() < 0.35:
                jogo = series[nome][-1]
                if nome == "maismilionaria":
                    dupla = series["trevos"][-1]
            else:
                favorecer = distorcido and rng.random() < 0.35
                jogo = tuple([1,2] + sorted(rng.sample(range(3,universo+1), k-2)) if favorecer
                             else sorted(rng.sample(range(1,universo+1), k)))
                if nome == "maismilionaria":
                    dupla = (1,2) if favorecer else tuple(sorted(rng.sample(range(1,7), 2)))
            series[nome].append(jogo)
            if nome == "maismilionaria":
                series["trevos"].append(dupla)
    return avaliar(series)


def controles():
    alarmes = []
    for semente in range(20261209, 20261273):
        painel = simular(semente, 400, False)
        if any(r["alerta"] for r in painel.values()):
            alarmes.append(semente)
    positivo = simular(20261309, 1000, True)
    return dict(paineis_nulos=64, sementes_com_alerta=alarmes, positivo=positivo,
                aprovado=len(alarmes) <= 8 and all(r["alerta"] for r in positivo.values()))


def ler_serie(campo, universo, k):
    if (len(campo) != k or len(set(campo)) != k or
            any(type(n) is not int or not 1 <= n <= universo for n in campo)):
        raise ValueError("Registro incompatível com a modalidade")
    return tuple(sorted(campo))


def historico():
    series = {nome: [] for nome in REGRAS_SERIES}
    fontes = {}
    for nome, (universo,k) in REGRAS.items():
        arquivo = (HISTORICO / (nome + ".json")).read_bytes()
        dados = json.loads(arquivo)
        for esperado, registro in enumerate(dados, 1):
            if registro[0] != esperado:
                raise ValueError(f"Quebra de sequência em {nome}, concurso {esperado}")
            series[nome].append(ler_serie(registro[2], universo, k))
            if nome == "maismilionaria":
                series["trevos"].append(ler_serie(registro[3], 6, 2))
        fontes[nome] = dict(sha256=hashlib.sha256(arquivo).hexdigest(),
                            concursos=[dados[0][0],dados[-1][0]], ultimo_dia=dados[-1][1],
                            primeiro_da_confirmacao=dados[len(dados)//2][0])
    confirmacoes = avaliar(series)
    for nome, (universo, k) in REGRAS_SERIES.items():
        registro = confirmacoes[nome + "_par"]
        registro.update(sensibilidade_par(registro["n"], k*(k-1)/(universo*(universo-1))))
    return dict(fontes=fontes, confirmacoes=confirmacoes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--somente-controles", action="store_true")
    args = parser.parse_args()
    controle = controles()
    relatorio = dict(protocolo="v1", alfa_por_confirmacao=ALFA, controles=controle)
    if controle["aprovado"] and not args.somente_controles:
        relatorio.update(historico())
    print(json.dumps(relatorio, indent=2, allow_nan=False, ensure_ascii=False))
    raise SystemExit(0 if controle["aprovado"] else 1)
