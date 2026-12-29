import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { GameBatch, Lottery } from '../../types/domain';
import {
  countSavedBatches,
  createStoredBatch,
  deleteSavedBatch,
  getCurrentBatch,
  getSavedBatches,
  isBatchSaved,
  saveBatch,
  setCurrentBatch,
} from '../batches';
import { db } from '../db';

function batch(lottery = Lottery.MEGA_SENA, first = 1): GameBatch {
  return {
    lottery,
    games: [{ numbers: [first, 12, 23, 34, 45, 56] }],
    strategyLabel: 'Cobertura',
    performancesSnapshot: [{ number: 1, hitCount: 1, simulatedHitRate: 0, weight: 1, tier: 'top' }],
  };
}

const stored = (lottery?: Lottery, first?: number) =>
  createStoredBatch(batch(lottery, first), { requestedGames: 2, contest: 3100 });

beforeEach(async () => {
  await db.currentBatches.clear();
  await db.savedBatches.clear();
});

describe('lote atual', () => {
  it('guarda um por modalidade, e o novo substitui o anterior', async () => {
    const first = stored();
    const second = stored(Lottery.MEGA_SENA, 2);
    const quina = stored(Lottery.QUINA);
    await setCurrentBatch(first);
    await setCurrentBatch(quina);
    await setCurrentBatch(second);

    expect(await getCurrentBatch(Lottery.MEGA_SENA)).toEqual(second);
    expect(await getCurrentBatch(Lottery.QUINA)).toEqual(quina);
    expect(await getCurrentBatch(Lottery.MAIS_MILIONARIA)).toBeUndefined();
  });

  it('não grava o retrato de desempenho nem altera o lote recebido', () => {
    const source = batch();
    const lot = createStoredBatch(source, { requestedGames: 1, contest: null });
    expect(lot.batch).not.toHaveProperty('performancesSnapshot');
    expect(source.performancesSnapshot).toHaveLength(1);
  });
});

describe('lotes guardados', () => {
  it('guardar duas vezes não duplica nem muda a data', async () => {
    const lot = stored();
    await saveBatch(lot);
    const [saved] = await getSavedBatches(Lottery.MEGA_SENA);
    await saveBatch(saved);

    expect(await getSavedBatches(Lottery.MEGA_SENA)).toEqual([saved]);
    expect(await isBatchSaved(lot.id)).toBe(true);
  });

  it('substituir o lote atual não toca nos guardados', async () => {
    const lot = stored();
    await setCurrentBatch(lot);
    await saveBatch(lot);
    await setCurrentBatch(stored(Lottery.MEGA_SENA, 3));

    expect((await getSavedBatches(Lottery.MEGA_SENA)).map(({ id }) => id)).toEqual([lot.id]);
  });

  it('lista só a modalidade, do mais recente ao mais antigo, e exclui um só', async () => {
    const old = { ...stored(), createdAt: '2026-12-01T10:00:00.000Z' };
    const recent = { ...stored(), createdAt: '2026-12-29T10:00:00.000Z' };
    await saveBatch(old);
    await saveBatch(recent);
    await saveBatch(stored(Lottery.QUINA));

    expect((await getSavedBatches(Lottery.MEGA_SENA)).map(({ id }) => id)).toEqual([recent.id, old.id]);
    await deleteSavedBatch(recent.id);
    expect((await getSavedBatches(Lottery.MEGA_SENA)).map(({ id }) => id)).toEqual([old.id]);
    expect(await countSavedBatches()).toBe(2);
  });
});

describe('atualização do banco', () => {
  it('da versão 1 para a 2 mantém histórico, desempenho e configuração', async () => {
    db.close();
    await Dexie.delete('volante-plus');
    const v1 = new Dexie('volante-plus');
    v1.version(1).stores({
      draws: '[lottery+contestNumber], [lottery+date], lottery',
      performances: 'lottery',
      config: 'key',
    });
    const draw = { lottery: Lottery.MEGA_SENA, contestNumber: 1, date: '1996-03-11', numbers: [4, 5, 30, 33, 41, 52] };
    const performance = { lottery: Lottery.MEGA_SENA, performances: [], trevoPerformances: [], updatedAt: 'x', source: 'manual' };
    await v1.table('draws').put(draw);
    await v1.table('performances').put(performance);
    await v1.table('config').put({ key: 'lastSyncAt', value: '1' });
    v1.close();

    await db.open();
    expect(db.verno).toBe(2);
    expect(await db.draws.toArray()).toEqual([draw]);
    expect(await db.performances.toArray()).toEqual([performance]);
    expect(await db.config.toArray()).toEqual([{ key: 'lastSyncAt', value: '1' }]);
    await saveBatch(stored());
    expect(await countSavedBatches()).toBe(1);
  });
});
