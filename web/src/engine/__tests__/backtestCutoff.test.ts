import { describe, expect, it } from 'vitest';
import {
  cutoffBounds,
  cutoffMonthsAgo,
  cutoffShortcuts,
  MIN_TRAINING_CONTESTS,
  MIN_TRAINING_CUTOFF_DATES,
  todayUtcIso,
  validateCutoffDate,
} from '../backtestCutoff';
import megaHistory from '../../data/history/megasena.json';
import milionariaHistory from '../../data/history/maismilionaria.json';
import quinaHistory from '../../data/history/quina.json';
import { MIN_CUTOFF_DATES } from '../backtestEngine';
import { Lottery } from '../../types/domain';

const TODAY = '2026-10-28';
const ALL_LOTTERIES = [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA];

describe('cutoffBounds', () => {
  it('piso = primeiro sorteio oficial de cada modalidade (concurso 1)', () => {
    // Pin dos registros oficiais: Mega-Sena 11/03/1996, +Milionária 28/05/2022,
    // Quina 13/03/1994 — conferidos contra o seed versionado (data/history).
    expect(cutoffBounds(Lottery.MEGA_SENA, TODAY).min).toBe('1996-03-11');
    expect(cutoffBounds(Lottery.MAIS_MILIONARIA, TODAY).min).toBe('2022-05-28');
    expect(cutoffBounds(Lottery.QUINA, TODAY).min).toBe('1994-03-13');
  });

  it('teto = dia atual informado, para as três modalidades', () => {
    for (const lottery of ALL_LOTTERIES) {
      expect(cutoffBounds(lottery, TODAY).max).toBe(TODAY);
    }
  });
});

describe('todayUtcIso', () => {
  it('deriva a data UTC de um instante (yyyy-MM-dd), não a data local', () => {
    expect(todayUtcIso(new Date('2026-10-28T23:45:00Z'))).toBe('2026-10-28');
    expect(todayUtcIso(new Date('2026-01-01T00:15:00Z'))).toBe('2026-01-01');
  });
});

describe('validateCutoffDate', () => {
  it('aceita o próprio primeiro sorteio e o próprio dia atual (limites inclusivos)', () => {
    expect(validateCutoffDate('1996-03-11', Lottery.MEGA_SENA, TODAY)).toEqual({
      ok: true,
      value: '1996-03-11',
    });
    expect(validateCutoffDate(TODAY, Lottery.QUINA, TODAY)).toEqual({ ok: true, value: TODAY });
  });

  it('rejeita data anterior ao primeiro sorteio da modalidade — por modalidade', () => {
    expect(validateCutoffDate('1996-03-10', Lottery.MEGA_SENA, TODAY)).toEqual({
      ok: false,
      reason: 'before-first-draw',
    });
    // O valor antigo (errôneo) da Mega no código, 1995-03-11, agora é rejeitado.
    expect(validateCutoffDate('1995-03-11', Lottery.MEGA_SENA, TODAY)).toEqual({
      ok: false,
      reason: 'before-first-draw',
    });
    expect(validateCutoffDate('2022-05-27', Lottery.MAIS_MILIONARIA, TODAY)).toEqual({
      ok: false,
      reason: 'before-first-draw',
    });
    expect(validateCutoffDate('1994-03-12', Lottery.QUINA, TODAY)).toEqual({
      ok: false,
      reason: 'before-first-draw',
    });
  });

  it('rejeita data futura — nada posterior ao dia atual', () => {
    expect(validateCutoffDate('2026-10-29', Lottery.MEGA_SENA, TODAY)).toEqual({
      ok: false,
      reason: 'future',
    });
    expect(validateCutoffDate('2027-01-01', Lottery.QUINA, TODAY)).toEqual({
      ok: false,
      reason: 'future',
    });
  });

  it('rejeita formato fora de yyyy-MM-dd', () => {
    expect(validateCutoffDate('11/03/1996', Lottery.MEGA_SENA, TODAY)).toEqual({
      ok: false,
      reason: 'invalid-format',
    });
    expect(validateCutoffDate('', Lottery.QUINA, TODAY)).toEqual({
      ok: false,
      reason: 'invalid-format',
    });
  });
});

describe('cutoffMonthsAgo', () => {
  it('volta os meses e respeita o fim do mês', () => {
    expect(cutoffMonthsAgo(Lottery.MEGA_SENA, '2026-12-29', 12)).toBe('2025-12-29');
    expect(cutoffMonthsAgo(Lottery.MEGA_SENA, '2026-08-31', 6)).toBe('2026-02-28');
    expect(cutoffMonthsAgo(Lottery.MEGA_SENA, '2026-03-15', 6)).toBe('2025-09-15');
  });

  it('não passa do primeiro sorteio', () => {
    expect(cutoffMonthsAgo(Lottery.MAIS_MILIONARIA, '2023-01-10', 24)).toBe(MIN_CUTOFF_DATES[Lottery.MAIS_MILIONARIA]);
  });
});

describe('atalhos do programa de Windows', () => {
  const byId = (lottery: Lottery, today: string, id: string) =>
    cutoffShortcuts(lottery, today).find((shortcut) => shortcut.id === id)!;

  it('a data mínima é a do concurso de número 104 do histórico', () => {
    const histories = {
      [Lottery.MEGA_SENA]: megaHistory,
      [Lottery.MAIS_MILIONARIA]: milionariaHistory,
      [Lottery.QUINA]: quinaHistory,
    };
    for (const lottery of ALL_LOTTERIES) {
      const contest = histories[lottery].find((row) => row[0] === MIN_TRAINING_CONTESTS)!;
      expect(contest[1]).toBe(MIN_TRAINING_CUTOFF_DATES[lottery]);
    }
  });

  it('mostra cinco atalhos, e o máximo é a data mínima de treino', () => {
    for (const lottery of ALL_LOTTERIES) {
      const shortcuts = cutoffShortcuts(lottery, TODAY);
      expect(shortcuts.map((shortcut) => shortcut.id)).toEqual(['6', '12', '24', '60', 'max']);
      expect(shortcuts.at(-1)).toEqual({ id: 'max', date: MIN_TRAINING_CUTOFF_DATES[lottery], availableFrom: null });
    }
  });

  it('5 anos vale na Mega-Sena e na Quina', () => {
    for (const lottery of [Lottery.MEGA_SENA, Lottery.QUINA]) {
      expect(byId(lottery, TODAY, '60')).toEqual({ id: '60', date: '2021-10-28', availableFrom: null });
    }
  });

  it('na +Milionária, 5 anos fica desligado até 16/12/2028', () => {
    expect(byId(Lottery.MAIS_MILIONARIA, '2028-12-15', '60').availableFrom).toBe('2028-12-16');
    expect(byId(Lottery.MAIS_MILIONARIA, '2028-12-16', '60')).toEqual({
      id: '60',
      date: '2023-12-16',
      availableFrom: null,
    });
    for (const id of ['6', '12', '24']) {
      expect(byId(Lottery.MAIS_MILIONARIA, TODAY, id).availableFrom).toBeNull();
    }
  });

  it('em 29 de fevereiro cai no último dia do mês mais curto', () => {
    expect(byId(Lottery.MEGA_SENA, '2028-02-29', '12').date).toBe('2027-02-28');
    expect(byId(Lottery.QUINA, '2028-02-29', '60').date).toBe('2023-02-28');
    expect(byId(Lottery.MAIS_MILIONARIA, '2028-02-29', '60').availableFrom).toBe('2028-12-16');
  });
});
