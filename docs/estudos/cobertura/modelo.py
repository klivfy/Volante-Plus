"""Cobertura máxima de ao menos um prêmio por concurso, no regime de dezenas disjuntas."""
import argparse
import json
import random
from itertools import combinations
from math import comb
from typing import NamedTuple


class Regra(NamedTuple):
    universo: int
    dezenas: int
    minimo: int
    preco: int


REGRAS = {
    "megasena": Regra(60, 6, 4, 6),
    "quina": Regra(80, 5, 2, 3),
    "maismilionaria": Regra(50, 6, 4, 6),
}
PARES = list(combinations(range(1, 7), 2))


def sem_premio(regra, limites):
    """Coeficiente de grau K do produto dos polinômios de acertos permitidos."""
    n, k = regra.universo, regra.dezenas
    fora = n - k * len(limites)
    coef = [comb(fora, j) for j in range(k + 1)]
    for limite in limites:
        coef = [sum(comb(k, h) * coef[j - h] for h in range(min(limite, j) + 1))
                for j in range(k + 1)]
    return coef[k]


def otimizar_trevos(regra, jogos):
    # Condicionado ao par sorteado, só importa quantos bilhetes acertam algum trevo.
    perdas = [sem_premio(regra, [1] * ativos + [3] * (jogos - ativos))
              for ativos in range(jogos + 1)]
    intersecoes = [[j for j, sorteado in enumerate(PARES) if set(par) & set(sorteado)]
                   for par in PARES]
    ativos = [0] * 15
    melhor_perda = 15 * comb(regra.universo, regra.dezenas) + 1
    melhor = ()
    avaliados = 0

    def visitar(inicio, escolha):
        nonlocal melhor, melhor_perda, avaliados
        if len(escolha) == jogos:
            avaliados += 1
            perda = sum(perdas[r] for r in ativos)
            if perda < melhor_perda:
                melhor_perda = perda
                melhor = escolha
            return
        for indice in range(inicio, len(PARES)):
            for j in intersecoes[indice]:
                ativos[j] += 1
            visitar(indice, escolha + (PARES[indice],))
            for j in intersecoes[indice]:
                ativos[j] -= 1

    visitar(0, ())
    assert avaliados == comb(14 + jogos, jogos)
    return melhor_perda, melhor, avaliados


def resolver(modalidade, jogos, semente=None):
    regra = REGRAS[modalidade]
    n, k = regra.universo, regra.dezenas
    if not 1 <= jogos <= n // k:
        raise ValueError(f"Para {modalidade}, a construção exata cobre de 1 a {n // k} jogos.")
    total = comb(n, k)
    pares = ()
    avaliados = 1
    if modalidade == "maismilionaria":
        total *= 15
        perdas, pares, avaliados = otimizar_trevos(regra, jogos)
    else:
        perdas = sem_premio(regra, [regra.minimo - 1] * jogos)
    numeros = list(range(1, n + 1))
    trevos = list(range(1, 7))
    if semente is not None:
        rng = random.Random(semente)
        rng.shuffle(numeros)
        rng.shuffle(trevos)
    bilhetes = []
    for i in range(jogos):
        bilhete = {"dezenas": sorted(numeros[k*i:k*(i+1)])}
        if pares:
            bilhete["trevos"] = sorted(trevos[j-1] for j in pares[i])
        bilhetes.append(bilhete)
    return {
        "modalidade": modalidade, "jogos": jogos, "custo_referencia_brl": jogos * regra.preco,
        "sorteios_possiveis": total, "sorteios_com_premio": total - perdas,
        "chance_algum_premio": (total - perdas) / total,
        "sorteios_com_premio_principal": jogos, "chance_premio_principal": jogos / total,
        "configuracoes_de_trevos": avaliados if pares else 0, "bilhetes": bilhetes,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("modalidade", choices=REGRAS)
    tamanho = parser.add_mutually_exclusive_group(required=True)
    tamanho.add_argument("--jogos", type=int)
    tamanho.add_argument("--orcamento", type=int, help="teto em reais inteiros aos preços do projeto")
    parser.add_argument("--semente", type=int, help="permuta as dezenas e os trevos do exemplo")
    args = parser.parse_args()
    jogos = args.jogos if args.jogos is not None else args.orcamento // REGRAS[args.modalidade].preco
    try:
        resultado = resolver(args.modalidade, jogos, args.semente)
    except ValueError as erro:
        parser.error(str(erro))
    print(json.dumps(resultado, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
