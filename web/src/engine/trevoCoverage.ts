/**
 * Posições dos trevos nos arranjos ótimos do modo econômico, com dezenas
 * disjuntas. A busca exata consta em docs/estudos/cobertura/estudo.md.
 * Renomear os seis trevos preserva a chance de ao menos um prêmio.
 * As primeiras posições podem aparecer mais para respeitar os pesos da geração.
 * Espelhado em GameGenerator.kt.
 */
const PAIR_POSITIONS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0, 1]],
  [[0, 1], [2, 3]],
  [[0, 1], [2, 3], [4, 5]],
  [[0, 1], [0, 2], [3, 4], [3, 5]],
  [[0, 1], [0, 2], [1, 2], [3, 4], [3, 5]],
  [[1, 3], [1, 2], [2, 3], [4, 5], [0, 5], [0, 4]],
  [[0, 3], [0, 2], [0, 5], [3, 4], [2, 4], [1, 5], [1, 4]],
  [[0, 3], [0, 2], [0, 4], [2, 3], [3, 5], [1, 2], [4, 5], [1, 4]],
];

export function optimalTrevoPairs(
  count: number,
  trevos: readonly number[] = [1, 2, 3, 4, 5, 6],
): [number, number][] {
  const positions = PAIR_POSITIONS[count];
  if (!positions || trevos.length !== 6) throw new RangeError('Arranjo de trevos fora dos limites');
  return positions.map(([first, second]) => {
    const a = trevos[first];
    const b = trevos[second];
    return a < b ? [a, b] : [b, a];
  });
}
