import { describe, expect, it } from 'vitest';
import { Lottery } from '../../types/domain';
import { honestHistory } from '../calibration/honestHistory';
import { RESULT_WORDS, runReplicates } from '../integerKernel';
import { empiricalTwoSidedPValue } from '../nullCalibration';
import {
  NULL_TEST,
  NULL_TEST_ALPHA,
  NullTestPlan,
  planNullTest,
  runNullTest,
  summarizeNullTest,
  supportsNullTest,
} from '../nullTest';
import { wilsonInterval95 } from '../statUtils';
import { generateBiasedHistory } from './fixtures';

// Só históricos sintéticos: o real fica fora até a execução do protocolo registrado.

/** Totais com os acertos dados e os outros campos coerentes com o plano. */
function totalsOf(plan: NullTestPlan, hits: number[], prizes = hits.map(() => 1)): Uint32Array {
  return Uint32Array.from(hits.flatMap((hit, i) => [hit, prizes[i], prizes[i], plan.problem.contests, 0]));
}

describe('planNullTest', () => {
  const draws = honestHistory(Lottery.MEGA_SENA, 400, 1);

  it('divide pela data do concurso no fim dos 75% e ignora a ordem de entrada', () => {
    const plan = planNullTest(Lottery.MEGA_SENA, draws);
    expect(plan).toMatchObject({
      trainingDraws: 300, validationDraws: 100, cutoffDate: draws[299].date, lastContest: 400,
    });
    expect(plan.problem).toMatchObject({ seed: NULL_TEST.seed, games: 5, contests: 100 });
    expect(planNullTest(Lottery.MEGA_SENA, [...draws].reverse())).toEqual(plan);
  });

  it('concursos na data de corte ficam todos no treino', () => {
    const sameDay = draws.map((draw, i) => (i === 300 ? { ...draw, date: draws[299].date } : draw));
    expect(planNullTest(Lottery.MEGA_SENA, sameDay)).toMatchObject({ trainingDraws: 301, validationDraws: 99 });
  });

  it('os pesos não dependem da validação', () => {
    const other = honestHistory(Lottery.MEGA_SENA, 400, 2);
    const changed = draws.map((draw, i) => (i >= 300 ? { ...draw, numbers: other[i].numbers } : draw));
    const { problem } = planNullTest(Lottery.MEGA_SENA, draws);
    const { problem: after } = planNullTest(Lottery.MEGA_SENA, changed);
    expect(after.weights).toEqual(problem.weights);
    expect(after.observedLabels).toEqual(problem.observedLabels);
    expect(after.draws).not.toEqual(problem.draws);
  });

  it('recusa modalidade não coberta, histórico curto e validação vazia', () => {
    expect(supportsNullTest(Lottery.MAIS_MILIONARIA)).toBe(false);
    expect(() => planNullTest(Lottery.MAIS_MILIONARIA, honestHistory(Lottery.MAIS_MILIONARIA, 400, 1))).toThrow(RangeError);
    expect(() => planNullTest(Lottery.MEGA_SENA, draws.slice(1))).toThrow(RangeError);
    const oneDay = draws.map((draw) => ({ ...draw, date: '2026-01-01' }));
    expect(() => planNullTest(Lottery.MEGA_SENA, oneDay)).toThrow(RangeError);
    for (const replicates of [0, 1.5]) {
      expect(() => runNullTest(Lottery.MEGA_SENA, draws, { replicates })).toThrow(RangeError);
    }
  });
});

describe('summarizeNullTest', () => {
  const plan = planNullTest(Lottery.QUINA, honestHistory(Lottery.QUINA, 400, 1));
  const spread = Array.from({ length: 39 }, (_, i) => 150 + (i % 5));

  it('p mínimo com 39 repetições é igual ao alfa e já acusa, dos dois lados', () => {
    expect(NULL_TEST_ALPHA).toBe(0.025);
    const above = summarizeNullTest(plan, totalsOf(plan, [400, ...spread]));
    expect(above).toMatchObject({ replicates: 39, pValue: 1 / 40, verdict: 'acima-do-nulo' });
    expect(above.pValueInterval).toEqual(wilsonInterval95(0, 39));
    expect(above.observedMeanHits).toBe(400 / 500);
    expect(above.nullMeanHits.mean).toBeCloseTo(spread.reduce((a, b) => a + b, 0) / 39 / 500, 12);
    expect(summarizeNullTest(plan, totalsOf(plan, [10, ...spread])).verdict).toBe('abaixo-do-nulo');
    expect(summarizeNullTest(plan, totalsOf(plan, [152, ...spread])).verdict).toBe('consistente-com-o-acaso');
  });

  it('os prêmios têm valor p próprio e não mudam o rótulo', () => {
    const prizes = [90, ...spread.map((_, i) => 10 + (i % 3))];
    const result = summarizeNullTest(plan, totalsOf(plan, [152, ...spread], prizes));
    expect(result.prizePValue).toBe(1 / 40);
    expect(result.verdict).toBe('consistente-com-o-acaso');
  });

  it('recusa totais incompletos', () => {
    const totals = totalsOf(plan, [152, ...spread]);
    expect(() => summarizeNullTest(plan, totals.slice(0, -1))).toThrow(RangeError);
    expect(() => summarizeNullTest(plan, totals.slice(0, RESULT_WORDS))).toThrow(RangeError);
    totals[3 * RESULT_WORDS + 3]--;
    expect(() => summarizeNullTest(plan, totals)).toThrow(RangeError);
  });

  it('runNullTest é o resumo das repetições 0 a R', () => {
    const draws = honestHistory(Lottery.QUINA, 400, 1);
    expect(runNullTest(Lottery.QUINA, draws, { replicates: 20 })).toEqual(
      summarizeNullTest(plan, runReplicates(plan.problem, 0, 21)),
    );
  });
});

describe('centro do valor p', () => {
  it('inclui a observada na média', () => {
    // Só com as réplicas, o centro seria 2,5 e nenhuma ficaria tão longe quanto 6.
    // Com a observada, ele vai a 3,2 e a réplica 0 passa a ficar mais longe.
    expect(empiricalTwoSidedPValue(6, [0, 3, 3, 4])).toBe(2 / 5);
  });
});

describe('teste 2: controle negativo', () => {
  it.each([
    [Lottery.MEGA_SENA, 5],
    [Lottery.QUINA, 1],
  ])('%s: poucos alarmes em 300 históricos honestos', (lottery, expected) => {
    let alarms = 0;
    for (let i = 0; i < 300; i++) {
      const result = runNullTest(lottery, honestHistory(lottery, 400, NULL_TEST.seed + i), { replicates: 39 });
      if (result.verdict !== 'consistente-com-o-acaso') alarms++;
    }
    expect(wilsonInterval95(alarms, 300).upper).toBeLessThanOrEqual(0.075);
    expect(alarms).toBe(expected);
  }, 120_000);
});

describe('teste 3: controle positivo', () => {
  it.each([Lottery.MEGA_SENA, Lottery.QUINA])('%s: encontra dezenas favorecidas com peso 8', (lottery) => {
    const verdicts = Array.from({ length: 30 }, (_, i) =>
      runNullTest(lottery, generateBiasedHistory(lottery, 400, NULL_TEST.seed + i, 8), { replicates: 39 }).verdict);
    expect(verdicts.filter((verdict) => verdict === 'acima-do-nulo').length).toBeGreaterThanOrEqual(28);
    expect(verdicts).not.toContain('abaixo-do-nulo');
  }, 60_000);
});
