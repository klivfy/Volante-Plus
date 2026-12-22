"""Análise EXPLORATÓRIA, feita depois de ver os resultados do protocolo v2.

Procura não uniformidade persistente das dezenas em trechos do histórico e
corrige pelo número de trechos olhados. Gera hipótese, não a confirma.
"""
import json
from math import comb, log2
import numpy as np
from scipy.stats import chi2, pearsonr
from avaliar import HISTORICO, esimetrico

CASOS = {"megasena": (60, 6), "quina": (80, 5), "maismilionaria": (50, 6)}
BLOCOS, SIM = 8, 4000


def contar(x, n):
    return np.bincount(np.asarray(x).ravel(), minlength=n + 1)[1:]


def menor_p(cont, tam, n, k):
    """Menor p entre todos os trechos contíguos de oitavos (36 trechos)."""
    a = np.vstack([np.zeros(n), np.cumsum(cont, axis=0)]); t = np.concatenate([[0], np.cumsum(tam)])
    melhor = (2.0, None)
    for i in range(BLOCOS):
        for j in range(i + 1, BLOCOS + 1):
            e = (t[j] - t[i]) * k / n
            q = (((a[j] - a[i] - e) ** 2) / e).sum() * (n - 1) / (n - k)
            melhor = min(melhor, (float(chi2.sf(q, n - 1)), (i, j)), key=lambda v: v[0])
    return melhor


def pesos(cont, m, n, k):
    """Frequência encolhida: a variância persistente é a que excede o acaso."""
    e = m * k / n
    rel = cont / e - 1
    ruido = (1 - k / n) / e
    var = max(0.0, rel.var(ddof=1) - ruido)
    return 1 + rel * (var / (var + ruido)), var ** 0.5


def ganho_bits(teste, w, n, k):
    base = log2(comb(n, k)) - log2(esimetrico(w[None, :], k)[0])
    return np.log2(w)[np.asarray(teste) - 1].sum(axis=1) + base


def main():
    rng = np.random.default_rng(20261223)
    saida, minimos = {}, []
    for nome, (n, k) in CASOS.items():
        s = np.array([r[2] for r in json.loads((HISTORICO / f"{nome}.json").read_bytes())])
        partes = np.array_split(s, BLOCOS)
        tam = [len(p) for p in partes]
        p, trecho = menor_p(np.array([contar(x, n) for x in partes]), tam, n, k)
        # multivariada aproximada: contagem de cada oitavo sorteada de fato, sem reposição
        nulos = np.empty(SIM)
        for r in range(SIM):
            c = np.array([contar(np.argpartition(rng.random((t, n), dtype=np.float32), k, axis=1)[:, :k] + 1, n)
                          for t in tam]) if n * len(s) < 60000 else None
            if c is None:  # aproximação normal com a covariância exata das contagens
                z = rng.standard_normal((BLOCOS, n)); z -= z.mean(axis=1, keepdims=True)
                e = np.array(tam)[:, None] * k / n
                c = e + z * np.sqrt(e * (n - k) / (n - 1))
            nulos[r] = menor_p(c, tam, n, k)[0]
        minimos.append((nulos <= p).mean())
        lim = np.concatenate([[0], np.cumsum(tam)])
        x = s[lim[trecho[0]]:lim[trecho[1]]]
        a, b = x[:len(x) // 2], x[len(x) // 2:]
        w, dp = pesos(contar(a, n), len(a), n, k)
        g = ganho_bits(b, w, n, k)
        saida[nome] = dict(trecho_concursos=[int(lim[trecho[0]] + 1), int(lim[trecho[1]])],
                           p_local=p, p_corrigido_pelos_trechos=float((1 + (nulos <= p).sum()) / (SIM + 1)),
                           metade_a_metade=dict(correlacao=float(pearsonr(contar(a, n), contar(b, n))[0]),
                                                p=float(pearsonr(contar(a, n), contar(b, n))[1])),
                           dp_relativo_do_vies=dp, ganho_bits_na_2a_parte=float(g.sum()),
                           concursos_na_2a_parte=len(b))
    print(json.dumps(saida, indent=2))


if __name__ == "__main__":
    main()
