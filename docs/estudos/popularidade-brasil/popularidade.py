"""Popularidade das dezenas a partir de ganhadores e arrecadação (ver protocolo.md).

Uso: python3 popularidade.py <pasta com megasena.json e quina.json da API>
Só numpy. Sementes fixas. Grava resultados.json ao lado deste arquivo.
"""
import json, sys
from math import comb
from pathlib import Path
import numpy as np

CFG = {
    'megasena': dict(N=60, k=6, tier=2, hits=4),
    'quina': dict(N=80, k=5, tier=2, hits=3),
}
LAMBDAS = [0.3, 1, 3, 10, 30, 100, 300, 1000]
PERM = 10_000


def p_hit(N, k, h):
    return comb(k, h) * comb(N - k, k - h) / comb(N, k)


def rolling_median(x, w, centered):
    n = len(x); h = w // 2
    return np.array([np.median(x[max(0, i - h):i + h + 1] if centered else x[max(0, i - w):i] if i else x[:1]) for i in range(n)])


def penalty(N, nums):
    """Porta de web/src/engine/unpopularity.ts."""
    n = len(nums); s = sorted(nums)
    prime = lambda v: v > 1 and all(v % d for d in range(2, int(v ** .5) + 1))
    cons = sum(b - a == 1 for a, b in zip(s, s[1:])) / (n - 1)
    rep = lambda f: max(np.unique([f(x) for x in s], return_counts=True)[1])
    align = min(1, (rep(lambda x: (x - 1) % 10) + rep(lambda x: (x - 1) // 10) - 2) / (2 * (n - 1)))
    mid, half = (1 + N) / 2, (N - 1) / 2
    return (sum(x <= 31 for x in s) / n + .8 * sum(x <= 12 for x in s) / n + .35 * sum(map(prime, s)) / n
            + .3 * (7 in s) + .25 * cons + .4 * align + .3 * sum(1 - abs(x - mid) / half for x in s) / n
            + .2 * (len({b - a for a, b in zip(s, s[1:])}) == 1))


def load(folder, name):
    c = CFG[name]; N, k = c['N'], c['k']
    raw = sorted(json.loads((Path(folder) / f'{name}.json').read_text()), key=lambda d: d['concurso'])
    raw = [d for d in raw if (d.get('valorArrecadado') or 0) > 0]
    zero = sum(d['premiacoes'][c['tier']]['ganhadores'] <= 0 for d in raw)
    raw = [d for d in raw if d['premiacoes'][c['tier']]['ganhadores'] > 0]
    arr = np.array([d['valorArrecadado'] for d in raw], float)
    W = np.array([d['premiacoes'][c['tier']]['ganhadores'] for d in raw], float)
    top = np.array([d['premiacoes'][0]['ganhadores'] for d in raw], float)
    price = np.maximum(.25, np.round(rolling_median(arr * p_hit(N, k, c['hits']) / W, 31, True) * 4) / 4)
    X = np.zeros((len(raw), N))
    for i, d in enumerate(raw):
        X[i, [int(v) - 1 for v in d['dezenas']]] = 1
    assert (X.sum(1) == k).all()
    special = np.array([bool(d['concursoEspecial']) for d in raw]) | (arr >= 5 * rolling_median(arr, 21, True))
    bets = arr / price
    r = np.log(W / (bets * p_hit(N, k, c['hits'])))
    return dict(raw=raw, arr=arr, W=W, top=top, price=price, X=X, special=special, bets=bets, r=r, zero=zero, **c)


def ridge(X, y, lam):
    mx, my = X.mean(0), y.mean()
    A = X - mx
    th = np.linalg.solve(A.T @ A + lam * np.eye(X.shape[1]), A.T @ (y - my))
    th = th - th.mean()  # Σx é constante: só diferenças entre dezenas importam
    return th, my - mx @ th


def choose_lambda(X, y):
    blocks = np.array_split(np.arange(len(y)), 5)
    def err(l):
        e = 0
        for b in blocks:
            m = np.ones(len(y), bool); m[b] = False
            th, a = ridge(X[m], y[m], l); e += ((y[b] - a - X[b] @ th) ** 2).sum()
        return e
    return min(LAMBDAS, key=err)


def r2(y, pred, base):
    return 1 - ((y - pred) ** 2).sum() / ((y - base) ** 2).sum()


def perm_p(y, pred, base, rng):
    obs = r2(y, pred, base)
    return (1 + sum(r2(y, rng.permutation(pred), base) >= obs for _ in range(PERM))) / (PERM + 1)


def evaluate(X, y, rng):
    cut = int(.7 * len(y))
    lam = choose_lambda(X[:cut], y[:cut])
    th, a = ridge(X[:cut], y[:cut], lam)
    pred = a + X[cut:] @ th; base = y[:cut].mean()
    return dict(cut=cut, lam=lam, th=th, a=a, pred=pred, r2=r2(y[cut:], pred, base), p=perm_p(y[cut:], pred, base, rng),
                corr=float(np.corrcoef(pred, y[cut:])[0, 1]))


def pois_ll(k, mu):
    return (k * np.log(mu) - mu).sum()


def run(folder, name):
    rng = np.random.default_rng(20261223)
    d = load(folder, name); ok = ~d['special']; N, k = d['N'], d['k']
    X, y = d['X'][ok], d['r'][ok]
    m = evaluate(X, y, rng); cut = m['cut']
    pen = np.array([penalty(N, list(np.flatnonzero(x) + 1)) for x in X])
    b1 = np.polyfit(pen[:cut], y[:cut], 1); pred1 = np.polyval(b1, pen[cut:]); base = y[:cut].mean()
    # faixa máxima, no teste
    c = k / d['hits']; q0 = 1 / comb(N, k)
    top, bets = d['top'][ok][cut:], d['bets'][ok][cut:]
    s = X[cut:] @ m['th']
    ll = lambda s_, c_: pois_ll(top, bets * q0 * np.exp(c_ * s_))
    gain = ll(s, c) - ll(s, 0)
    ptop = (1 + sum(ll(rng.permutation(s), c) - ll(s, 0) >= gain for _ in range(PERM))) / (PERM + 1)
    grid = np.linspace(-2, 5, 701); chat = grid[np.argmax([ll(s, g) for g in grid])]
    # controles
    neg_r2 = []
    for i in range(200):
        Xp = X[rng.permutation(len(y))]; lam = choose_lambda(Xp[:cut], y[:cut]); th, a = ridge(Xp[:cut], y[:cut], lam)
        neg_r2.append(r2(y[cut:], a + Xp[cut:] @ th, base))
    inj = rng.normal(0, .05, N); Xp = X[rng.permutation(len(y))]
    pos = evaluate(Xp, y + Xp @ inj, rng)
    # dispersão da popularidade entre jogos ao acaso (c × Σθ)
    games = np.argsort(rng.random((200_000, N)), 1)[:, :k]
    pop = np.exp(c * m['th'][games].sum(1)); pop /= pop.mean()
    order = np.argsort(m['th'])
    out = dict(
        concursos=len(d['r']), excluidos_sem_ganhador=int(d['zero']), especiais=int(d['special'].sum()), treino=cut, teste=len(y) - cut,
        teste_de=int(np.array([z['concurso'] for z in d['raw']])[ok][cut]), ultimo=d['raw'][-1]['concurso'],
        precos=sorted({float(v) for v in d['price']}), preco_atual=float(d['price'][-1]), razao_media_teste=float(np.exp(y[cut:]).mean()),
        lam=m['lam'], r2_dezenas=m['r2'], p_dezenas=m['p'], corr_dezenas=m['corr'],
        r2_heuristica=r2(y[cut:], pred1, base), inclinacao_heuristica=float(b1[0]), corr_heuristica=float(np.corrcoef(pred1, y[cut:])[0, 1]),
        topo=dict(c_teorico=c, ganho_loglik=float(gain), p=ptop, c_estimado=float(chat), ganhadores=int(top.sum()), esperado_uniforme=float((bets * q0).sum()), esperado_modelo=float((bets * q0 * np.exp(c * s)).sum())),
        controle_negativo=dict(r2_max=float(max(neg_r2)), r2_mediana=float(np.median(neg_r2)), acima_do_observado=int(sum(v >= m['r2'] for v in neg_r2)), n=200),
        controle_positivo=dict(r2=pos['r2'], p=pos['p']),
        menos_apostadas=[int(i) + 1 for i in order[:12]], mais_apostadas=[int(i) + 1 for i in order[::-1][:12]],
        pop_quantis={str(q): float(np.quantile(pop, q)) for q in (.01, .05, .1, .25, .5, .75, .9, .95, .99)},
        theta=[round(float(v), 5) for v in m['th']])
    a = m['a']
    out['especiais_lista'] = [dict(concurso=d['raw'][i]['concurso'], data=d['raw'][i]['data'], razao=float(np.exp(d['r'][i])), previsto=float(np.exp(a + d['X'][i] @ m['th'])), ganhadores=int(d['top'][i]), esperado=float(d['bets'][i] * q0), apostas=float(d['bets'][i])) for i in np.flatnonzero(d['special'])]
    return out


if __name__ == '__main__':
    res = {n: run(sys.argv[1], n) for n in CFG}
    Path(__file__).with_name('resultados.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))
    for n, r in res.items():
        print(n, json.dumps({k: v for k, v in r.items() if k not in ('theta',)}, ensure_ascii=False, indent=1))
