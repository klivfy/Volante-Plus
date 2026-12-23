import { describe, expect, it } from 'vitest';
import { Draw, Lottery } from '../../types/domain';
import { honestHistory } from '../calibration/honestHistory';
import { hitsToPerformances } from '../calibration/runner';
import { numberEvidence } from '../numberEvidence';
import { PERIOD_COUNT, PERIOD_SPANS, periodEvidence } from '../periodEvidence';

const mega = (count: number, seed = 11): Draw[] => honestHistory(Lottery.MEGA_SENA, count, seed);

describe('evidência por período', () => {
  it('os períodos cobrem o histórico sem sobra nem repetição', () => {
    const evidence = periodEvidence(Lottery.MEGA_SENA, mega(1003))!;
    expect(evidence.periods).toHaveLength(PERIOD_COUNT);
    expect(evidence.periods[0].firstContest).toBe(1);
    expect(evidence.periods.at(-1)?.lastContest).toBe(1003);
    expect(evidence.periods.reduce((sum, period) => sum + period.draws, 0)).toBe(1003);
    evidence.periods.slice(1).forEach((period, index) =>
      expect(period.firstContest).toBe(evidence.periods[index].lastContest + 1));
  });

  it('no histórico inteiro, usa a mesma estatística de numberEvidence', () => {
    // Oito cópias do mesmo bloco: todo trecho repete a proporção, e o mais longo é o mais desviado.
    const block = mega(100);
    const draws = Array.from({ length: 800 }, (_, index) => ({ ...block[index % 100], contestNumber: index + 1 }));
    const { strongest } = periodEvidence(Lottery.MEGA_SENA, draws)!;
    expect(strongest.draws).toBe(800);
    const { chiSquare } = numberEvidence(Lottery.MEGA_SENA, hitsToPerformances(Lottery.MEGA_SENA, draws));
    expect(strongest.statistic).toBeCloseTo(chiSquare.statistic, 8);
    expect(strongest.pValue).toBeCloseTo(chiSquare.pValue, 12);
  });

  it('acusa e localiza um desvio que só existe em parte do histórico', () => {
    const draws = mega(1600).map((draw, index) =>
      index >= 800 && index < 1200 && index % 4 === 0 ? { ...draw, numbers: [1, 2, 3, 4, 5, 6] } : draw);
    const evidence = periodEvidence(Lottery.MEGA_SENA, draws)!;
    expect(evidence.significant).toBe(true);
    expect(evidence.strongest).toMatchObject({ firstContest: 801, lastContest: 1200 });
  });

  it('desconta as 36 comparações, até o máximo de 100%', () => {
    expect(PERIOD_SPANS).toBe(36);
    for (let seed = 0; seed < 20; seed++) {
      const { strongest, correctedPValue } = periodEvidence(Lottery.MEGA_SENA, mega(800, seed))!;
      expect(correctedPValue).toBeCloseTo(Math.min(1, strongest.pValue * 36), 12);
    }
  });

  it('não conclui com períodos curtos demais, e aceita os trevos', () => {
    expect(periodEvidence(Lottery.MEGA_SENA, mega(399))).toBeNull();
    expect(periodEvidence(Lottery.MEGA_SENA, mega(400))).not.toBeNull();
    expect(periodEvidence(Lottery.MEGA_SENA, [])).toBeNull();
    const milionaria = honestHistory(Lottery.MAIS_MILIONARIA, 417, 5);
    expect(periodEvidence(Lottery.MAIS_MILIONARIA, milionaria, 'trevos')?.expectedStatistic).toBe(5);
  });

  it('não depende da ordem de entrada', () => {
    const draws = mega(800);
    expect(periodEvidence(Lottery.MEGA_SENA, [...draws].reverse())).toEqual(periodEvidence(Lottery.MEGA_SENA, draws));
  });
});
