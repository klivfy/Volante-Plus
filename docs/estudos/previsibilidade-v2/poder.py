"""Chance de o protocolo de confirmação alcançar E >= 60, se o viés estimado for real.

O desvio relativo vem do próprio trecho que gerou a hipótese e tende a estar superestimado.
"""
import json
from math import log2, prod, comb
import numpy as np
from anomalia import contar, ganho_bits, pesos
from avaliar import HISTORICO, esimetrico

N, K, M0, REP = 60, 6, 1532, 600
s = [r[2] for r in json.loads((HISTORICO / "megasena.json").read_bytes())][1531:3063]
w, dp = pesos(contar(s, N), M0, N, K)
top = np.argsort(-w, kind="stable")[:K]
fator = float(prod(w[top]) * comb(N, K) / esimetrico(w[None], K)[0])
rng = np.random.default_rng(20261224)
picos = []
for _ in range(REP):
    v = np.clip(1 + dp * rng.standard_normal(N), .6, 1.4)
    z = np.argpartition(-(np.log(v) + rng.gumbel(size=(M0 + 2000, N))), K, axis=1)[:, :K] + 1
    p, _ = pesos(contar(z[:M0], N), M0, N, K)
    picos.append(np.maximum.accumulate(np.cumsum(ganho_bits(z[M0:], p, N, K))))
picos = np.array(picos)
print(json.dumps(dict(desvio_relativo=dp, fator_melhor_bilhete=fator,
    poder={str(m): float((picos[:, m - 1] >= log2(60)).mean()) for m in (150, 500, 1000, 2000)}), indent=2))
