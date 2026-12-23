"""Análise EXPLORATÓRIA, feita depois de ver o resultado de H3 (ver resultado.md).

Descreve o desvio encontrado: quais dezenas, se persiste de um trecho para outro
e quanto valeria. Não confirma nada: usa os mesmos concursos que H3.
"""
import json
from math import comb, log2
import numpy as np
from scipy.stats import chi2, pearsonr
from lotofacil import AQUI, K, N, contar, esimetrico


def modelo(cont, m):
    """Peso por dezena: frequência relativa encolhida ao acaso, convertida em chance (p / (1 - p)).

    WHY a conversão: com 15 de 25, a chance de cada dezena é 60%, e peso não é
    proporcional à frequência como nas loterias em que K/N é pequeno.
    """
    q = K / N
    p = cont / m
    ruido = q * (1 - q) / m * N / (N - 1)
    var = max(0.0, p.var(ddof=1) - ruido)
    p = q + (p - q) * (var / (var + ruido))
    return p / (1 - p), var ** 0.5


def bits(s, w):
    """Ganho de cada concurso, em bits, do modelo contra o sorteio uniforme."""
    base = log2(comb(N, K)) - log2(esimetrico(w[None, :], K)[0])
    return np.log2(w)[np.asarray(s) - 1].sum(axis=1) + base


def frequencia(s):
    e = len(s) * K / N
    q = ((contar(s, N) - e) ** 2 / e).sum() * (N - 1) / (N - K)
    return float(chi2.sf(q, N - 1))


def main():
    s = np.array([r[2] for r in json.loads((AQUI / "historico.json").read_bytes())["concursos"]])
    def par(a, b):
        w, dp = modelo(contar(a, N), len(a))
        c, p = pearsonr(contar(a, N), contar(b, N))
        g = bits(b, w)
        t = np.argsort(-w)[:K] + 1
        h = np.isin(b, t).sum(axis=1)
        return dict(concursos=[len(a), len(b)], dp_da_chance=dp, correlacao=float(c), p_correlacao=float(p),
                    ganho_bits=float(g.sum()), acertos_bilhete=float(h.mean()),
                    ic95=float(1.96 * h.std(ddof=1) / len(h) ** 0.5))
    m = len(s) // 2
    cont = contar(s, N)
    w, dp = modelo(cont, len(s))
    ordem = np.argsort(-cont)
    melhor = np.sort(w)[::-1][:K].prod() / esimetrico(w[None, :], K)[0] * comb(N, K)
    print(json.dumps(dict(
        p_por_trecho={"1-966": frequencia(s[:966]), "967-3379": frequencia(s[966:3379]), "3380-3861": frequencia(s[3379:])},
        frequencias={int(i + 1): round(float(cont[i] / len(s)), 4) for i in ordem},
        dp_da_chance_estimado=dp, vantagem_do_melhor_bilhete=float(melhor),
        primeira_metade_na_segunda=par(s[:m], s[m:]),
        ate_3379_no_resto=par(s[:3379], s[3379:])), indent=2))


if __name__ == "__main__":
    main()
