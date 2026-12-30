"""Treino, controles e contagem da rede das dezenas (ver protocolo.md). Só numpy.

OMP_NUM_THREADS=1 python3 treinar.py --testes     # contas e vazamento, segundos
OMP_NUM_THREADS=1 python3 treinar.py --controles  # só sintético, grava controles.json
OMP_NUM_THREADS=1 python3 treinar.py --real       # uma vez, grava redes.json
"""
import argparse, hashlib, itertools, json, math, sys, time
from multiprocessing import Pool
from pathlib import Path
import numpy as np

AQUI = Path(__file__).resolve().parent
HISTORICO = AQUI.parents[2] / 'web/src/data/history'
MODALIDADES = {
    'megasena': dict(n=60, k=6, t=3099, sha='f88207b42cdb9d87a7d65d186b5bfaa78942a74c57f6b238dea4cec3b82b88c4'),
    'quina': dict(n=80, k=5, t=7192, sha='573e642526b6ddb6ab178d5f2d4f83b4bda82cd723aac09376de30e53d0457ba'),
}
SEMENTES = range(20261231, 20261236)
JANELA, AQUECIMENTO, NOVOS, LIMIAR = 64, 200, 2000, 60
TETO = math.log(1.25)


def presenca(sorteios, n):
    x = np.zeros((len(sorteios), n), np.float32)
    x[np.arange(len(sorteios))[:, None], np.asarray(sorteios) - 1] = 1
    return x


def entradas(x):
    """(concursos, dezenas, 74): 64 presenças, da mais recente à mais antiga, e os dez sinais do protocolo v2."""
    t, n = x.shape
    f = np.zeros((t, n, JANELA + 10), np.float32)
    for a in range(1, JANELA + 1):
        f[a:, :, a - 1] = x[:-a]
    acum = np.zeros((t + 1, n)); acum[1:] = np.cumsum(x, axis=0, dtype=float)
    d20, d100, visto = np.zeros(n), np.zeros(n), np.full(n, -1.0)
    trans, base = np.zeros((n, n)), np.zeros(n)
    for i in range(t):
        ant = x[i - 1].astype(float) if i else np.zeros(n)
        if i:  # tudo o que muda com o concurso i-1 entra aqui, antes de olhar o i
            d20 = d20 * .5 ** (1 / 20) + ant; d100 = d100 * .5 ** (1 / 100) + ant
            visto[ant == 1] = i - 1
            if i > 1:
                trans[x[i - 2] == 1] += ant; base += x[i - 2]
        viz = np.zeros(n); viz[1:] += ant[:-1]; viz[:-1] += ant[1:]
        jan = lambda m: (acum[i] - acum[max(0, i - m)]) / max(1, min(i, m))
        saiu = ant == 1
        z = np.stack([acum[i] / max(1, i), jan(10), jan(50), jan(200), d20, d100, i - visto, ant, viz,
                      trans[saiu].sum(0) / max(1, base[saiu].sum())])
        d = z.std(1, keepdims=True)
        f[i, :, JANELA:] = ((z - z.mean(1, keepdims=True)) / np.where(d > 1e-12, d, 1)).T
    return f


def simetricos(w, k):
    """e_0..e_k por linha, pelas identidades de Newton (k pequeno e pesos perto de 1: sem cancelamento)."""
    p = [None] + [(w ** j).sum(1) for j in range(1, k + 1)]
    e = [np.ones(len(w))]
    for j in range(1, k + 1):
        e.append(sum((-1) ** (i - 1) * e[j - i] * p[i] for i in range(1, j + 1)) / j)
    return e


def log_prob(s, y, k):
    """log P(resultado) e a chance de cada dezena sair, sob os pesos exp(s)."""
    w = np.exp(s.astype(float)); e = simetricos(w, k)
    sem = np.ones_like(w)  # e_j sem a dezena i
    for j in range(1, k):
        sem = e[j][:, None] - w * sem
    return (s * y).sum(1) - np.log(e[k]), w * sem / e[k][:, None]


def nova_rede(g):
    he = lambda a, b: g.normal(0, math.sqrt(2 / a), (a, b)).astype(np.float32)
    zero = lambda *d: np.zeros(d, np.float32)
    return [he(74, 32), zero(32), he(64, 16), zero(16), zero(16, 1), zero(1)]


def notas(rede, f, guarda=False):
    W1, b1, W2, b2, W3, b3 = rede
    h1 = np.maximum(f @ W1 + b1, 0)
    j = np.concatenate([h1, np.broadcast_to(h1.mean(1, keepdims=True), h1.shape)], 2)
    h2 = np.maximum(j @ W2 + b2, 0)
    bruto = (h2 @ W3 + b3)[..., 0]
    s = np.clip(bruto, -TETO, TETO)
    return (s, bruto, h1, j, h2) if guarda else s


def gradiente(rede, f, y, k):
    s, bruto, h1, j, h2 = notas(rede, f, True)
    lp, pi = log_prob(s, y, k)
    ds = ((pi - y) / len(y) * (np.abs(bruto) < TETO)).astype(np.float32)[..., None]
    _, _, W2, _, W3, _ = rede
    plano = lambda a: a.reshape(-1, a.shape[-1])
    d2 = (ds @ W3.T) * (h2 > 0)
    dj = d2 @ W2.T
    d1 = (dj[..., :32] + dj[..., 32:].mean(1, keepdims=True)) * (h1 > 0)
    return -lp.mean(), [plano(f).T @ plano(d1), d1.sum((0, 1)), plano(j).T @ plano(d2), d2.sum((0, 1)),
                        plano(h2).T @ plano(ds), ds.sum((0, 1))]


def perda(rede, f, y, k):
    return -np.concatenate([log_prob(notas(rede, f[i:i + 256]), y[i:i + 256], k)[0] for i in range(0, len(y), 256)]).mean()


def treinar(f, y, k, semente):
    """Uma rede. `f` e `y` já sem os 200 primeiros concursos. Devolve a rede e o ganho no trecho de parada."""
    g = np.random.default_rng(semente)
    corte = len(y) - round(.15 * len(y))
    fp, yp = f[corte:], y[corte:]
    rede = nova_rede(g)
    inicial = melhor = perda(rede, fp, yp, k); guardada = [w.copy() for w in rede]
    m = [np.zeros_like(w) for w in rede]; v = [np.zeros_like(w) for w in rede]
    passo = sem_melhora = 0
    for passagem in range(1, 51):
        ordem = g.permutation(corte)
        for i in range(0, corte, 32):
            b = np.sort(ordem[i:i + 32]); passo += 1
            _, gr = gradiente(rede, f[b], y[b], k)
            for q, d in enumerate(gr):
                m[q] = .9 * m[q] + .1 * d; v[q] = .999 * v[q] + .001 * d * d
                ajuste = (m[q] / (1 - .9 ** passo)) / (np.sqrt(v[q] / (1 - .999 ** passo)) + 1e-8)
                decai = .01 * rede[q] if rede[q].ndim == 2 else 0
                rede[q] = (rede[q] - .001 * (ajuste + decai)).astype(np.float32)
        atual = perda(rede, fp, yp, k)
        if atual < melhor:
            melhor, guardada, sem_melhora = atual, [w.copy() for w in rede], 0
        else:
            sem_melhora += 1
            if sem_melhora == 5:
                break
    return guardada, float(inicial - melhor), passagem


def treinar_todas(f, y, k):
    return [treinar(f[AQUECIMENTO:], y[AQUECIMENTO:], k, s) for s in SEMENTES]


def media(redes, f):
    return np.concatenate([np.mean([notas(r, f[i:i + 256]) for r in redes], 0) for i in range(0, len(f), 256)])


def log_evidencia(redes, f, y, n, k):
    lp, _ = log_prob(media(redes, f), y, k)
    return np.cumsum(lp + math.log(math.comb(n, k)))


def sintetico(g, t, n, k, peso):
    """Sorteios em que cada dezena do concurso anterior tem `peso`; 1 é o sorteio uniforme."""
    gumbel = g.gumbel(size=(t, n)); saida = np.zeros((t, k), int)
    for i in range(t):
        chave = gumbel[i]
        if i:
            chave[saida[i - 1] - 1] += math.log(peso)
        saida[i] = np.sort(np.argpartition(-chave, k)[:k] + 1)
    return saida


def replica(args):
    nome, tipo, i = args
    c = MODALIDADES[nome]; n, k, t = c['n'], c['k'], c['t']
    g = np.random.default_rng([20261230, sorted(MODALIDADES).index(nome), tipo == 'positivo', i])
    x = presenca(sintetico(g, t + NOVOS, n, k, 1.5 if tipo == 'positivo' else 1), n)
    f = entradas(x)
    redes = treinar_todas(f[:t], x[:t], k)
    if max(r[1] for r in redes) <= 0:
        return nome, tipo, i, None, 0, 0
    le = log_evidencia([r[0] for r in redes], f[t:], x[t:], n, k)
    passou = np.flatnonzero(le >= math.log(LIMIAR))
    return nome, tipo, i, float(le.max()), (int(passou[0]) + 1 if len(passou) else 0), sum(r[1] > 0 for r in redes)


def controles():
    tarefas = [(m, 'positivo', i) for m in MODALIDADES for i in range(30)] + [(m, 'negativo', i) for m in MODALIDADES for i in range(100)]
    inicio = time.time(); linhas = []
    with Pool(4) as pool:
        for r in pool.imap_unordered(replica, tarefas):
            linhas.append(r)
            if len(linhas) % 10 == 0:
                print(f'{len(linhas)}/{len(tarefas)} em {time.time() - inicio:.0f} s', flush=True)
    res = {}
    for m in MODALIDADES:
        neg = [r for r in linhas if r[0] == m and r[1] == 'negativo']; pos = [r for r in linhas if r[0] == m and r[1] == 'positivo']
        res[m] = dict(
            negativo=dict(n=len(neg), alcancaram=sum(r[4] > 0 for r in neg), sem_rede=sum(r[3] is None for r in neg)),
            positivo=dict(n=len(pos), alcancaram=sum(r[4] > 0 for r in pos), concursos_ate_o_limite_mediana=float(np.median([r[4] for r in pos if r[4]] or [0]))))
        res[m]['aprovado'] = res[m]['negativo']['alcancaram'] <= 5 and res[m]['positivo']['alcancaram'] >= 24
    return dict(protocolo=sha(AQUI / 'protocolo.md'), codigo=sha(Path(__file__)), vazamento=testes(), **res)


sha = lambda caminho: hashlib.sha256(caminho.read_bytes()).hexdigest()


def testes():
    g = np.random.default_rng(1)
    # probabilidade exata contra a enumeração
    s = g.uniform(-TETO, TETO, (3, 9)); combos = list(itertools.combinations(range(9), 4))
    y = np.zeros((3, 9)); y[:, [0, 2, 5, 7]] = 1
    tot = np.array([[math.exp(l[list(c)].sum()) for c in combos] for l in s])
    lp, pi = log_prob(s, y, 4)
    assert np.allclose(lp, (s * y).sum(1) - np.log(tot.sum(1)))
    assert np.allclose(pi[:, 0], tot[:, [0 in c for c in combos]].sum(1) / tot.sum(1)) and np.allclose(pi.sum(1), 4)
    # gradiente contra diferenças finitas
    x = presenca(sintetico(g, 300, 60, 6, 1.5), 60); f = entradas(x)
    rede = [w.astype(float) for w in nova_rede(g)]; rede[4] = g.normal(0, .02, (16, 1))
    fb, yb = f[250:258].astype(float), x[250:258]
    _, gr = gradiente(rede, fb, yb, 6)
    for q, w in enumerate(rede):
        i = np.unravel_index(np.abs(gr[q]).argmax(), w.shape); v0 = w[i]; r = []
        for h in (1e-5, -1e-5):
            w[i] = v0 + h; r.append(-log_prob(notas(rede, fb), yb, 6)[0].mean())
        w[i] = v0
        assert abs((r[0] - r[1]) / 2e-5 - gr[q][i]) < 1e-5 + 1e-3 * abs(gr[q][i]), (q, (r[0] - r[1]) / 2e-5, gr[q][i])
    assert sum(w.size for w in rede) == 3457
    # vazamento: trocar o concurso 260 e os seguintes não muda a nota dada ao 260
    outro = x.copy(); outro[260:] = presenca(sintetico(g, 40, 60, 6, 1), 60)
    a, b = notas(rede, f), notas(rede, entradas(outro))
    assert np.array_equal(a[:261], b[:261]) and not np.array_equal(a[261:], b[261:])
    return 'passou'


def real():
    c = json.loads((AQUI / 'controles.json').read_text())
    if c['protocolo'] != sha(AQUI / 'protocolo.md') or c['codigo'] != sha(Path(__file__)) or not all(c[m]['aprovado'] for m in MODALIDADES):
        sys.exit('Controles ausentes, reprovados ou de outra versão.')
    if (AQUI / 'redes.json').exists():
        sys.exit('O treino com o histórico real já foi feito.')
    saida = {}
    for m, cfg in MODALIDADES.items():
        arquivo = HISTORICO / f'{m}.json'
        assert sha(arquivo) == cfg['sha'], f'histórico de {m} mudou'
        dados = json.loads(arquivo.read_text())
        assert [d[0] for d in dados] == list(range(1, cfg['t'] + 1))
        x = presenca([d[2] for d in dados], cfg['n']); f = entradas(x)
        redes = treinar_todas(f, x, cfg['k'])
        saida[m] = dict(ultimo_concurso=cfg['t'], ganho_na_parada=[r[1] for r in redes], passagens=[r[2] for r in redes],
                        supera_o_uniforme=sum(r[1] > 0 for r in redes),
                        redes=[[[float(f'{p:.7g}') for p in w.ravel()] for w in r[0]] for r in redes])
        saida[m]['sha256_dos_pesos'] = hashlib.sha256(json.dumps(saida[m]['redes'], separators=(',', ':')).encode()).hexdigest()
        print(m, {q: v for q, v in saida[m].items() if q != 'redes'})
    (AQUI / 'redes.json').write_text(json.dumps(saida, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); grupo = ap.add_mutually_exclusive_group(required=True)
    for o in ('testes', 'controles', 'real'):
        grupo.add_argument(f'--{o}', action='store_true')
    a = ap.parse_args()
    if a.testes:
        print(testes())
    elif a.controles:
        res = controles(); (AQUI / 'controles.json').write_text(json.dumps(res, indent=1) + '\n'); print(json.dumps(res, indent=1))
    else:
        real()
