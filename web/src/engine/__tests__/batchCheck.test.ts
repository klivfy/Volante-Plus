import { describe, expect, it } from 'vitest';
import { Draw, GameBatch, GeneratedGame, Lottery } from '../../types/domain';
import { checkBatch } from '../batchCheck';

const batch = (lottery: Lottery, games: GeneratedGame[]): GameBatch => ({ lottery, games, strategyLabel: 'x' });
const draw = (lottery: Lottery, numbers: number[], trevos?: number[]): Draw => ({
  lottery, contestNumber: 1, date: '2026-12-29', numbers, trevos,
});

describe('checkBatch', () => {
  it('Mega-Sena: acertos, faixas da maior para a menor e maior acerto', () => {
    const check = checkBatch(
      batch(Lottery.MEGA_SENA, [
        { numbers: [1, 2, 3, 40, 41, 42] },
        { numbers: [1, 2, 3, 4, 41, 42] },
        { numbers: [1, 2, 3, 4, 5, 6] },
        { numbers: [3, 4, 5, 6, 50, 51] },
      ]),
      draw(Lottery.MEGA_SENA, [6, 5, 4, 3, 2, 1]),
    );
    expect(check.games.map(({ hits }) => hits)).toEqual([[1, 2, 3], [1, 2, 3, 4], [1, 2, 3, 4, 5, 6], [3, 4, 5, 6]]);
    expect(check.games[0].tiers).toEqual([]);
    expect(check.tierCounts.map(({ tier, count }) => [tier.label, count])).toEqual([['Sena', 1], ['Quadra', 2]]);
    expect(check.prizedBets).toBe(3);
    expect(check.bestHits).toBe(6);
  });

  it('+Milionária: cada dupla de trevos é uma aposta', () => {
    const check = checkBatch(
      batch(Lottery.MAIS_MILIONARIA, [
        { numbers: [1, 2, 30, 31, 32, 33], trevoDuplas: [[1, 2], [1, 3], [3, 4]] },
      ]),
      draw(Lottery.MAIS_MILIONARIA, [1, 2, 3, 4, 5, 6], [1, 2]),
    );
    expect(check.games[0].trevoHits).toEqual([1, 2]);
    // 2 dezenas sem trevo não premiam.
    expect(check.tierCounts.map(({ tier, count }) => [tier.key, count])).toEqual([['2+2', 1], ['2+1', 1]]);
  });

  it('Quina: duque premia, uma dezena não', () => {
    const check = checkBatch(
      batch(Lottery.QUINA, [{ numbers: [1, 2, 60, 61, 62] }, { numbers: [1, 60, 61, 62, 63] }]),
      draw(Lottery.QUINA, [1, 2, 3, 4, 5]),
    );
    expect(check.tierCounts.map(({ tier }) => tier.label)).toEqual(['Duque']);
    expect(check.games[1].tiers).toEqual([]);
  });

  it('recusa concurso de outra modalidade', () => {
    expect(() => checkBatch(batch(Lottery.QUINA, []), draw(Lottery.MEGA_SENA, [1, 2, 3, 4, 5, 6]))).toThrow(RangeError);
  });
});
