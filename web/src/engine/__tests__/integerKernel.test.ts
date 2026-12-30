import { describe, expect, it } from 'vitest';
import { Draw, Lottery, NumberPerformance } from '../../types/domain';
import { analyzeBacktest, tierCuts } from '../backtestAnalyzer';
import { batchAnyPrizeProbability, singleBetAnyPrizeProbability } from '../batchOdds';
import { honestHistory } from '../calibration/honestHistory';
import { createBatchGenerator } from '../gameGenerator';
import { expectedNumberHits } from '../hypergeometric';
import {
  buildKernelProblem,
  contestGames,
  KernelProblem,
  kernelStream,
  multiplyHigh,
  replicateLabels,
  RESULT_WORDS,
  runReplicates,
} from '../integerKernel';
import { POPULARITY_MODELS } from '../measuredPopularity';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';

// Só históricos sintéticos: o real fica fora até a execução do protocolo registrado.
const SEED = 20261230;
const GAMES = 5;

function problemOf(
  lottery: Lottery,
  validationDraws: Draw[],
  { gamesPerContest = GAMES, performances = analyzeBacktest([], lottery) }: {
    gamesPerContest?: number;
    performances?: NumberPerformance[];
  } = {},
): KernelProblem {
  return buildKernelProblem({ lottery, performances, validationDraws, gamesPerContest, seed: SEED });
}

/** Pesos medidos em um histórico sintético, com 200 concursos de validação. */
function measuredCase(lottery: Lottery) {
  const history = honestHistory(lottery, 800, SEED);
  const performances = analyzeBacktest(history.slice(0, 600), lottery, 200, { random: createSeededRandom(SEED) });
  return { performances, validation: history.slice(600) };
}

describe('aleatoriedade', () => {
  it.each([
    [1, 0, 1, [1235088047, 1133614074, 2179816695, 1856515964]],
    [0, 0, 2, [892257864, 3662306221, 1700912530, 1076095284]],
    [19999, 774, 2, [1542686238, 1003068922, 2904114843, 1585144112]],
  ] as const)('fluxo da repetição %i, concurso %i, domínio %i', (replicate, contest, domain, expected) => {
    const next = kernelStream(SEED, replicate, contest, domain);
    expect([next(), next(), next(), next()]).toEqual(expected);
  });

  it('multiplyHigh confere com os vetores e com a conta em BigInt', () => {
    expect(multiplyHigh(4294967295, 1342177280)).toBe(1342177279);
    expect(multiplyHigh(3000000000, 1234567890)).toBe(862335709);
    expect(multiplyHigh(65536, 65535)).toBe(0);
    expect(multiplyHigh(4294967295, 4294967295)).toBe(4294967294);

    const next = kernelStream(1, 2, 3, 1);
    let different = 0;
    for (let i = 0; i < 100_000; i++) {
      const a = next();
      const b = next();
      if (multiplyHigh(a, b) !== Number((BigInt(a) * BigInt(b)) >> BigInt(32))) different++;
    }
    expect(different).toBe(0);
  });
});

describe('montagem do problema', () => {
  it.each([
    [Lottery.MEGA_SENA, 112],
    [Lottery.QUINA, 60],
  ])('%s: limiares, prêmio e pesos do contrato', (lottery, prizeMask) => {
    const { performances, validation } = measuredCase(lottery);
    const problem = problemOf(lottery, validation, { performances });
    const { numberUniverse } = lotteryRules(lottery);

    expect(problem).toMatchObject({ topThreshold: 3006477108, midThreshold: 3865470567, prizeMask, candidates: 12 });
    expect([problem.topCut, problem.midCut]).toEqual(tierCuts(numberUniverse));
    const ranked = [...performances].sort((a, b) => b.weight - a.weight || a.number - b.number);
    expect([...problem.observedLabels]).toEqual(ranked.map(({ number }) => number - 1));
    expect([...problem.weights]).toEqual(ranked.map(({ weight }) => Math.max(1, Math.round(weight * 2 ** 24))));
    // Os pesos publicados viram inteiros sem perda.
    expect([...problem.popularity].map((value) => value / 100_000)).toEqual(POPULARITY_MODELS[lottery]!.numberWeights);
    // Os bits de cada concurso são as dezenas dele.
    validation.forEach((draw, contest) => {
      const numbers = Array.from({ length: 128 }, (_, bit) => bit + 1)
        .filter((n) => (problem.draws[4 * contest + ((n - 1) >> 5)] >>> ((n - 1) & 31)) & 1);
      expect(numbers).toEqual(draw.numbers);
    });
  });

  it('pesos iguais viram um tier só, e peso zero vira 1', () => {
    const draws = honestHistory(Lottery.QUINA, 5, SEED);
    const single = problemOf(Lottery.QUINA, draws);
    expect([single.topCut, single.midCut]).toEqual([80, 80]);
    expect(new Set(single.weights)).toEqual(new Set([2 ** 24]));

    const performances = analyzeBacktest([], Lottery.QUINA).map((row, index) => ({ ...row, weight: index / 79 }));
    expect(problemOf(Lottery.QUINA, draws, { performances }).weights[79]).toBe(1);
  });

  it('recusa entradas inválidas com RangeError', () => {
    const lottery = Lottery.MEGA_SENA;
    const draws = honestHistory(lottery, 3, SEED);
    const performances = analyzeBacktest([], lottery);
    const withWeight = (weight: number) => [{ ...performances[0], weight }, ...performances.slice(1)];
    const withNumbers = (numbers: number[]) => [{ ...draws[0], numbers }];
    const base = { lottery, performances, validationDraws: draws, gamesPerContest: GAMES, seed: SEED };
    const invalid: Partial<typeof base>[] = [
      { lottery: Lottery.MAIS_MILIONARIA, validationDraws: honestHistory(Lottery.MAIS_MILIONARIA, 3, SEED) },
      { lottery: Lottery.QUINA },
      { performances: [] },
      { performances: performances.slice(1) },
      { performances: [performances[1], ...performances.slice(1)] },
      { performances: withWeight(NaN) },
      { performances: withWeight(Infinity) },
      { performances: withWeight(1.01) },
      { validationDraws: [] },
      { validationDraws: withNumbers([1, 2, 3, 4, 5]) },
      { validationDraws: withNumbers([1, 2, 3, 4, 5, 5]) },
      { validationDraws: withNumbers([1, 2, 3, 4, 5, 61]) },
      { validationDraws: honestHistory(Lottery.QUINA, 3, SEED) },
      { gamesPerContest: 0 },
      { gamesPerContest: 2.5 },
      { gamesPerContest: 9 },
      { seed: -1 },
      { seed: 2 ** 32 },
      { seed: 1.5 },
    ];
    expect(() => buildKernelProblem(base)).not.toThrow();
    for (const change of invalid) {
      expect(() => buildKernelProblem({ ...base, ...change }), JSON.stringify(Object.keys(change))).toThrow(RangeError);
    }
  });
});

/** Totais da seção 4 de `docs/calculo-gpu.md`, por repetição. */
const VECTORS = {
  [Lottery.MEGA_SENA]: {
    totals: {
      0: [320, 0, 0, 100, 2172169310],
      1: [311, 0, 0, 100, 2874218916],
      2: [306, 0, 0, 100, 778918756],
      3: [305, 0, 0, 100, 3918108184],
      19999: [316, 0, 0, 100, 3551735426],
    },
    batch: [
      [49, 53, 16, 7, 46, 30], [32, 37, 31, 38, 60, 39], [55, 27, 14, 52, 57, 24],
      [35, 26, 56, 11, 18, 28], [42, 59, 10, 21, 58, 22],
    ],
    labels: [10, 25, 36, 49, 37, 7, 50, 55, 23, 16],
  },
  [Lottery.QUINA]: {
    totals: {
      0: [152, 10, 10, 100, 945782051],
      1: [143, 16, 15, 100, 3714628937],
      2: [158, 12, 11, 100, 3047424590],
      3: [148, 10, 10, 100, 1505845623],
      19999: [146, 13, 13, 100, 2043298009],
    },
    batch: [
      [51, 50, 32, 26, 16], [46, 74, 57, 30, 41], [40, 72, 69, 78, 48], [53, 3, 71, 64, 67], [23, 38, 33, 75, 66],
    ],
    labels: [24, 75, 11, 70, 77, 1, 5, 71, 53, 61],
  },
} as const;

describe.each([Lottery.MEGA_SENA, Lottery.QUINA] as const)('núcleo em %s', (lottery) => {
  it('reproduz os vetores do contrato', () => {
    const base = problemOf(lottery, honestHistory(lottery, 100, 20261231));
    const [topCut, midCut] = tierCuts(base.universe);
    const problem: KernelProblem = {
      ...base,
      topCut,
      midCut,
      weights: Uint32Array.from({ length: base.universe }, (_, i) => 16777216 - 150000 * i),
      observedLabels: Uint32Array.from({ length: base.universe }, (_, i) => (7 * i + 3) % base.universe),
    };
    const { totals, batch, labels } = VECTORS[lottery];

    for (const [replicate, expected] of Object.entries(totals)) {
      expect([...runReplicates(problem, Number(replicate), 1)], `repetição ${replicate}`).toEqual(expected);
    }
    expect([...runReplicates(problem, 0, 4)]).toEqual([0, 1, 2, 3].flatMap((r) => totals[r as 0 | 1 | 2 | 3]));
    expect(contestGames(problem, 0, 0)).toEqual(batch);
    expect([...replicateLabels(problem, 1)].slice(0, 10)).toEqual(labels);
  });

  it.each([2, 5, 8])('confere com o pseudocódigo escrito ao pé da letra, com %i jogos', (gamesPerContest) => {
    const { performances, validation } = measuredCase(lottery);
    for (const weights of [performances, analyzeBacktest([], lottery)]) {
      const problem = problemOf(lottery, validation.slice(0, 40), { gamesPerContest, performances: weights });
      for (const replicate of [0, 1, 7]) {
        expect([...runReplicates(problem, replicate, 1)]).toEqual(literalReplicate(problem, replicate));
      }
    }
  });

  it('as mesmas repetições em qualquer divisão dão os mesmos totais', () => {
    const { performances, validation } = measuredCase(lottery);
    const problem = problemOf(lottery, validation.slice(0, 50), { performances });
    const whole = runReplicates(problem, 0, 9);
    const parts = [[4, 5], [0, 1], [1, 3]].map(([first, count]) => ({ first, values: runReplicates(problem, first, count) }));
    const joined = new Uint32Array(whole.length);
    for (const { first, values } of parts) joined.set(values, first * RESULT_WORDS);
    expect(joined).toEqual(whole);
  });

  it('gera os mesmos lotes que o gerador de produção com os mesmos números aleatórios', () => {
    const { performances, validation } = measuredCase(lottery);
    // Sem pesos empatados: o ranking desempata pela dezena, e a permutação mudaria essa ordem.
    const ranked = performances.map((row, index) => ({ ...row, weight: row.weight - index * 1e-6 }));
    const problem = problemOf(lottery, validation, { performances: ranked });
    const popularityOf = (numbers: number[]) =>
      numbers.reduce((sum, number) => sum + problem.popularity[number - 1], 0);
    let ties = 0;
    let different = 0;

    for (let replicate = 0; replicate < 100; replicate++) {
      const labels = replicateLabels(problem, replicate);
      const permuted = ranked.map((row, index) => ({ ...row, number: labels[index] + 1 }));
      let next = (): number => 0;
      const generate = createBatchGenerator(lottery, GAMES, permuted, {
        random: {
          nextFloat: () => next() / 2 ** 32,
          nextInt: () => {
            throw new Error('O gerador não deveria pedir inteiros aqui');
          },
        },
      });
      for (let contest = 0; contest < problem.contests; contest++) {
        next = kernelStream(problem.seed, replicate, contest, 2);
        const expected = generate().games.map(({ numbers }) => numbers);
        const games = contestGames(problem, replicate, contest).map((game) => game.sort((a, b) => a - b));
        const first = games.findIndex((game, index) => game.join() !== expected[index].join());
        if (first === -1) continue;
        if (popularityOf(games[first]) === popularityOf(expected[first])) ties++;
        else different++;
      }
    }
    expect(problem.contests * 100).toBe(20_000);
    expect(different).toBe(0);
    expect(ties).toBeLessThanOrEqual(10);
  }, 60_000);
});

describe('teste 1: chance exata com pesos iguais', () => {
  it.each([
    [Lottery.MEGA_SENA, 'A', [300181, 234, 234]],
    [Lottery.MEGA_SENA, 'B', [300581, 211, 211]],
    [Lottery.QUINA, 'A', [156117, 14702, 14386]],
    [Lottery.QUINA, 'B', [156064, 14524, 14237]],
  ] as const)('%s, caso %s', (lottery, variant, expected) => {
    const [contests, replicates] = variant === 'A' ? [200, 500] : [100_000, 1];
    const published = problemOf(lottery, honestHistory(lottery, contests, 20261231));
    const problem = variant === 'A'
      ? { ...published, popularity: new Int32Array(published.universe) }
      : published;
    const totals = runReplicates(problem, 0, replicates);
    const sums = [0, 0, 0];
    totals.forEach((value, index) => {
      if (index % RESULT_WORDS < 3) sums[index % RESULT_WORDS] += value;
    });

    const { numberUniverse: N, numbersPerBet: K } = lotteryRules(lottery);
    const covered = GAMES * K;
    const pBet = singleBetAnyPrizeProbability(lottery);
    const anyPrize = (games: number) => batchAnyPrizeProbability(
      lottery,
      Array.from({ length: games }, (_, g) => Array.from({ length: K }, (_, i) => g * K + i + 1)),
    );
    // P(dois jogos disjuntos premiarem no mesmo concurso), por inclusão e exclusão.
    const pBoth = 2 * pBet - anyPrize(2);
    const pAny = anyPrize(GAMES);
    const mean = [expectedNumberHits(lottery) * GAMES, GAMES * pBet, pAny];
    const variance = [
      (covered * K * (N - K) * (N - covered)) / (N * N * (N - 1)),
      GAMES * pBet * (1 - pBet) + GAMES * (GAMES - 1) * (pBoth - pBet * pBet),
      pAny * (1 - pAny),
    ];
    const n = contests * replicates;
    sums.forEach((sum, index) => {
      expect(Math.abs(sum - n * mean[index]) / Math.sqrt(n * variance[index])).toBeLessThanOrEqual(4);
    });
    expect(sums).toEqual(expected);
  }, 60_000);
});

/** O pseudocódigo da seção 4, com listas e conjuntos no lugar das otimizações. */
function literalReplicate(problem: KernelProblem, replicate: number): number[] {
  const labels = replicateLabels(problem, replicate);
  const cuts = [0, problem.topCut, problem.midCut, problem.universe];
  const total = [0, 0, 0, 0, 0];
  for (let contest = 0; contest < problem.contests; contest++) {
    const next = kernelStream(problem.seed, replicate, contest, 2);
    const used = new Set<number>();
    let digest = 0;
    let prized = 0;
    for (let game = 0; game < problem.games; game++) {
      let best: number[] = [];
      let bestPopularity = 0;
      for (let attempt = 0; attempt < problem.candidates; attempt++) {
        const candidate: number[] = [];
        let popularity = 0;
        for (let pick = 0; pick < problem.picks; pick++) {
          const u = next();
          const v = next();
          const free = (tier: number) =>
            Array.from({ length: cuts[tier + 1] - cuts[tier] }, (_, i) => cuts[tier] + i)
              .filter((position) => !used.has(position) && !candidate.includes(position));
          let tier = u < problem.topThreshold ? 0 : u < problem.midThreshold ? 1 : 2;
          while (free(tier).length === 0) tier = (tier + 1) % 3;
          const positions = free(tier);
          const r = multiplyHigh(v, positions.reduce((sum, position) => sum + problem.weights[position], 0));
          let cumulative = 0;
          const picked = positions.find((position) => (cumulative += problem.weights[position]) > r)!;
          candidate.push(picked);
          popularity += problem.popularity[labels[picked]];
          digest = (Math.imul(digest, 31) + r + picked) >>> 0;
        }
        if (attempt === 0 || popularity < bestPopularity) {
          best = candidate;
          bestPopularity = popularity;
        }
      }
      digest = (Math.imul(digest, 31) + bestPopularity) >>> 0;
      best.forEach((position) => used.add(position));
      const hits = best.filter((position) => {
        const label = labels[position];
        return (problem.draws[4 * contest + (label >> 5)] >>> (label & 31)) & 1;
      }).length;
      total[0] += hits;
      if ((problem.prizeMask >> hits) & 1) {
        total[1]++;
        prized = 1;
      }
    }
    total[2] += prized;
    total[3]++;
    total[4] = (total[4] + digest) >>> 0;
  }
  return total;
}
