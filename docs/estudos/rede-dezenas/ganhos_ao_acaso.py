"""Ganho no trecho de parada em históricos sintéticos, para comparar com o de `redes.json`.

OMP_NUM_THREADS=1 python3 ganhos_ao_acaso.py

Descrição feita depois do treino com o histórico real. Não decide nada.
"""
import json
from multiprocessing import Pool
import numpy as np
import treinar as T


def ganhos(args):
    m, peso, i = args
    c = T.MODALIDADES[m]
    g = np.random.default_rng([20261231, sorted(T.MODALIDADES).index(m), int(peso * 10), i])
    x = T.presenca(T.sintetico(g, c['t'], c['n'], c['k'], peso), c['n'])
    return m, peso, [r[1] for r in T.treinar_todas(T.entradas(x), x, c['k'])]


if __name__ == '__main__':
    tarefas = [(m, p, i) for m in T.MODALIDADES for p, n in ((1.5, 3), (1, 40)) for i in range(n)]
    with Pool(4) as pool:
        linhas = pool.map(ganhos, tarefas, chunksize=1)
    redes = json.loads((T.AQUI / 'redes.json').read_text())
    for m in T.MODALIDADES:
        real = redes[m]['ganho_na_parada']
        acaso = np.array([r for q, p, r in linhas if q == m and p == 1]); sinal = np.array([r for q, p, r in linhas if q == m and p != 1])
        print(m, 'maior ganho real', f'{max(real):.5f}', '| ao acaso: mediana', f'{np.median(acaso.max(1)):.5f}', 'maior', f'{acaso.max():.5f}',
              '| históricos ao acaso com maior ganho >= real:', int((acaso.max(1) >= max(real)).sum()), 'de', len(acaso),
              '| com tantas redes acima:', int(((acaso > 0).sum(1) >= sum(v > 0 for v in real)).sum()),
              '| com sinal, ganho médio:', f'{sinal.mean():.4f}')
