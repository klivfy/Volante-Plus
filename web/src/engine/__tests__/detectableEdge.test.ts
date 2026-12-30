import { describe, expect, it } from 'vitest';
import { Lottery } from '../../types/domain';
import { detectableEdge } from '../detectableEdge';
import { hypergeometricStdDev } from '../powerAnalysis';
import { lotteryRules } from '../prizeRules';

describe('menor vantagem detectável', () => {
  it('são 2,80 erros padrão com 1 jogo (z de 5% bilateral mais z de 80%)', () => {
    for (const lottery of Object.values(Lottery)) {
      const edge = detectableEdge(lottery, 1, 500);
      expect((edge * Math.sqrt(500)) / hypergeometricStdDev(lottery)).toBeCloseTo(2.801585, 5);
    }
  });

  it('desconta a correlação dos jogos sem repetição', () => {
    const { numberUniverse: N, numbersPerBet: n } = lotteryRules(Lottery.MEGA_SENA);
    const ratio = detectableEdge(Lottery.MEGA_SENA, 8, 500) / detectableEdge(Lottery.MEGA_SENA, 1, 500);
    expect(ratio).toBeCloseTo(Math.sqrt((N - 8 * n) / (N - n) / 8), 10);
  });
});
