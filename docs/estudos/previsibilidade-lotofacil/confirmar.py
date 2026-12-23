"""Placar da confirmação (ver protocolo-confirmacao.md).

python3 -B confirmar.py                       # mostra os pesos congelados
python3 -B confirmar.py --novos novos.json    # [[concurso, "AAAA-MM-DD", [15 dezenas]], ...]
python3 -B confirmar.py --poder               # simula a chance de confirmar
"""
import argparse, hashlib, json, math
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from desvio import bits, modelo
from lotofacil import AQUI, K, N, contar

SHA = "ef6d9b51fb70d6dbf33fd9c6c29113f269f7fabb8710130d8d5ee91c2cd10246"
ULTIMO, REGISTRO, LIMIAR, MAXIMO = 3861, "2026-12-23", 60, 2000


def congelado():
    bruto = (AQUI / "historico.json").read_bytes()
    if hashlib.sha256(bruto).hexdigest() != SHA:
        raise SystemExit("O histórico do ajuste mudou")
    s = np.array([r[2] for r in json.loads(bruto)["concursos"]])
    return modelo(contar(s, N), len(s))


def placar(novos, w):
    for i, (c, data, d) in enumerate(novos):
        if c != ULTIMO + 1 + i or data < REGISTRO or len(set(d)) != K or min(d) < 1 or max(d) > N:
            raise SystemExit(f"Lacuna, repetição, data ou dezena inválida no concurso {c}")
    e = np.cumsum(bits([d for _, _, d in novos[:MAXIMO]], w))
    atingiu = np.flatnonzero(e >= math.log2(LIMIAR))
    return dict(concursos=len(e), ultimo=novos[len(e) - 1][:2], E=float(2 ** e[-1]), E_max=float(2 ** max(0, e.max())),
                confirmada=bool(len(atingiu)), confirmada_em=int(novos[atingiu[0]][0]) if len(atingiu) else None)


def simular(rng, t, p):
    """Bernoulli independente condicionada a 15 dezenas: a mesma família do modelo."""
    partes, total = [], 0
    while total < t:
        x = rng.random((8 * t, N)) < p
        x = x[x.sum(axis=1) == K]
        partes.append(x); total += len(x)
    return np.nonzero(np.concatenate(partes)[:t])[1].reshape(t, K) + 1


def _poder(args):
    semente, dp = args
    rng = np.random.default_rng([20261223, 3, semente])
    p = K / N + dp * rng.standard_normal(N)
    w, _ = modelo(contar(simular(rng, ULTIMO, p), N), ULTIMO)
    e = np.maximum.accumulate(np.cumsum(bits(simular(rng, MAXIMO, p), w)))
    return [bool(e[m - 1] >= math.log2(LIMIAR)) for m in (500, 1000, 2000)]


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--novos", type=Path)
    ap.add_argument("--poder", action="store_true")
    a = ap.parse_args()
    w, dp = congelado()
    if a.novos:
        saida = placar(json.loads(a.novos.read_bytes()), w)
    elif a.poder:
        with Pool() as pool:
            saida = {nome: dict(zip(("500", "1000", "2000"), np.mean(pool.map(_poder, [(i, d) for i in range(400)]), axis=0).tolist()))
                     for nome, d in (("desvio_estimado", dp), ("metade_do_desvio", dp / 2), ("sem_desvio", 0.0))}
    else:
        saida = {int(i + 1): round(float(x), 6) for i, x in enumerate(w)}
    print(json.dumps(saida, indent=2))
