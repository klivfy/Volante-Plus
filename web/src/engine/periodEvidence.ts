import { Draw, Lottery } from '../types/domain';
import { DrawSpace, drawSpace } from './prizeRules';
import { approxChi2Survival } from './statUtils';

/**
 * Compara períodos do histórico: em algum trecho, as dezenas saíram de forma
 * mais desigual do que o acaso explica?
 *
 * O histórico é dividido em 8 períodos de tamanho igual, e cada trecho contíguo
 * de períodos (36 ao todo, inclusive o histórico inteiro) passa pelo teste de
 * aderência. Olhar 36 trechos e contar só o pior inflaria os alarmes falsos,
 * então o p-valor é multiplicado por 36 (Bonferroni). Os trechos se sobrepõem,
 * e por isso a correção é conservadora.
 *
 * O resultado descreve o passado. Quem decide se o gerador usa pesos é a
 * evidência em concursos novos (`evidence/prospectiveEvidence.ts`).
 */
export const PERIOD_COUNT = 8;
export const PERIOD_SPANS = (PERIOD_COUNT * (PERIOD_COUNT + 1)) / 2;

/**
 * Nível do teste por período. O painel também acusa dezenas isoladas
 * (`numberEvidence`, cerca de 3% de alarmes falsos medidos). Os 2% daqui
 * mantêm o painel inteiro em até 5%. Mudança exige recalibração
 * (docs/calibration-contract.md).
 */
export const PERIOD_ALPHA = 0.02;

export interface PeriodSpan {
  firstContest: number;
  lastContest: number;
  firstDate: string;
  lastDate: string;
  draws: number;
  /** Desvio total do trecho. Sob o acaso, a média é `expectedStatistic`. */
  statistic: number;
  pValue: number;
}

export interface PeriodEvidence {
  /** Os 8 períodos, do mais antigo ao mais novo. */
  periods: PeriodSpan[];
  /** Trecho de menor p-valor entre os 36. */
  strongest: PeriodSpan;
  /** p-valor do trecho mais forte, já descontadas as 36 comparações. */
  correctedPValue: number;
  significant: boolean;
  expectedStatistic: number;
}

/** `null` quando algum período é curto demais para o teste (menos de 5 saídas esperadas por rótulo). */
export function periodEvidence(
  lottery: Lottery,
  draws: readonly Draw[],
  space: DrawSpace = 'numbers',
): PeriodEvidence | null {
  const { universe, drawn } = drawSpace(lottery, space);
  const history = draws
    .filter((draw) => draw.lottery === lottery)
    .sort((a, b) => a.contestNumber - b.contestNumber);
  const share = drawn / universe;
  if (Math.floor(history.length / PERIOD_COUNT) * share < 5) return null;

  const bounds = Array.from({ length: PERIOD_COUNT + 1 }, (_, index) =>
    Math.round((index * history.length) / PERIOD_COUNT));
  // Contagens acumuladas até cada limite: o trecho i..j sai por subtração.
  const running = new Array<number>(universe).fill(0);
  const cumulative = [[...running]];
  for (let period = 0; period < PERIOD_COUNT; period++) {
    for (const draw of history.slice(bounds[period], bounds[period + 1])) {
      for (const label of space === 'trevos' ? draw.trevos ?? [] : draw.numbers) running[label - 1]++;
    }
    cumulative.push([...running]);
  }

  const span = (from: number, to: number): PeriodSpan => {
    const size = bounds[to] - bounds[from];
    const expected = size * share;
    const pearson = cumulative[to].reduce(
      (sum, count, index) => sum + (count - cumulative[from][index] - expected) ** 2 / expected, 0);
    // Sorteio sem reposição: mesma correção de população finita de `numberEvidence`.
    const statistic = (pearson * (universe - 1)) / (universe - drawn);
    const first = history[bounds[from]];
    const last = history[bounds[to] - 1];
    return {
      firstContest: first.contestNumber,
      lastContest: last.contestNumber,
      firstDate: first.date,
      lastDate: last.date,
      draws: size,
      statistic,
      pValue: approxChi2Survival(statistic, universe - 1),
    };
  };

  let strongest = span(0, PERIOD_COUNT);
  for (let from = 0; from < PERIOD_COUNT; from++) {
    for (let to = from + 1; to <= PERIOD_COUNT; to++) {
      const candidate = span(from, to);
      if (candidate.pValue < strongest.pValue) strongest = candidate;
    }
  }
  const correctedPValue = Math.min(1, strongest.pValue * PERIOD_SPANS);
  return {
    periods: Array.from({ length: PERIOD_COUNT }, (_, index) => span(index, index + 1)),
    strongest,
    correctedPValue,
    significant: correctedPValue <= PERIOD_ALPHA,
    expectedStatistic: universe - 1,
  };
}
