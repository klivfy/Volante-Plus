"""Leva as redes publicadas ao programa do Windows e grava o caso de conferência do TypeScript.

OMP_NUM_THREADS=1 python3 exportar.py

Só copia: `redes.json` é o registro e não muda. Redes que ficaram iguais ao sorteio uniforme
têm nota zero e saem do arquivo do programa, que guarda apenas quantas foram treinadas.
"""
import hashlib, json, math
import numpy as np
import treinar as T

WEB = T.AQUI.parents[2] / 'web/src/engine/evidence'
compacto = lambda v: json.dumps(v, separators=(',', ':'))
redes = json.loads((T.AQUI / 'redes.json').read_text())
pesos, caso = {}, {}
FORMAS = [(74, 32), (32,), (64, 16), (16,), (16, 1), (1,)]
for m, r in redes.items():
    assert hashlib.sha256(compacto(r['redes']).encode()).hexdigest() == r['sha256_dos_pesos']
    ativas = [q for q in r['redes'] if any(q[4]) or any(q[5])]
    assert len(ativas) == r['supera_o_uniforme']
    pesos[m] = dict(lastContest=r['ultimo_concurso'], trained=len(r['redes']), sha256=r['sha256_dos_pesos'], networks=ativas)
    c = T.MODALIDADES[m]
    s = T.sintetico(np.random.default_rng(7), 260, c['n'], c['k'], 1)
    x = T.presenca(s, c['n']); f = T.entradas(x).astype(float)
    todas = [[np.array(p, float).reshape(d) for p, d in zip(q, FORMAS)] for q in r['redes']]
    lp, _ = T.log_prob(T.media(todas, f), x, c['k'])
    caso[m] = dict(draws=s.tolist(), logRatios=[round(float(v), 10) for v in lp + math.log(math.comb(c['n'], c['k']))])
(WEB / 'networkWeights.json').write_text(compacto(pesos) + '\n')
(WEB.parent / '__tests__/fixtures').mkdir(exist_ok=True)
(WEB.parent / '__tests__/fixtures/networkEvidence.json').write_text(compacto(caso) + '\n')
