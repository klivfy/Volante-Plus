"""Rede pequena para a popularidade contra o modelo por dezena (ver protocolo.md).

Uso: OMP_NUM_THREADS=1 python3 rede.py <pasta com megasena.json e quina.json>
Só numpy. Sementes fixas. Grava resultados.json ao lado deste arquivo.
"""
import json, sys
from datetime import datetime
from multiprocessing import Pool
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'popularidade-brasil'))
import popularidade as P

ULTIMO = {'megasena': 3099, 'quina': 7193}
PRECOS = {  # preço oficial por data, a mesma tabela de complementar.py
    'megasena': [('2015-05-24', 3.5), ('2019-11-10', 4.5), ('2023-05-03', 5.0), ('2025-07-13', 6.0)],
    'quina': [('2015-05-24', 1.5), ('2019-11-10', 2.0), ('2023-05-03', 2.5), ('2025-07-13', 3.0)],
}
DECAIMENTOS = [.01, .03, .1, .3, 1.0]
SEMENTES = range(20261230, 20261235)
day = lambda d: datetime.strptime(d['data'], '%d/%m/%Y')


def carregar(pasta, nome):
    c = P.CFG[nome]; N, k = c['N'], c['k']
    raw = sorted(json.loads((Path(pasta) / f'{nome}.json').read_text()), key=lambda d: d['concurso'])
    raw = [d for d in raw if (d.get('valorArrecadado') or 0) > 0 and d['concurso'] <= ULTIMO[nome]]
    arr = np.array([d['valorArrecadado'] for d in raw], float)
    especial = np.array([bool(d['concursoEspecial']) for d in raw]) | (arr >= 5 * P.rolling_median(arr, 21, True))
    datas = [day(d) for d in raw]
    preco = np.zeros(len(raw))
    for ini, v in PRECOS[nome]:
        preco[[t >= datetime.fromisoformat(ini) for t in datas]] = v
    W = np.array([d['premiacoes'][c['tier']]['ganhadores'] for d in raw], float)
    ok = ~especial & (preco > 0) & (W > 0)
    sorteios = [sorted(int(v) for v in raw[i]['dezenas']) for i in np.flatnonzero(ok)]
    X = np.zeros((len(sorteios), N))
    for i, s in enumerate(sorteios):
        X[i, np.array(s) - 1] = 1
    assert (X.sum(1) == k).all()
    y = np.log(W[ok] / (arr[ok] / preco[ok] * P.p_hit(N, k, c['hits'])))
    return dict(X=X, y=y, sorteios=sorteios, concursos=[raw[i]['concurso'] for i in np.flatnonzero(ok)])


def estrutura(s):
    """As 12 medidas de estrutura do protocolo, na ordem em que ele as lista."""
    d = np.diff(s); corrida = maior = 1
    for passo in d:
        corrida = corrida + 1 if passo == 1 else 1
        maior = max(maior, corrida)
    linhas = np.bincount([(v - 1) // 10 for v in s]); colunas = np.bincount([(v - 1) % 10 for v in s])
    return [(d == 1).sum(), maior, linhas.max(), colunas.max(), (linhas > 0).sum(), (colunas > 0).sum(),
            sum(v <= 31 for v in s), sum(v <= 12 for v in s), sum(v % 2 == 0 for v in s), sum(s), s[-1] - s[0],
            float(len(set(d)) == 1)]


def treinar(x, r, decaimento):
    """Média das 5 redes; devolve a função de previsão. `r` é o resíduo do M2."""
    escala = r.std(); alvo = r / escala; n, m = x.shape
    redes = []
    for semente in SEMENTES:
        g = np.random.default_rng(semente)
        pesos = [g.normal(0, 1 / np.sqrt(m), (m, 16)), np.zeros(16), g.normal(0, .25, 16), np.zeros(1)]
        m1 = [np.zeros_like(w) for w in pesos]; m2 = [np.zeros_like(w) for w in pesos]
        for t in range(1, 601):
            W, b, v, c = pesos
            h = np.tanh(x @ W + b)
            erro = (h @ v + c - alvo) / n
            dh = np.outer(erro, v) * (1 - h * h)
            grad = [x.T @ dh + decaimento / n * W * 10, dh.sum(0), h.T @ erro + decaimento / n * v * 10, erro.sum(keepdims=True)]
            for i, gr in enumerate(grad):
                m1[i] = .9 * m1[i] + .1 * gr; m2[i] = .999 * m2[i] + .001 * gr * gr
                pesos[i] = pesos[i] - .01 * (m1[i] / (1 - .9 ** t)) / (np.sqrt(m2[i] / (1 - .999 ** t)) + 1e-8)
        redes.append(pesos)
    return lambda z: escala * np.mean([np.tanh(z @ W + b) @ v + c for W, b, v, c in redes], axis=0)


def avaliar(X, E, y):
    corte = int(.7 * len(y))
    lam = P.choose_lambda(X[:corte], y[:corte])
    th, a = P.ridge(X[:corte], y[:corte], lam)
    m2 = a + X @ th
    z = np.column_stack([X @ th, E])
    media, desvio = z[:corte].mean(0), z[:corte].std(0)
    z = (z - media) / np.where(desvio > 0, desvio, 1)
    r = y - m2
    blocos = np.array_split(np.arange(corte), 5)

    def erro(dec):
        total = 0
        for b in blocos:
            fora = np.ones(corte, bool); fora[b] = False
            total += ((r[b] - treinar(z[:corte][fora], r[:corte][fora], dec)(z[b])) ** 2).sum()
        return total

    dec = min(DECAIMENTOS, key=erro)
    rede = m2 + treinar(z[:corte], r[:corte], dec)(z)
    base = y[:corte].mean(); yt = y[corte:]
    dif = (yt - m2[corte:]) ** 2 - (yt - rede[corte:]) ** 2
    g = np.random.default_rng(20261230)
    sinais = g.choice([-1.0, 1.0], (10_000, len(dif)))
    p = (1 + int((sinais @ dif >= dif.sum()).sum())) / 10_001
    r2m2, r2rede = P.r2(yt, m2[corte:], base), P.r2(yt, rede[corte:], base)
    return dict(treino=corte, teste=len(yt), lam=lam, decaimento=dec, r2_m2=float(r2m2), r2_rede=float(r2rede),
                ganho=float(r2rede - r2m2), p=p, passa=bool(r2rede - r2m2 >= .02 and p < .01))


def negativo(args):
    X, E, y, i = args
    perm = np.random.default_rng(1000 + i).permutation(len(y))
    return avaliar(X, E[perm], y)


def rodar(pasta, nome, pool):
    d = carregar(pasta, nome)
    X, y = d['X'], d['y']
    E = np.array([estrutura(s) for s in d['sorteios']], float)
    corte = int(.7 * len(y))
    pares = E[:, 0]
    plantado = y + .3 * y[:corte].std() * (pares - pares[:corte].mean()) / pares[:corte].std()
    positivo = avaliar(X, E, plantado)
    negs = pool.map(negativo, [(X, E, y, i) for i in range(100)])
    real = avaliar(X, E, y)  # o teste real, uma vez, depois dos controles
    return dict(concursos=len(y), primeiro=d['concursos'][0], teste_de=d['concursos'][corte], ultimo=d['concursos'][-1],
                real=real, controle_positivo=positivo,
                controle_negativo=dict(n=100, passaram=sum(z['passa'] for z in negs), maior_ganho=max(z['ganho'] for z in negs)))


if __name__ == '__main__':
    with Pool(4) as pool:
        res = {n: rodar(sys.argv[1], n, pool) for n in P.CFG}
    Path(__file__).with_name('resultados.json').write_text(json.dumps(res, indent=1))
    print(json.dumps(res, indent=1))
