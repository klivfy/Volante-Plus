"""Avaliador do protocolo v2 (ver protocolo.md). Requer numpy e scipy.

python3 avaliar.py --controles      # só dados sintéticos
python3 avaliar.py                  # histórico real
"""
import argparse, hashlib, json, math
from datetime import date
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from scipy.stats import chi2

HISTORICO = Path(__file__).resolve().parents[3] / "web/src/data/history"
BETAS = np.array([0.10, -0.10, 0.25, -0.25])
SINAIS = ["freq_total", "freq_10", "freq_50", "freq_200", "decai_20", "decai_100",
          "atraso", "anterior", "vizinho", "transicao", "dia_semana", "mes"]
FAMILIAS = SINAIS + ["logistica"]
LIMIAR = 60
MODALIDADES = {"megasena": ([(60, 6)], 100), "quina": ([(80, 5)], 100),
               "maismilionaria": ([(50, 6), (6, 2)], 50)}


def padroniza(x):
    d = x.std(axis=-1, keepdims=True)
    return (x - x.mean(axis=-1, keepdims=True)) / np.where(d > 1e-12, d, 1)


def esimetrico(w, k):
    """e_k por linha de w."""
    e = np.zeros((w.shape[0], k + 1)); e[:, 0] = 1
    for i in range(w.shape[1]):
        e[:, 1:] += w[:, i, None] * e[:, :-1]
    return e[:, k]


def avaliar_urna(sorteios, datas, n, k, aquecimento):
    t = len(sorteios)
    x = np.zeros((t, n))
    for i, s in enumerate(sorteios):
        x[i, np.array(s) - 1] = 1
    acum = np.zeros((t + 1, n)); acum[1:] = np.cumsum(x, axis=0)
    d20 = np.zeros(n); d100 = np.zeros(n); visto = np.full(n, -1.0)
    trans = np.zeros((n, n)); base_trans = np.zeros(n)
    semana = np.zeros((7, n)); mes = np.zeros((13, n))
    theta = np.zeros(10)
    logq = np.zeros(len(SINAIS) * 4 + 1)
    base = math.log(math.comb(n, k))
    trilha, acertos = [], []
    for i in range(t):
        s = x[i]
        if i:
            ant = x[i - 1]
            viz = np.zeros(n); viz[1:] += ant[:-1]; viz[:-1] += ant[1:]
        else:
            ant = viz = np.zeros(n)
        def janela(m):
            a = max(0, i - m)
            return (acum[i] - acum[a]) / max(1, i - a)
        dia = datas[i].weekday(); m = datas[i].month
        z = padroniza(np.stack([
            acum[i] / max(1, i), janela(10), janela(50), janela(200), d20, d100,
            i - visto, ant, viz, ant @ trans / np.maximum(1, ant @ base_trans),
            semana[dia] / max(1, semana[dia].sum()), mes[m] / max(1, mes[m].sum())]))
        util = np.concatenate([(BETAS[None, :, None] * z[:, None, :]).reshape(-1, n),
                               (theta @ z[:10])[None, :]])
        util -= util.mean(axis=1, keepdims=True)
        w = np.exp(util)
        if i >= aquecimento:
            logq += (util * s).sum(axis=1) - np.log(esimetrico(w, k)) + base
            pico = logq.max()
            trilha.append(pico + math.log(np.exp(logq - pico).mean()))
            mist = np.exp(logq - pico)
            # bilhete: K dezenas de maior probabilidade marginal aproximada da mistura
            p = (mist[:, None] * (k * w / w.sum(axis=1, keepdims=True))).sum(axis=0)
            acertos.append(s[np.argsort(-p, kind="stable")[:k]].sum())
        # atualizações só com o resultado já pontuado
        prob = 1 / (1 + np.exp(-(math.log(k / (n - k)) + theta @ z[:10])))
        theta += 0.002 * (z[:10] @ (s - prob))
        d20 = d20 * 0.5 ** (1 / 20) + s; d100 = d100 * 0.5 ** (1 / 100) + s
        visto[s == 1] = i
        if i:
            trans += np.outer(x[i - 1], s); base_trans += x[i - 1]
        semana[dia] += s; mes[m] += s
    ln2 = math.log(2)
    fam = {}
    for j, nome in enumerate(FAMILIAS):
        v = logq[j * 4:j * 4 + 4] if j < len(SINAIS) else logq[-1:]
        fam[nome] = float((v.max() + math.log(np.exp(v - v.max()).mean())) / ln2)
    a = np.array(acertos)
    return dict(avaliados=len(trilha), log2_E=trilha[-1] / ln2, log2_E_max=max(0, max(trilha)) / ln2,
                bits_por_concurso=trilha[-1] / ln2 / len(trilha), familias_log2_E=fam,
                bilhete=dict(media=float(a.mean()), uniforme=k * k / n,
                             ic95=float(1.96 * a.std(ddof=1) / math.sqrt(len(a)))))


def agregados(sorteios, n, k):
    total = math.comb(n, k)
    soma_max = sum(range(n - k + 1, n + 1))
    f = np.zeros((k + 1, soma_max + 1)); f[0, 0] = 1
    for d in range(1, n + 1):
        for j in range(k, 0, -1):
            f[j, d:] += f[j - 1, :soma_max + 1 - d]
    pmf = f[k] / total
    cdf = np.cumsum(pmf)
    somas = np.array([sum(s) for s in sorteios])
    res = {}
    for nivel in (0.80, 0.95):
        a = int(np.searchsorted(cdf, (1 - nivel) / 2)); b = int(np.searchsorted(cdf, 1 - (1 - nivel) / 2))
        res[f"soma_{int(nivel*100)}"] = dict(intervalo=[a, b], nominal=float(pmf[a:b + 1].sum()),
                                             observado=float(((somas >= a) & (somas <= b)).mean()))
    def teste(valores, marcados):
        p = np.array([math.comb(marcados, h) * math.comb(n - marcados, k - h) / total for h in range(k + 1)])
        obs = np.bincount(valores, minlength=k + 1).astype(float)
        esp = p * len(valores)
        while len(esp) > 2 and esp[-1] < 5:
            esp[-2] += esp[-1]; obs[-2] += obs[-1]; esp = esp[:-1]; obs = obs[:-1]
        while len(esp) > 2 and esp[0] < 5:
            esp[1] += esp[0]; obs[1] += obs[0]; esp = esp[1:]; obs = obs[1:]
        est = float(((obs - esp) ** 2 / esp).sum())
        return dict(qui2=est, p=float(chi2.sf(est, len(esp) - 1)))
    res["pares"] = teste([sum(v % 2 == 0 for v in s) for s in sorteios], n // 2)
    res["repetidas"] = teste([len(set(a) & set(b)) for a, b in zip(sorteios, sorteios[1:])], k)
    cont = np.bincount(np.concatenate([np.array(s) for s in sorteios]), minlength=n + 1)[1:]
    esp = len(sorteios) * k / n
    est = float(((cont - esp) ** 2 / esp).sum() * (n - 1) / (n - k))  # correção de Joe (1993)
    res["frequencia_dezenas"] = dict(qui2_corrigido=est, p=float(chi2.sf(est, n - 1)))
    return res


def sintetico(rng, t, n, k, peso=1.0):
    w = np.ones(n); w[:k] = peso
    chaves = np.log(w) + rng.gumbel(size=(t, n))
    # Gumbel top-k: amostragem sem reposição com pesos sucessivos (Plackett-Luce)
    return (np.argsort(-chaves, axis=1)[:, :k] + 1).tolist()


def replica(args):
    semente, t, peso = args
    rng = np.random.default_rng([20261222, semente])
    datas = [date.fromordinal(730120 + 3 * i) for i in range(t)]
    r = avaliar_urna(sintetico(rng, t, 60, 6, peso), datas, 60, 6, 100)
    return r["log2_E"], r["log2_E_max"]


def controles():
    # Uma semente por réplica: o resultado não depende da quantidade de processos.
    pesos = (1.1, 1.25, 1.5)
    tarefas = [(i, 1000, 1.0) for i in range(100)]
    tarefas += [(1000 * (j + 1) + i, 3000, p) for j, p in enumerate(pesos) for i in range(30)]
    with Pool() as pool:
        r = pool.map(replica, tarefas, chunksize=1)
    limite = math.log2(LIMIAR)
    alarmes = sum(int(pico >= limite) for _, pico in r[:100])
    sens = {str(p): sum(int(final >= limite) for final, _ in r[100 + 30 * j:130 + 30 * j]) / 30
            for j, p in enumerate(pesos)}
    return dict(negativo_alarmes_em_100=alarmes, positivo_taxa_de_deteccao=sens,
                aprovado=alarmes <= 5 and sens["1.5"] >= 0.8)


def reais(pasta):
    saida = {}
    for nome, (urnas, aquec) in MODALIDADES.items():
        bruto = (pasta / f"{nome}.json").read_bytes()
        dados = json.loads(bruto)
        datas = [date.fromisoformat(r[1]) for r in dados]
        r_urnas = []
        for c, (n, k) in enumerate(urnas):
            s = [r[2 + c] for r in dados]
            r = avaliar_urna(s, datas, n, k, aquec)
            if n > 10:
                r["agregados"] = agregados(s, n, k)
            r_urnas.append(r)
        m = max(u["log2_E"] for u in r_urnas)
        log2_e = m + math.log2(sum(2 ** (u["log2_E"] - m) for u in r_urnas) / len(r_urnas))
        saida[nome] = dict(sha256=hashlib.sha256(bruto).hexdigest(), concursos=len(dados),
                           ultimo=dados[-1][:2], log2_E=log2_e,
                           h1_sustentada=bool(log2_e >= math.log2(LIMIAR)
                                              and log2_e / r_urnas[0]["avaliados"] >= math.log2(1.01)),
                           urnas=r_urnas)
    return saida


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--controles", action="store_true")
    ap.add_argument("--dados", type=Path, default=HISTORICO)
    a = ap.parse_args()
    print(json.dumps(controles() if a.controles else reais(a.dados), indent=2, ensure_ascii=False))
