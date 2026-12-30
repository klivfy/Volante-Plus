import { closureGamesCount, generateClosure } from '../closureDesigner';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Lottery } from '../../types/domain';
import { POPULARITY_MODELS, cappedPopularityScore, measuredPopularity, measuredPopularityScore, popularityScore } from '../measuredPopularity';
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

describe('só popularidade medida', () => {
  it('usa os pesos medidos e ignora a heurística da +Milionária', () => {
    const game = [1, 2, 3, 4, 5, 6];
    expect(measuredPopularityScore(Lottery.MEGA_SENA, game)).toBe(popularityScore(Lottery.MEGA_SENA, game));
    expect(popularityScore(Lottery.MAIS_MILIONARIA, game)).toBeGreaterThan(0);
    expect(measuredPopularityScore(Lottery.MAIS_MILIONARIA, game)).toBe(0);
  });

  it('sem medição, o lote da +Milionária não foge das dezenas populares', () => {
    const share = (popularity: typeof popularityScore) => {
      let low = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const { batch } = suggestCoveredBatch(Lottery.MAIS_MILIONARIA, 2, [], {
          random: createSeededRandom(seed), popularity,
        });
        low += batch.games.flatMap(({ numbers }) => numbers).filter((number) => number <= 12).length;
      }
      return low / (200 * 12);
    };
    expect(share(popularityScore)).toBeLessThan(0.2);
    // 12 de 50 dezenas; erro padrão perto de 0,009.
    expect(Math.abs(share(measuredPopularityScore) - 0.24)).toBeLessThan(0.035);
  });

  it('a prévia do fechamento e o fechamento gerado têm a mesma quantidade', () => {
    const pool = [1, 5, 9, 14, 20, 27, 33, 41, 50];
    const batch = generateClosure(Lottery.MAIS_MILIONARIA, pool, 4, { popularity: measuredPopularityScore });
    expect(batch.games).toHaveLength(closureGamesCount(Lottery.MAIS_MILIONARIA, pool, 4, measuredPopularityScore));
  });
});

describe('busca maior de lotes', () => {
  it('o limite empata os jogos abaixo da faixa medida e não mexe nos outros', () => {
    for (const [lottery, model] of Object.entries(POPULARITY_MODELS) as [Lottery, typeof POPULARITY_MODELS[Lottery]][]) {
      const order = model!.numberWeights.map((weight, i) => ({ weight, number: i + 1 }))
        .sort((a, b) => a.weight - b.weight).map(({ number }) => number);
      const size = lottery === Lottery.QUINA ? 5 : 6;
      const [least, next] = [order.slice(0, size), order.slice(1, size + 1)];
      expect(popularityScore(lottery, least)).toBeLessThan(popularityScore(lottery, next));
      expect(cappedPopularityScore(lottery, least)).toBe(cappedPopularityScore(lottery, next));
      expect(cappedPopularityScore(lottery, [1, 2, 3, 4, 5, 6].slice(0, size)))
        .toBe(popularityScore(lottery, [1, 2, 3, 4, 5, 6].slice(0, size)));
    }
    expect(cappedPopularityScore(Lottery.MAIS_MILIONARIA, [1, 2, 3, 4, 5, 6])).toBe(0);
  });

  it.each([Lottery.MEGA_SENA, Lottery.QUINA])('%s: 5.000 lotes são menos disputados que 200, com a mesma cobertura', (lottery) => {
    const exponent = POPULARITY_MODELS[lottery]!.exponents.estimated;
    const run = (options: Partial<Parameters<typeof suggestCoveredBatch>[3]>) => {
      let total = 0;
      const covered = new Set<number>();
      const games = new Set<string>();
      for (let seed = 1; seed <= 25; seed++) {
        const { batch, coverage } = suggestCoveredBatch(lottery, 4, [], { random: createSeededRandom(seed), ...options });
        covered.add(coverage.favorableResults);
        for (const { numbers } of batch.games) {
          total += measuredPopularity(lottery, numbers, exponent)! / 100;
          games.add([...numbers].sort((a, b) => a - b).join('-'));
        }
      }
      return { total, covered: [...covered], distinct: games.size };
    };
    const current = run({});
    const wide = run({ popularity: cappedPopularityScore, measuredCandidates: 5_000 });
    expect(wide.total).toBeLessThan(current.total - 0.02);
    expect(wide.covered).toEqual(current.covered);
    expect(wide.distinct).toBe(100);
  }, 30_000);

  it('a quantidade de lotes não vale para a modalidade sem medição', () => {
    const generate = (measuredCandidates?: number) => suggestCoveredBatch(Lottery.MAIS_MILIONARIA, 2, [], {
      random: createSeededRandom(3), measuredCandidates,
    }).batch;
    expect(generate(5_000)).toEqual(generate());
  });
});
