import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Draw, Lottery, NumberPerformance } from '../../types/domain';
import { honestHistory } from '../calibration/honestHistory';
import { frequencyFairnessTest, gapTest, serialCorrelationTest } from '../fairnessTests';
import { MID_TIER_SHARE, TOP_TIER_SHARE } from '../gameGenerator';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';
import { generateForStrategy, StrategyName } from '../strategyBenchmark';
import { shuffleArray } from '../statUtils';
import {
  combineUnifiedResult,
  deviatedControlMeasures,
  evaluateMeasures,
  honestControlMeasures,
  honestMeasures,
  planUnifiedResult,
  preparePool,
  reachMeasures,
  syntheticDraws,
  UNIFIED_RESULT_PROTOCOL,
  UnifiedMeasure,
  unifiedMeasures,
  UnifiedPlan,
  unifiedProblem,
  unifiedReading,
} from '../unifiedResult';

/** Todos os históricos deste arquivo são sintéticos. O protocolo proíbe medir os reais antes dos controles. */

const LOTTERIES = [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA];

function planOf(draws: Draw[], training: number, sizes?: Parameters<typeof planUnifiedResult>[1]): UnifiedPlan {
  const cutoffDate = [...draws].map((draw) => draw.date).sort()[training - 1];
  const planning = planUnifiedResult({ lottery: draws[0].lottery, draws, cutoffDate }, sizes);
  if (!planning.ok) throw new Error(planning.reason);
  return planning.plan;
}

const valueOf = (plan: UnifiedPlan, measure: UnifiedMeasure): number =>
  plan.observed[unifiedMeasures(plan.lottery).indexOf(measure)];

// Referências escritas direto do texto do protocolo, sem preocupação com velocidade.

const countsOf = (draws: Draw[], universe: number): number[] =>
  Array.from({ length: universe }, (_, i) => draws.filter((draw) => draw.numbers.includes(i + 1)).length);

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

function referenceZ(v: number[], q: number[]): number {
  const [mv, mq] = [mean(v), mean(q)];
  const sum = (term: (i: number) => number): number => v.reduce((total, _, i) => total + term(i), 0);
  const product = sum((i) => (v[i] - mv) ** 2) * sum((i) => (q[i] - mq) ** 2);
  return product === 0 ? 0 : sum((i) => (v[i] - mv) * (q[i] - mq)) / Math.sqrt(product / (v.length - 1));
}

const rankingOf = (counts: number[]): number[] =>
  counts.map((_, i) => i).sort((a, b) => counts[b] - counts[a] || a - b);

function referenceScores(counts: number[]): number[] {
  const universe = counts.length;
  const [top, mid] = [Math.ceil(0.4 * universe), Math.ceil(0.3 * universe)];
  const scores = new Array<number>(universe).fill(0);
  rankingOf(counts).forEach((number, i) => {
    scores[number] = i < top ? 0.7 / top : i < top + mid ? 0.2 / mid : 0.1 / (universe - top - mid);
  });
  return scores;
}

function referenceRolling(draws: Draw[], universe: number, blockSize: number): number {
  let weighted = 0;
  for (let start = 104; start < draws.length; start += blockSize) {
    const block = draws.slice(start, start + blockSize);
    const scores = referenceScores(countsOf(draws.slice(0, start), universe));
    weighted += referenceZ(countsOf(block, universe), scores) * Math.sqrt(block.length);
  }
  return weighted / Math.sqrt(draws.length - 104);
}

const performancesOf = (counts: number[]): NumberPerformance[] =>
  counts.map((count, i) => ({ number: i + 1, hitCount: count, simulatedHitRate: 0, weight: count, tier: 'mid' }));

function inclusionOf(strategy: StrategyName, lottery: Lottery, counts: number[], games: number, seed: number): number[] {
  const played = new Array<number>(counts.length).fill(0);
  for (const game of generateForStrategy(strategy, lottery, performancesOf(counts), games, createSeededRandom(seed))) {
    for (const number of game) played[number - 1] += 1 / games;
  }
  return played;
}

describe('números registrados', () => {
  const text = readFileSync(resolve(__dirname, '../../../../docs/estudos/resultado-unico/protocolo.md'), 'utf8');
  const P = UNIFIED_RESULT_PROTOCOL;

  it('são os do protocolo publicado', () => {
    const pt = (value: number): string => value.toLocaleString('pt-BR');
    const stated = [
      `versão ${P.version}`,
      `A semente é ${P.seed}.`,
      `São gerados ${pt(P.replicates)} históricos honestos`,
      `com \`i\` de 1 a ${pt(P.replicates)}`,
      `\`c ≥ ${P.minTraining}\` e \`n − c ≥ ${P.minValidation}\``,
      `blocos seguidos de ${P.blockSize[Lottery.MEGA_SENA]} (Mega-Sena e Quina) ou ${P.blockSize[Lottery.MAIS_MILIONARIA]} (+Milionária)`,
      `As primeiras \`ceil(0,${P.tiers.topSize} N)\` dividem 0,${P.tiers.topShare}.`,
      `As \`ceil(0,${P.tiers.midSize} N)\` seguintes dividem 0,${P.tiers.midShare}.`,
      `As demais dividem 0,${P.tiers.lowShare}.`,
      `fração em ${pt(P.strategyGames)} jogos`,
      `Em ${P.reach.replicates} históricos com ${P.deviation.numbers} dezenas de peso ${pt(P.deviation.weight)}`,
      `fica com valor p até ${pt(P.alpha)}`,
      `Abaixo de ${P.reach.minimum * 100}%`,
      `a semente somada a ${pt(P.seedOffsets.honestControl)} e ao índice`,
      `a semente somada a ${pt(P.seedOffsets.deviatedControl)} e ao índice`,
    ];
    for (const phrase of stated) expect(text).toContain(phrase);
    expect(P.blockSize[Lottery.QUINA]).toBe(P.blockSize[Lottery.MEGA_SENA]);
  });

  it('dão as proporções do gerador', () => {
    expect(P.tiers.topShare / 10).toBe(TOP_TIER_SHARE);
    expect(P.tiers.midShare / 10).toBe(MID_TIER_SHARE);
  });
});

describe.each(LOTTERIES)('medidas de %s', (lottery) => {
  const rules = lotteryRules(lottery);
  const blockSize = UNIFIED_RESULT_PROTOCOL.blockSize[lottery];
  // O último bloco fica menor que os outros nas três modalidades.
  const cases = [0, 1, 2].map((seed) => {
    const draws = honestHistory(lottery, 417, 900 + seed);
    return { draws, training: 250, plan: planOf(draws, 250) };
  });

  it('frequência, sequência e intervalos são os da Análise Avançada', () => {
    for (const { draws, plan } of cases) {
      expect(valueOf(plan, 'frequencia')).toBeCloseTo(frequencyFairnessTest(draws, lottery).chi2, 9);
      const r = serialCorrelationTest(draws, lottery).lag1Correlation;
      expect(valueOf(plan, 'sequencia')).toBeCloseTo((r * Math.sqrt(414)) / Math.sqrt(1 - r * r), 9);
      const widest = Math.max(...gapTest(draws, lottery).map((row) => Math.abs(row.zScore)));
      expect(valueOf(plan, 'intervalos')).toBeCloseTo(widest, 9);
    }
  });

  it('pesos no corte e pesos refeitos seguem o texto do protocolo', () => {
    for (const { draws, training, plan } of cases) {
      const scores = referenceScores(countsOf(draws.slice(0, training), rules.numberUniverse));
      const validation = countsOf(draws.slice(training), rules.numberUniverse);
      expect(valueOf(plan, 'pesos-no-corte')).toBeCloseTo(referenceZ(validation, scores), 9);
      expect((draws.length - 104) % blockSize).not.toBe(0);
      expect(valueOf(plan, 'pesos-refeitos'))
        .toBeCloseTo(referenceRolling(draws, rules.numberUniverse, blockSize), 9);
    }
  });

  it('estratégias usam a chance de cada dezena entrar no jogo', () => {
    const { seed, strategyGames } = UNIFIED_RESULT_PROTOCOL;
    const fixed = (['gap-maximizer', 'sum-window', 'parity-balanced', 'no-consecutive'] as const)
      .map((strategy) => inclusionOf(strategy, lottery, new Array(rules.numberUniverse).fill(1), strategyGames, seed));
    for (const { draws, training, plan } of cases) {
      const trained = countsOf(draws.slice(0, training), rules.numberUniverse);
      const validation = countsOf(draws.slice(training), rules.numberUniverse);
      const coldest = trained.map((_, i) => i).sort((a, b) => trained[a] - trained[b] || a - b).slice(0, 4);
      const others = (rules.numbersPerBet - 4) / (rules.numberUniverse - 4);
      const cold = trained.map((_, i) => (coldest.includes(i) ? 1 : others));
      // A chance escrita acima é a do gerador de verdade.
      inclusionOf('cold-numbers', lottery, trained, 4_000, 1)
        .forEach((share, i) => expect(Math.abs(share - cold[i])).toBeLessThan(0.02));
      const hot = inclusionOf('frequency-pure', lottery, trained, 1, 1);
      const expected = Math.max(...[hot, cold, ...fixed].map((q) => Math.abs(referenceZ(validation, q))));
      expect(valueOf(plan, 'estrategias')).toBeCloseTo(expected, 9);
    }
  });

  it('nenhum bloco usa concurso posterior a ele', () => {
    const { draws } = cases[0];
    const end = 104 + 2 * blockSize;
    const changed = [...draws.slice(0, end), ...honestHistory(lottery, 417, 77).slice(end)];
    // z · raiz(t) do último bloco, pela diferença entre dois históricos que só diferem nele.
    const accumulated = (history: Draw[]): number =>
      valueOf(planOf(history, 104), 'pesos-refeitos') * Math.sqrt(history.length - 104);
    const lastBlock = (history: Draw[], start: number): number => referenceZ(
      countsOf(history.slice(start, start + blockSize), rules.numberUniverse),
      referenceScores(countsOf(history.slice(0, start), rules.numberUniverse)),
    ) * Math.sqrt(blockSize);
    const upTo = end + blockSize;
    const before = [draws, changed].map((history) =>
      accumulated(history.slice(0, upTo)) - lastBlock(history, end));
    expect(before[0]).toBeCloseTo(before[1], 9);
    expect(before[0]).toBeCloseTo(accumulated(draws.slice(0, end)), 9);
  });

  it('não dependem da ordem de chegada nem da repartição', () => {
    const { draws, plan } = cases[0];
    const shuffled = shuffleArray(draws, createSeededRandom(5))
      .map((draw) => ({ ...draw, numbers: [...draw.numbers].reverse() }));
    expect(planOf(shuffled, 250)).toEqual(plan);

    const whole = honestMeasures(plan, 1, 20);
    expect(honestMeasures(structuredClone(plan), 1, 20)).toEqual(whole);
    const parts = [[1, 1], [2, 9], [10, 20]].flatMap(([from, to]) => [...honestMeasures(plan, from, to)]);
    expect(parts).toEqual([...whole]);
    expect([...reachMeasures(plan, 1, 4), ...reachMeasures(plan, 5, 6)]).toEqual([...reachMeasures(plan, 1, 6)]);
  });

  it('o histórico i vem da semente somada ao índice', () => {
    const { seed, seedOffsets, deviation } = UNIFIED_RESULT_PROTOCOL;
    const problem = unifiedProblem(lottery, 417, 250);
    const stride = unifiedMeasures(lottery).length;
    expect(syntheticDraws(lottery, 300, 42).map(({ numbers, trevos }) => ({ numbers, trevos })))
      .toEqual(honestHistory(lottery, 300, 42).map(({ numbers, trevos }) => ({ numbers, trevos })));
    const measured = (offset: number, weight: number | null): Float64Array =>
      planOf(syntheticDraws(lottery, 417, seed + offset + 3, weight), 250).observed;
    expect(honestMeasures(problem, 1, 3).slice(2 * stride)).toEqual(measured(0, null));
    expect(honestControlMeasures(problem, 3, 3)).toEqual(measured(seedOffsets.honestControl, null));
    expect(deviatedControlMeasures(problem, 3, 3)).toEqual(measured(seedOffsets.deviatedControl, deviation.weight));
    expect(reachMeasures(problem, 3, 3)).toEqual(measured(seedOffsets.reach, deviation.weight));
  });
});

it('trevos da +Milionária: qui-quadrado com a mesma correção', () => {
  const draws = honestHistory(Lottery.MAIS_MILIONARIA, 417, 12);
  const expected = (417 * 2) / 6;
  const pearson = [1, 2, 3, 4, 5, 6]
    .map((trevo) => draws.filter((draw) => draw.trevos?.includes(trevo)).length)
    .reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
  expect(valueOf(planOf(draws, 200), 'trevos')).toBeCloseTo(pearson / (4 / 5), 9);
  expect(unifiedMeasures(Lottery.QUINA)).not.toContain('trevos');
});

it('z é a posição da soma entre todas as trocas de dezena', () => {
  const v = [3, 0, 2, 7, 1, 1];
  const q = [0.35, 0.1, 0.35, 0.1, 0.05, 0.05];
  const permutations = (items: number[]): number[][] => items.length === 0
    ? [[]]
    : items.flatMap((item, i) => permutations(items.toSpliced(i, 1)).map((rest) => [item, ...rest]));
  const sums = permutations(q).map((order) => order.reduce((sum, score, i) => sum + score * v[i], 0));
  const deviation = Math.sqrt(mean(sums.map((sum) => (sum - mean(sums)) ** 2)));
  const observed = q.reduce((sum, score, i) => sum + score * v[i], 0);
  expect(referenceZ(v, q)).toBeCloseTo((observed - mean(sums)) / deviation, 9);
  expect(referenceZ([2, 2, 2], [1, 0, 0])).toBe(0);
});

it('as 6 dezenas com desvio saem na proporção do peso', () => {
  const draws = syntheticDraws(Lottery.QUINA, 7_192, 31, 3);
  const counts = countsOf(draws, 80).sort((a, b) => b - a);
  // Na primeira dezena de cada concurso a razão é 3. A reposição proibida a reduz um pouco nas demais.
  const ratio = mean(counts.slice(0, 6)) / mean(counts.slice(6));
  expect(ratio).toBeGreaterThan(2.7);
  expect(ratio).toBeLessThan(3);
  expect(counts[5]).toBeGreaterThan(1.5 * counts[6]);
  expect(() => syntheticDraws(Lottery.QUINA, 10, 1, 1.3)).toThrow(RangeError);
});

/** Refaz os postos de todo o grupo com o observado dentro. */
function naiveEvaluation(pool: Float64Array, observed: number[]): [number, number, number[]] {
  const stride = observed.length;
  const group = [observed, ...Array.from({ length: pool.length / stride }, (_, i) =>
    [...pool.slice(i * stride, (i + 1) * stride)])];
  const pValues = group.map((history) => history.map((value, m) =>
    group.filter((other) => Math.abs(other[m]) >= Math.abs(value)).length / group.length));
  const best = pValues.map((row) => Math.min(...row));
  return [
    best.filter((value) => value <= best[0]).length / group.length,
    group.filter((history) => history[5] >= observed[5]).length / group.length,
    pValues[0],
  ];
}

describe('resultado único', () => {
  it('avaliação rápida igual à que refaz tudo, também com empates', () => {
    const random = createSeededRandom(8);
    for (const [size, levels] of [[1, 3], [12, 4], [40, 6], [60, 1_000]]) {
      const value = (): number => random.nextInt(levels) - Math.floor(levels / 2);
      const pool = Float64Array.from({ length: size * 6 }, value);
      const prepared = preparePool(Lottery.MEGA_SENA, pool);
      for (let round = 0; round < 60; round++) {
        const observed = Array.from({ length: 6 }, value);
        const [unified, direction, pValues] = naiveEvaluation(pool, observed);
        expect(evaluateMeasures(prepared, observed)).toEqual({
          unified, direction, pValues, reading: unifiedReading(unified, direction),
        });
      }
    }
  });

  it('avaliação rápida igual à que refaz tudo com medidas de verdade', () => {
    const problem = unifiedProblem(Lottery.MAIS_MILIONARIA, 200, 104);
    const pool = honestMeasures(problem, 1, 150);
    const prepared = preparePool(Lottery.MAIS_MILIONARIA, pool);
    const controls = deviatedControlMeasures(problem, 1, 25);
    for (let i = 0; i < 25; i++) {
      const observed = [...controls.slice(i * 7, (i + 1) * 7)];
      const { unified, direction, pValues } = evaluateMeasures(prepared, observed);
      expect([unified, direction, pValues]).toEqual(naiveEvaluation(pool, observed));
    }
  });

  it('leituras do protocolo, com os limites incluídos', () => {
    expect(unifiedReading(251 / 5_000, 1 / 5_000)).toBe('sem-sinal');
    expect(unifiedReading(250 / 5_000, 251 / 5_000)).toBe('desvio-nao-acompanhado');
    expect(unifiedReading(250 / 5_000, 250 / 5_000)).toBe('sinal-no-passado');
  });

  it('honesto costuma dar "sem sinal" e desvio forte dá "sinal no passado"', () => {
    const problem = unifiedProblem(Lottery.MEGA_SENA, 1_000, 500);
    const pool = honestMeasures(problem, 1, 299);
    const prepared = preparePool(Lottery.MEGA_SENA, pool);
    const honest = honestControlMeasures(problem, 1, 200);
    let alarms = 0;
    for (let i = 0; i < 200; i++) {
      if (evaluateMeasures(prepared, honest.subarray(i * 6, (i + 1) * 6)).unified <= 0.05) alarms++;
    }
    expect(alarms).toBeLessThanOrEqual(22);

    const reach = reachMeasures(problem, 1, 30);
    for (const seed of [1, 2, 3]) {
      const plan = planOf(syntheticDraws(Lottery.MEGA_SENA, 1_000, seed, 3), 500, { replicates: 299, reachReplicates: 30 });
      const result = combineUnifiedResult(plan, pool, reach);
      expect(result.reading).toBe('sinal-no-passado');
      expect(result).toMatchObject({ contests: 1_000, training: 500, validation: 500, lastContest: 1_000, replicates: 299 });
    }
  });

  it('alcance: valor p de "pesos no corte" contra o grupo honesto, com aviso abaixo de 50%', () => {
    const sizes = { replicates: 199, reachReplicates: 40 };
    const combined = (contests: number, training: number) => {
      const plan = planOf(syntheticDraws(Lottery.MEGA_SENA, contests, 4), training, sizes);
      const pool = honestMeasures(plan, 1, 199);
      const reach = reachMeasures(plan, 1, 40);
      const at = (values: Float64Array): number[] => [...values].filter((_, i) => i % 6 === 3).map(Math.abs);
      const detected = at(reach).filter((z) => (1 + at(pool).filter((other) => other >= z).length) / 200 <= 0.05);
      const result = combineUnifiedResult(plan, pool, reach);
      expect(result.reach).toBe(detected.length / 40);
      return result;
    };
    expect(combined(124, 104).shortWindow).toBe(true);
    expect(combined(3_099, 1_500).shortWindow).toBe(false);
  });

  it('exige o grupo inteiro e todos os valores calculados', () => {
    const plan = planOf(honestHistory(Lottery.MEGA_SENA, 130, 1), 104, { replicates: 5, reachReplicates: 2 });
    const pool = honestMeasures(plan, 1, 5);
    const reach = reachMeasures(plan, 1, 2);
    expect(() => combineUnifiedResult(plan, pool, reach)).not.toThrow();
    expect(() => combineUnifiedResult(plan, pool.slice(6), reach)).toThrow(RangeError);
    expect(() => combineUnifiedResult(plan, pool, reach.slice(6))).toThrow(RangeError);
    expect(() => combineUnifiedResult(plan, pool.with(7, NaN), reach)).toThrow(RangeError);
    expect(() => honestMeasures(plan, 0, 5)).toThrow(RangeError);
  });

  it('sem quantidades de teste, o plano usa as registradas', () => {
    expect(planOf(honestHistory(Lottery.MEGA_SENA, 130, 1), 104)).toMatchObject({ replicates: 4_999, reachReplicates: 200 });
  });
});

describe('recusas', () => {
  const draws = honestHistory(Lottery.MEGA_SENA, 200, 3);
  const refusal = (history: Draw[], cutoffDate: string, lottery = Lottery.MEGA_SENA) => {
    const planning = planUnifiedResult({ lottery, draws: history, cutoffDate });
    return planning.ok ? null : planning.reason;
  };

  it('janela curta demais em cada lado do corte', () => {
    expect(refusal(draws, draws[102].date)).toBe('treino-curto');
    expect(refusal(draws, draws[103].date)).toBeNull();
    expect(refusal(draws, draws[179].date)).toBeNull();
    expect(refusal(draws, draws[180].date)).toBe('validacao-curta');
    expect(refusal([], draws[0].date)).toBe('treino-curto');
  });

  it('modalidade misturada, concurso repetido e dezenas fora da regra', () => {
    const cutoff = draws[120].date;
    expect(refusal([...draws, { ...draws[0], lottery: Lottery.QUINA }], cutoff)).toBe('modalidade-misturada');
    expect(refusal([...draws, draws[0]], cutoff)).toBe('concurso-invalido');
    for (const numbers of [[1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 5], [1, 2, 3, 4, 5, 61]]) {
      expect(refusal([{ ...draws[0], numbers }, ...draws.slice(1)], cutoff)).toBe('concurso-invalido');
    }
    const milionaria = honestHistory(Lottery.MAIS_MILIONARIA, 200, 3);
    expect(refusal([{ ...milionaria[0], trevos: undefined }, ...milionaria.slice(1)], cutoff, Lottery.MAIS_MILIONARIA))
      .toBe('concurso-invalido');
  });
});
