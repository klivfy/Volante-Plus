"""Placar prospectivo da H3 (ver protocolo-confirmacao.md)."""
import argparse, hashlib, json
from pathlib import Path
import numpy as np
from anomalia import contar, ganho_bits, pesos
from avaliar import HISTORICO

N, K, INICIO, FIM, MAXIMO = 60, 6, 1532, 3063, 2000
PREFIXO = "c8ba05bd22ce09028caa2f797b58eacbb07dc53961ad9b42374b444ce6d930ee"

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dados", type=Path, default=HISTORICO / "megasena.json")
    ap.add_argument("--novos", type=Path, help="Concursos seguintes, no mesmo formato, para anexar ao histórico")
    args = ap.parse_args()
    dados = json.loads(args.dados.read_bytes())
    if args.novos:
        dados += json.loads(args.novos.read_bytes())
    if hashlib.sha256(json.dumps(dados[:FIM], separators=(",", ":")).encode()).hexdigest() != PREFIXO:
        raise SystemExit("O histórico até o concurso 3.063 diverge do congelado.")
    if any(len(set(r[2])) != K or not 1 <= min(r[2]) <= max(r[2]) <= N for r in dados[FIM:]):
        raise SystemExit("Há concurso novo com dezenas inválidas.")
    if [r[0] for r in dados] != list(range(1, len(dados) + 1)):
        raise SystemExit("Há lacunas ou concursos fora de ordem.")
    treino = [r[2] for r in dados[INICIO - 1:FIM]]
    w, _ = pesos(contar(treino, N), len(treino), N, K)
    novos = [r[2] for r in dados[FIM:FIM + MAXIMO]]
    bits = np.cumsum(ganho_bits(novos, w, N, K)) if novos else np.zeros(1)
    top = set((np.argsort(-w, kind="stable")[:K] + 1).tolist())
    print(json.dumps(dict(
        concursos_novos=len(novos), ultimo=dados[-1][:2], evidencia_E=float(2 ** bits[-1]),
        maior_E=float(max(1, 2 ** bits.max())), limiar=60, confirmada=bool(2 ** bits.max() >= 60),
        dezenas_favorecidas=sorted(top),
        acertos_medios=float(np.mean([len(top & set(s)) for s in novos])) if novos else None,
        esperado_ao_acaso=K * K / N), indent=2, ensure_ascii=False))
