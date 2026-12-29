import { describe, expect, it } from 'vitest';
import { Lottery } from '../../types/domain';
import { runBacktest } from '../backtestEngine';
import { chanceMeanRange } from '../hypergeometric';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';

function sample(universe: number, size: number, random: ReturnType<typeof createSeededRandom>): number[] {
  const pool = Array.from({ length: universe }, (_, i) => i + 1);
  for (let i = 0; i < size; i++) {
    const j = i + random.nextInt(universe - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, size);
}

describe('chanceMeanRange', () => {
  it('confere com a conta à mão: um jogo, um concurso da Mega-Sena', () => {
    const { high } = chanceMeanRange(Lottery.MEGA_SENA, 1, 1);
    // Var = 6 · 0,1 · 0,9 · 54/59
    expect(high).toBeCloseTo(0.6 + 1.96 * Math.sqrt((0.54 * 54) / 59), 12);
  });

  it('estreita com mais concursos e nunca fica negativa', () => {
    const short = chanceMeanRange(Lottery.QUINA, 2, 10);
    const long = chanceMeanRange(Lottery.QUINA, 2, 1000);
    expect(long.high - long.low).toBeLessThan(short.high - short.low);
    expect(chanceMeanRange(Lottery.QUINA, 1, 1).low).toBe(0);
  });

  it('recusa lote que não cabe no universo ou janela vazia', () => {
    expect(() => chanceMeanRange(Lottery.MEGA_SENA, 11, 5)).toThrow(RangeError);
    expect(() => chanceMeanRange(Lottery.MEGA_SENA, 2, 0)).toThrow(RangeError);
  });

  it.each([Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA])(
    'contém perto de 95%% das médias em sorteios uniformes (%s)',
    (lottery) => {
      const { numberUniverse, numbersDrawn, numbersPerBet } = lotteryRules(lottery);
      const random = createSeededRandom(7);
      const range = chanceMeanRange(lottery, 3, 60);
      const rounds = 4000;
      let inside = 0;
      for (let round = 0; round < rounds; round++) {
        let hits = 0;
        // Lotes disjuntos: basta contar quantas sorteadas caem nas primeiras dezenas.
        for (let contest = 0; contest < 60; contest++) {
          hits += sample(numberUniverse, numbersDrawn, random).filter((n) => n <= 3 * numbersPerBet).length;
        }
        const mean = hits / 3 / 60;
        if (mean >= range.low && mean <= range.high) inside++;
      }
      expect(inside / rounds).toBeGreaterThan(0.935);
      expect(inside / rounds).toBeLessThan(0.965);
    },
  );
});

describe('runBacktest', () => {
  it('informa a faixa do acaso e o último concurso do treino', () => {
    const draw = (contestNumber: number) => ({
      lottery: Lottery.MEGA_SENA,
      contestNumber,
      date: `2026-01-${String(contestNumber).padStart(2, '0')}`,
      numbers: [1, 2, 3, 4, 5, 6],
    });
    const report = runBacktest(Lottery.MEGA_SENA, [draw(1), draw(2)], [draw(3), draw(4)], {
      seed: 1,
      gamesPerContest: 2,
    });
    expect(report.lastTrainingContest).toBe(2);
    expect(report.chanceRange).toEqual(chanceMeanRange(Lottery.MEGA_SENA, 2, 2));
  });
});
