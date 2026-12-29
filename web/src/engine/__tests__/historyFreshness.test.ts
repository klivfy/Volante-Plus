import { describe, expect, it } from 'vitest';
import { HISTORY_SEED_META } from '../../data/history';
import { historyFreshnessNotices, SOURCE_CHECK_TTL_MS, sourceConfirmation } from '../historyFreshness';
import { Lottery } from '../../types/domain';

describe('historyFreshnessNotices', () => {
  const seed = HISTORY_SEED_META[Lottery.MEGA_SENA];

  it('avisa quando o histórico ainda é o seed e a fonte não respondeu', () => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest,
      lastDate: seed.lastDate,
      confirmation: 'offline',
      manualCache: false,
      today: '2026-12-19',
    });
    expect(notices.map((n) => n.kind)).toContain('seed-only');
  });

  it('não acusa falha de sincronização antes da primeira consulta', () => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest,
      lastDate: seed.lastDate,
      confirmation: 'checking',
      manualCache: false,
      today: seed.lastDate,
    });
    expect(notices).toEqual([]);
  });

  it('avisa atraso quando o último concurso salvo passou do limiar', () => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest + 5,
      lastDate: '2026-11-01',
      confirmation: 'behind',
      manualCache: false,
      today: '2026-12-19',
    });
    expect(notices.map((n) => n.kind)).toEqual(['stale']);
  });

  it('declara cache manual mesmo com histórico em dia', () => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest + 20,
      lastDate: '2026-12-18',
      confirmation: 'up-to-date',
      manualCache: true,
      today: '2026-12-19',
    });
    expect(notices.map((n) => n.kind)).toEqual(['manual-cache']);
  });

  it('não avisa seed quando a sincronização alcançou a fonte e o histórico avançou', () => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest + 8,
      lastDate: '2026-12-17',
      confirmation: 'up-to-date',
      manualCache: false,
      today: '2026-12-19',
    });
    expect(notices).toEqual([]);
  });

  it.each([
    ['up-to-date', []],
    ['checking', []],
    ['behind', ['stale']],
    ['offline', ['stale']],
  ] as const)('na semana da Virada, com 13 dias sem sorteio e fonte %s', (confirmation, expected) => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest + 1,
      lastDate: '2026-12-16',
      confirmation,
      manualCache: false,
      today: '2026-12-29',
    });
    expect(notices.map((n) => n.kind)).toEqual(expected);
  });
});

describe('sourceConfirmation', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  const check = { latestKnown: 3099, checkedAt: now, reachable: true };

  it('só confirma "em dia" com resposta recente da fonte', () => {
    expect(sourceConfirmation(3099, check, now)).toBe('up-to-date');
    expect(sourceConfirmation(3098, check, now)).toBe('behind');
    expect(sourceConfirmation(3099, { ...check, checkedAt: now - SOURCE_CHECK_TTL_MS - 1 }, now)).toBe('checking');
    expect(sourceConfirmation(3099, null, now)).toBe('checking');
    expect(sourceConfirmation(3099, { ...check, reachable: false }, now)).toBe('offline');
  });

  it('não confirma quando a fonte não informou o último concurso', () => {
    expect(sourceConfirmation(3099, { ...check, latestKnown: null }, now)).toBe('behind');
  });
});
