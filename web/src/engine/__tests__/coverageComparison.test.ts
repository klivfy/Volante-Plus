import { describe, expect, it } from 'vitest';
import { Lottery, MAX_GAMES, TrevoStrategy } from '../../types/domain';
import { batchAnyPrizeProbability, disjointBatchOdds } from '../batchOdds';
import { closureCost, generateClosure } from '../closureDesigner';
import { closureTrevos, compareBatchCoverage, coverageForBudget } from '../coverageComparison';
import { allTrevoPairs } from '../gameGenerator';
import { hasTrevos, lotteryRules } from '../prizeRules';

const lotteries = Object.values(Lottery);
const range = (size: number) => Array.from({ length: size }, (_, i) => i + 1);
const duplasFor = (lottery: Lottery, count: number) =>
  hasTrevos(lottery) ? closureTrevos(count).map((pair) => [pair]) : undefined;

describe.each(lotteries)('cobertura em %s', (lottery) => {
  const { numbersPerBet } = lotteryRules(lottery);
  const games = generateClosure(lottery, range(numbersPerBet + 2), 3 + Number(lottery === Lottery.MEGA_SENA))
    .games.map(({ numbers }) => numbers);
  const trevos = duplasFor(lottery, games.length);
  const coverage = compareBatchCoverage(lottery, games, trevos);

  it('dá a mesma chance exata que as células de Venn', () => {
    expect(coverage.anyPrize).toBeCloseTo(batchAnyPrizeProbability(lottery, games, trevos), 12);
  });

  it('compara lotes de mesmo custo, e o fechamento perde', () => {
    expect(coverage.cost).toBe(closureCost(games.length, lottery));
    expect(coverage.betsCount).toBe(games.length);
    expect(coverage.disjointAnyPrize).toBeCloseTo(
      disjointBatchOdds(lottery, games.length).anyPrizeProbability, 12,
    );
    expect(coverage.anyPrize).toBeLessThan(coverage.disjointAnyPrize!);
  });

  it.each([TrevoStrategy.ECONOMICO, TrevoStrategy.COBERTURA_TOTAL])(
    'respeita o orçamento de 2 a 8 jogos (%s)',
    (strategy) => {
      for (let count = 2; count <= MAX_GAMES; count++) {
        const { disjoint, closure } = coverageForBudget(lottery, count, strategy);
        const perGame =
          hasTrevos(lottery) && strategy === TrevoStrategy.COBERTURA_TOTAL
            ? allTrevoPairs(lottery).length
            : 1;
        expect(disjoint.betsCount).toBe(count * perGame);
        expect(disjoint.cost).toBe(closureCost(count * perGame, lottery));
        if (!closure) continue;
        expect(closure.gamesCount).toBeLessThanOrEqual(count);
        expect(closure.cost).toBe(closureCost(closure.gamesCount * perGame, lottery));
        expect(closure.pool.length).toBeGreaterThan(numbersPerBet);
        expect(closure.anyPrize).toBeLessThan(closure.disjointAnyPrize!);
      }
      expect(coverageForBudget(lottery, MAX_GAMES, strategy).closure).not.toBeNull();
    },
  );
});

describe('fechamentos grandes', () => {
  it('calcula mais de 8 jogos e compara quando ainda cabem sem repetir', () => {
    const games = generateClosure(Lottery.QUINA, range(9), 3).games.map(({ numbers }) => numbers);
    expect(games.length).toBeGreaterThan(MAX_GAMES);
    const coverage = compareBatchCoverage(Lottery.QUINA, games);
    expect(coverage.anyPrize).toBeCloseTo(batchAnyPrizeProbability(Lottery.QUINA, games), 12);
    expect(coverage.disjointAnyPrize).toBeGreaterThan(coverage.anyPrize);
  });

  it('não inventa comparação quando os jogos não cabem sem repetir', () => {
    const games = generateClosure(Lottery.QUINA, range(15), 4).games.map(({ numbers }) => numbers);
    const coverage = compareBatchCoverage(Lottery.QUINA, games);
    expect(coverage.disjointAnyPrize).toBeNull();
    expect(coverage.anyPrize).toBeGreaterThan(0);
  });
});
