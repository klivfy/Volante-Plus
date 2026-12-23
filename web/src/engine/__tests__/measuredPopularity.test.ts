import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Lottery } from '../../types/domain';
import { POPULARITY_MODELS, measuredPopularity, popularityScore } from '../measuredPopularity';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';
import { suggestCoveredBatch } from '../suggestionModel';
import { unpopularityPenalty } from '../unpopularity';

const study = JSON.parse(readFileSync(
  fileURLToPath(new URL('../../../../docs/estudos/popularidade-brasil/complementar.json', import.meta.url)),
  'utf8',
)) as { extra: Record<string, { theta: number[] }> };

const MEASURED = [
  [Lottery.MEGA_SENA, 'megasena', [3, 5, 7, 10, 13, 29], [30, 31, 41, 50, 52, 60]],
  [Lottery.QUINA, 'quina', [3, 5, 10, 13, 19], [41, 50, 60, 61, 70]],
] as const;

describe.each(MEASURED)('popularidade medida — %s', (lottery, key, mostPlayed, leastPlayed) => {
  const model = POPULARITY_MODELS[lottery]!;
  const rules = lotteryRules(lottery);

  it('usa os pesos do estudo, sem reajuste', () => {
    expect(model.numberWeights).toHaveLength(rules.numberUniverse);
    model.numberWeights.forEach((weight, i) => {
      expect(Math.abs(weight - study.extra[key].theta[i])).toBeLessThan(1e-5);
    });
  });

  it('tem média 1 entre jogos sorteados ao acaso', () => {
    const random = createSeededRandom(31);
    for (const exponent of Object.values(model.exponents)) {
      let total = 0;
      for (let i = 0; i < 40_000; i++) {
        const game = new Set<number>();
        while (game.size < rules.numbersPerBet) game.add(1 + random.nextInt(rules.numberUniverse));
        total += measuredPopularity(lottery, [...game], exponent)!;
      }
      expect(total / 40_000).toBeCloseTo(1, 1);
      expect(Math.abs(total / 40_000 - 1)).toBeLessThan(0.015);
    }
  });

  it('separa as dezenas mais e menos apostadas do estudo', () => {
    const { estimated, theoretical } = model.exponents;
    const popular = measuredPopularity(lottery, mostPlayed, estimated)!;
    const quiet = measuredPopularity(lottery, leastPlayed, estimated)!;
    expect(popular).toBeGreaterThan(1.5);
    expect(quiet).toBeLessThan(0.7);
    expect(measuredPopularity(lottery, leastPlayed, theoretical)!).toBeLessThan(quiet);
  });

  it('o lote sugerido é bem menos disputado que a média e não se repete', () => {
    const seen = new Set<string>();
    let total = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { batch } = suggestCoveredBatch(lottery, 2, [], { random: createSeededRandom(seed) });
      for (const { numbers } of batch.games) {
        total += measuredPopularity(lottery, numbers, model.exponents.theoretical)!;
        seen.add([...numbers].sort((a, b) => a - b).join('-'));
      }
    }
    expect(total / 120).toBeLessThan(0.62);
    expect(seen.size).toBe(120);
  });
});

describe('+Milionária', () => {
  it('não tem pesos medidos e continua na heurística', () => {
    const game = [1, 9, 17, 26, 38, 47];
    expect(measuredPopularity(Lottery.MAIS_MILIONARIA, game, 1)).toBeNull();
    expect(popularityScore(Lottery.MAIS_MILIONARIA, game))
      .toBe(unpopularityPenalty(Lottery.MAIS_MILIONARIA, game));
  });
});
