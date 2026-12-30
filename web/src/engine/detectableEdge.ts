import { Lottery } from '../types/domain';
import { chanceMeanRange, expectedNumberHits } from './hypergeometric';

/** z bilateral de 5% e z de 80% de poder. */
const Z_ALPHA = 1.959964;
const Z_POWER = 0.841621;

/**
 * Menor vantagem média, em acertos por jogo, que uma validação com `contests`
 * concursos e `games` jogos detectaria com 80% de poder e 5% de significância.
 *
 * Usa a mesma variância de `chanceMeanRange`, que considera os jogos sem dezena
 * repetida: o limite de cima dela é a média mais `1,96 · erro padrão`.
 */
export function detectableEdge(lottery: Lottery, games: number, contests: number): number {
  const { high } = chanceMeanRange(lottery, games, contests);
  const standardError = (high - expectedNumberHits(lottery)) / 1.96;
  return standardError * (Z_ALPHA + Z_POWER);
}
