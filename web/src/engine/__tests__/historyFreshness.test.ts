import { describe, expect, it } from 'vitest';
import { HISTORY_SEED_META } from '../../data/history';
import { historyFreshnessNotices } from '../historyFreshness';
import { Lottery } from '../../types/domain';

describe('historyFreshnessNotices', () => {
  const seed = HISTORY_SEED_META[Lottery.MEGA_SENA];

  it('avisa quando o histórico ainda é o seed e a fonte não respondeu', () => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest,
      lastDate: seed.lastDate,
      reachable: false,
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
      reachable: null,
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
      reachable: true,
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
      reachable: true,
      manualCache: true,
      manualLastContest: seed.lastContest + 10,
      today: '2026-12-19',
    });
    expect(notices.map((n) => n.kind)).toEqual(['manual-cache']);
  });

  it('não avisa seed quando a sincronização alcançou a fonte e o histórico avançou', () => {
    const notices = historyFreshnessNotices({
      lottery: Lottery.MEGA_SENA,
      lastContest: seed.lastContest + 8,
      lastDate: '2026-12-17',
      reachable: true,
      manualCache: false,
      today: '2026-12-19',
    });
    expect(notices).toEqual([]);
  });
});
