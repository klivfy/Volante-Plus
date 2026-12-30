import { describe, expect, it } from 'vitest';
import { Lottery } from '../../types/domain';
import { generateClosure, offeredGuarantees } from '../closureDesigner';
import { compareClosures } from '../closureSimulator';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';

function randomPool(size: number, universe: number, seed: number): number[] {
  const random = createSeededRandom(seed);
  const pool = new Set<number>();
  while (pool.size < size) pool.add(1 + random.nextInt(universe));
  return [...pool];
}

describe('compareClosures', () => {
  for (const lottery of [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA]) {
    const rules = lotteryRules(lottery);

    it(`${lottery}: cobre todo tamanho aceito, com todas as garantias oferecidas`, () => {
      const rows = compareClosures(lottery);
      expect(rows.map((row) => row.poolSize)).toEqual(
        Array.from({ length: rules.maxSelection - rules.numbersPerBet }, (_, i) => rules.numbersPerBet + 1 + i),
      );
      for (const row of rows) {
        expect(row.options.map((option) => option.guarantee)).toEqual(offeredGuarantees(lottery));
      }
    });

    it(`${lottery}: jogos e custo batem com o fechamento gerado`, () => {
      for (const { poolSize, options } of compareClosures(lottery)) {
        for (const option of options) {
          const batch = generateClosure(lottery, randomPool(poolSize, rules.numberUniverse, poolSize), option.guarantee);
          const label = `${poolSize} dezenas, garantia ${option.guarantee}`;
          expect(option.games, label).toBe(batch.games.length);
          expect(option.cost, label).toBe(batch.closure?.cost);
        }
      }
    }, 30_000);
  }
});
