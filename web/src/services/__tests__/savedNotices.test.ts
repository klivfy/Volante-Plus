import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Lottery, NextDrawInfo } from '../../types/domain';
import {
  contestToCheck,
  createStoredBatch,
  getRegisteredBets,
  getSavedBatches,
  markResultsSeen,
  saveBatch,
  updateSavedBatch,
} from '../batches';
import { db, markHistorySeeded, StoredBatch } from '../db';
import { getSavedNotices, setAlertsEnabled, showSavedAlerts } from '../savedNotices';
import { getSpendingLimit, setSpendingLimit } from '../spendingLimit';

const NOW = new Date('2026-12-31T15:00:00Z');
const bet = { contest: 3100, date: '2026-12-29', paid: 12 };

const stored = (contest: number | null = 3100, lottery = Lottery.MEGA_SENA): StoredBatch =>
  createStoredBatch(
    { lottery, games: [{ numbers: [1, 2, 3, 4, 5, 6] }], strategyLabel: 'x' },
    { requestedGames: 1, contest },
  );
const virada: NextDrawInfo = {
  lottery: Lottery.MEGA_SENA, contestNumber: 3100, drawDate: '2027-01-01', estimatedPrize: 1e9,
};
const next = async () => virada;
const saveResult = () =>
  db.draws.put({ lottery: Lottery.MEGA_SENA, contestNumber: 3100, date: '2027-01-01', numbers: [1, 2, 3, 40, 41, 42] });

beforeEach(async () => {
  await Promise.all([db.savedBatches.clear(), db.draws.clear(), db.config.clear()]);
  await markHistorySeeded();
});
afterEach(() => vi.unstubAllGlobals());

describe('aposta registrada', () => {
  it('grava, muda o concurso conferido e remove', async () => {
    const lot = stored(3099);
    await saveBatch(lot);
    await updateSavedBatch(lot.id, { bet });
    const [saved] = await getSavedBatches(Lottery.MEGA_SENA);
    expect(contestToCheck(saved)).toBe(3100);
    expect(await getRegisteredBets()).toEqual([bet]);

    await updateSavedBatch(lot.id, { bet: undefined });
    const [cleared] = await getSavedBatches(Lottery.MEGA_SENA);
    expect(cleared).not.toHaveProperty('bet');
    expect(contestToCheck(cleared)).toBe(3099);
  });

  it('guardar de novo pela tela inicial não apaga a aposta', async () => {
    const lot = stored();
    await saveBatch(lot);
    await updateSavedBatch(lot.id, { bet });
    await saveBatch(lot);
    expect(await getRegisteredBets()).toEqual([bet]);
  });

  it('falha quando o lote não existe mais, e não quando nada muda', async () => {
    const lot = stored();
    await expect(updateSavedBatch(lot.id, { bet })).rejects.toThrow();
    await saveBatch(lot);
    await updateSavedBatch(lot.id, { bet });
    await expect(updateSavedBatch(lot.id, { bet })).resolves.toBeUndefined();
  });
});

describe('limite mensal', () => {
  it('grava e remove', async () => {
    expect(await getSpendingLimit()).toBeNull();
    await setSpendingLimit(50.5);
    expect(await getSpendingLimit()).toBe(50.5);
    await setSpendingLimit(null);
    expect(await getSpendingLimit()).toBeNull();
  });
});

describe('avisos', () => {
  it('prazo: conta só lotes do concurso, sem aposta, no último dia', async () => {
    const apostado = stored();
    await saveBatch(stored());
    await saveBatch(stored(3099));
    await saveBatch(apostado);
    await updateSavedBatch(apostado.id, { bet });

    expect((await getSavedNotices(NOW, next)).deadlines).toEqual([
      { lottery: Lottery.MEGA_SENA, contest: 3100, count: 1, when: 'today', date: '2026-12-31' },
    ]);
    expect((await getSavedNotices(new Date('2026-12-29T15:00:00Z'), next)).deadlines).toEqual([]);
    expect((await getSavedNotices(NOW, async () => null)).deadlines).toEqual([]);
  });

  it('não consulta a rede sem lote guardado em aberto', async () => {
    const fetchNext = vi.fn(next);
    await getSavedNotices(NOW, fetchNext);
    await saveBatch(stored());
    await saveResult();
    await getSavedNotices(NOW, fetchNext);
    expect(fetchNext).not.toHaveBeenCalled();
  });

  it('resultado: avisa até a pessoa ver, e de novo se o concurso apostado mudar', async () => {
    const lot = stored();
    await saveBatch(lot);
    await saveResult();
    expect((await getSavedNotices(NOW, next)).results).toEqual([
      { lottery: Lottery.MEGA_SENA, count: 1, contests: [3100] },
    ]);
    await markResultsSeen([lot]);
    expect((await getSavedNotices(NOW, next)).results).toEqual([]);

    await db.draws.put({ lottery: Lottery.MEGA_SENA, contestNumber: 3101, date: '2027-01-05', numbers: [1, 2, 3, 4, 5, 6] });
    await updateSavedBatch(lot.id, { bet: { ...bet, contest: 3101 } });
    expect((await getSavedNotices(NOW, next)).results).toHaveLength(1);
  });

  it('notificação: só com permissão e ligada, e uma vez por concurso', async () => {
    const texts = { result: () => ({ title: 'r', body: 'r' }), deadline: () => ({ title: 'd', body: 'd' }) };
    const show = vi.fn(async () => undefined);
    const load = () => getSavedNotices(NOW, next);
    await saveBatch(stored());

    expect(await showSavedAlerts(texts, load, show)).toBe(0);
    vi.stubGlobal('Notification', { permission: 'granted' });
    expect(await showSavedAlerts(texts, load, show)).toBe(0);
    await setAlertsEnabled(true);
    expect(await showSavedAlerts(texts, load, show)).toBe(1);
    expect(await showSavedAlerts(texts, load, show)).toBe(0);
    await saveResult();
    expect(await showSavedAlerts(texts, load, show)).toBe(1);
    expect(show.mock.calls).toEqual([['d', 'd'], ['r', 'r']]);
  });
});
