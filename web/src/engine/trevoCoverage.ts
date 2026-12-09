/**
 * Posições dos trevos nos arranjos ótimos do modo econômico, com dezenas
 * disjuntas. A busca exata consta em docs/estudos/cobertura/estudo.md.
 * Renomear os seis trevos preserva a chance de ao menos um prêmio.
 * Espelhado em GameGenerator.kt.
 */
const PAIR_POSITIONS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0, 1]],
  [[0, 1], [2, 3]],
  [[0, 1], [2, 3], [4, 5]],
  [[0, 1], [0, 2], [3, 4], [3, 5]],
  [[0, 1], [0, 2], [1, 2], [3, 4], [3, 5]],
];

export function optimalTrevoPairs(
  count: number,
  trevos: readonly number[] = [1, 2, 3, 4, 5, 6],
): [number, number][] {
  return PAIR_POSITIONS[count].map(([first, second]) => {
    const a = trevos[first];
    const b = trevos[second];
    return a < b ? [a, b] : [b, a];
  });
}
