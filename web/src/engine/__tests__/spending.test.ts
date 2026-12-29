import { describe, expect, it } from 'vitest';
import { Lottery, NextDrawInfo } from '../../types/domain';
import { betDeadline, deadlineProximity, todayInBrasilia } from '../betDeadline';
import { monthlySpending, totalSpending } from '../spending';

describe('gasto', () => {
  const bets = [
    { date: '2026-12-29', paid: 0.1, received: 0 },
    { date: '2026-12-01', paid: 0.2 },
    { date: '2026-11-30', paid: 12, received: 795.2 },
  ];

  it('soma sem erro de ponto flutuante e trata valor não informado como zero', () => {
    expect(monthlySpending(bets, '2026-12')).toEqual({ bets: 2, paid: 0.3, received: 0, balance: -0.3 });
    expect(totalSpending(bets)).toEqual({ bets: 3, paid: 12.3, received: 795.2, balance: 782.9 });
    expect(monthlySpending(bets, '2027-01').bets).toBe(0);
  });
});

describe('prazo', () => {
  const draw = (lottery: Lottery, drawDate: string, estimatedPrize = 1e6): NextDrawInfo => ({
    lottery, contestNumber: 1, drawDate, estimatedPrize,
  });
  const virada = draw(Lottery.MEGA_SENA, '2027-01-01', 1e9);

  it('é o dia do sorteio, e a véspera na Mega da Virada', () => {
    expect(betDeadline(draw(Lottery.QUINA, '2026-12-29'))).toBe('2026-12-29');
    expect(betDeadline(virada)).toBe('2026-12-31');
  });

  it('usa o dia de Brasília, não o do aparelho nem o UTC', () => {
    const lateNight = new Date('2026-12-30T01:00:00Z'); // 22h do dia 29 em Brasília
    expect(todayInBrasilia(lateNight)).toBe('2026-12-29');
    expect(deadlineProximity(draw(Lottery.QUINA, '2026-12-29'), lateNight)).toBe('today');
    expect(deadlineProximity(draw(Lottery.QUINA, '2026-12-30'), lateNight)).toBe('tomorrow');
  });

  it('não avisa cedo demais nem depois do prazo', () => {
    expect(deadlineProximity(virada, new Date('2026-12-29T15:00:00Z'))).toBeNull();
    expect(deadlineProximity(virada, new Date('2026-12-31T15:00:00Z'))).toBe('today');
    expect(deadlineProximity(virada, new Date('2027-01-01T12:00:00Z'))).toBeNull();
  });
});
