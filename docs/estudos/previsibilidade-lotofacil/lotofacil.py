"""Avaliador da Lotofácil (ver protocolo.md). Requer numpy e scipy.

python3 -B lotofacil.py --controles          # só dados sintéticos
python3 -B lotofacil.py --baixado api.json   # valida o download e grava historico.json
python3 -B lotofacil.py                      # histórico real
"""
import argparse, hashlib, json, math, sys
from datetime import date
from multiprocessing import Pool
from pathlib import Path
import numpy as np

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent / "previsibilidade-v2"))
from anomalia import BLOCOS, contar, menor_p  # noqa: E402
from avaliar import LIMIAR, agregados, avaliar_urna, esimetrico  # noqa: E402

N, K, AQUECIMENTO = 25, 15, 100
SIM_H3, ALFA_H3 = 4000, 1 / 30
T_CONTROLE, FAVORECIDAS = 3500, 5
PESOS = (1.05, 1.1, 1.25)
LOG2_LIMIAR = math.log2(LIMIAR)


def sortear(rng, t, peso=1.0):
    w = np.ones(N); w[:FAVORECIDAS] = peso
    chaves = np.log(w) + rng.gumbel(size=(t, N))
    return np.argpartition(-chaves, K, axis=1)[:, :K] + 1


def varrer(s):
    """Menor p entre os 36 trechos e o trecho (em oitavos)."""
    partes = np.array_split(np.asarray(s), BLOCOS)
    return menor_p(np.array([contar(x, N) for x in partes]), [len(x) for x in partes], N, K)


def _nulo(args):
    semente, t = args
    return varrer(sortear(np.random.default_rng([20261223, 1, semente]), t))[0]


def nulos_h3(pool, t):
    return np.array(pool.map(_nulo, [(i, t) for i in range(SIM_H3)], chunksize=50))


def p_corrigido(p, nulos):
    return float((1 + (nulos <= p).sum()) / (len(nulos) + 1))


def _replica(args):
    semente, peso = args
    s = sortear(np.random.default_rng([20261223, 2, semente]), T_CONTROLE, peso)
    datas = [date.fromordinal(731500 + 2 * i) for i in range(T_CONTROLE)]
    r = avaliar_urna(s.tolist(), datas, N, K, AQUECIMENTO)
    return r["log2_E"], r["log2_E_max"], varrer(s)[0]


def controles():
    tarefas = [(i, 1.0) for i in range(100)]
    tarefas += [(1000 * (j + 1) + i, p) for j, p in enumerate(PESOS) for i in range(30)]
    with Pool() as pool:
        nulos = nulos_h3(pool, T_CONTROLE)
        r = pool.map(_replica, tarefas, chunksize=1)
    h3 = [p_corrigido(p, nulos) <= ALFA_H3 for _, _, p in r]
    neg_h1 = sum(int(pico >= LOG2_LIMIAR) for _, pico, _ in r[:100])
    neg_h3 = sum(h3[:100])
    blocos = {str(p): slice(100 + 30 * j, 130 + 30 * j) for j, p in enumerate(PESOS)}
    pos_h1 = {p: sum(int(f >= LOG2_LIMIAR) for f, _, _ in r[b]) / 30 for p, b in blocos.items()}
    pos_h3 = {p: sum(h3[b]) / 30 for p, b in blocos.items()}
    return dict(concursos=T_CONTROLE, negativo_alarmes_em_100=dict(H1=neg_h1, H3=neg_h3),
                positivo_taxa_de_deteccao=dict(H1=pos_h1, H3=pos_h3),
                aprovado=dict(H1=bool(neg_h1 <= 5 and pos_h1["1.25"] >= 0.8),
                              H3=bool(neg_h3 <= 8 and pos_h3["1.25"] >= 0.8)))


def validar(bruto):
    """Aplica as regras de exclusão do protocolo. Devolve (linhas, excluídos, faltantes)."""
    linhas, excluidos, vistos = [], [], set()
    for r in sorted(bruto, key=lambda r: int(r["concurso"])):
        c = int(r["concurso"])
        try:
            d, m, a = map(int, r["data"].split("/"))
            quando = date(a, m, d).isoformat()
            dezenas = sorted(int(x) for x in r["dezenas"])
            ok = len(dezenas) == K and len(set(dezenas)) == K and dezenas[0] >= 1 and dezenas[-1] <= N
        except (ValueError, KeyError, TypeError, AttributeError):
            ok = False
        if ok and c not in vistos:
            linhas.append([c, quando, dezenas]); vistos.add(c)
        else:
            excluidos.append(c)
    ultimo = max(int(r["concurso"]) for r in bruto)
    faltantes = [c for c in range(1, ultimo + 1) if c not in vistos]
    if len(set(faltantes) | set(excluidos)) > 0.01 * ultimo:
        raise SystemExit(f"Mais de 1% sem dado válido: {len(faltantes)} faltantes, {len(excluidos)} excluídos")
    return linhas, excluidos, faltantes


def reais(arquivo):
    bruto = arquivo.read_bytes()
    dados = json.loads(bruto)
    s = [r[2] for r in dados["concursos"]]
    r = avaliar_urna(s, [date.fromisoformat(x[1]) for x in dados["concursos"]], N, K, AQUECIMENTO)
    ag = agregados(s, N, K)
    p, trecho = varrer(s)
    with Pool() as pool:
        corrigido = p_corrigido(p, nulos_h3(pool, len(s)))
    lim = np.concatenate([[0], np.cumsum([len(x) for x in np.array_split(np.arange(len(s)), BLOCOS)])])
    h2 = (all(abs(ag[c]["observado"] - ag[c]["nominal"]) <= 0.02 for c in ("soma_80", "soma_95"))
          and min(ag["pares"]["p"], ag["repetidas"]["p"]) >= 0.05 / 2)
    return dict(sha256=hashlib.sha256(bruto).hexdigest(), concursos=len(s), ultimo=dados["concursos"][-1][:2],
                excluidos=dados["excluidos"], faltantes=dados["faltantes"],
                h1=dict(sustentada=bool(r["log2_E"] >= LOG2_LIMIAR and r["bits_por_concurso"] >= math.log2(1.01)), **r),
                h2=dict(sustentada=bool(h2), **ag),
                h3=dict(sustentada=bool(corrigido <= ALFA_H3), p_local=p, p_corrigido=corrigido,
                        trecho=[dados["concursos"][lim[trecho[0]]][0], dados["concursos"][lim[trecho[1]] - 1][0]]))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--controles", action="store_true")
    ap.add_argument("--baixado", type=Path)
    a = ap.parse_args()
    if a.baixado:
        linhas, exc, falt = validar(json.loads(a.baixado.read_bytes()))
        corpo = ",\n".join(json.dumps(x, separators=(",", ":")) for x in linhas)
        (AQUI / "historico.json").write_text(
            f'{{"excluidos":{json.dumps(exc)},"faltantes":{json.dumps(falt)},"concursos":[\n{corpo}\n]}}\n')
        print(len(linhas), "concursos;", len(exc), "excluídos;", len(falt), "faltantes")
    else:
        print(json.dumps(controles() if a.controles else reais(AQUI / "historico.json"), indent=2, ensure_ascii=False))
