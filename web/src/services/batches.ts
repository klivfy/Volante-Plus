import type { BatchCoverage } from '../engine/suggestionModel';
import { Draw, GameBatch, Lottery } from '../types/domain';
import type { RegisteredBet } from '../engine/spending';
import { db, seedIfEmpty, StoredBatch } from './db';

/**
 * Lotes da pessoa, só neste aparelho. Um lote por modalidade fica como "atual"
 * (o que está na tela inicial, para não sumir ao navegar); os guardados ficam em
 * `savedBatches` até a pessoa excluir.
 */

export function createStoredBatch(
  batch: GameBatch,
  details: { coverage?: BatchCoverage; requestedGames: number; contest: number | null },
): StoredBatch {
  // O retrato de desempenho das dezenas não é usado depois da geração.
  const games = { ...batch };
  delete games.performancesSnapshot;
  const createdAt = new Date().toISOString();
  return {
    id: `${createdAt}-${Math.random().toString(36).slice(2, 8)}`,
    lottery: batch.lottery,
    batch: games,
    ...details,
    createdAt,
  };
}

export async function getCurrentBatch(lottery: Lottery): Promise<StoredBatch | undefined> {
  return db.currentBatches.get(lottery);
}

export async function setCurrentBatch(stored: StoredBatch): Promise<void> {
  await db.currentBatches.put(stored);
}

/**
 * Guarda o lote. Repetir com o mesmo lote não cria cópia nem altera o que já
 * está guardado: a versão da tela inicial não conhece a aposta registrada.
 */
export async function saveBatch(stored: StoredBatch): Promise<void> {
  await db.transaction('rw', db.savedBatches, async () => {
    if (await isBatchSaved(stored.id)) return;
    await db.savedBatches.put({ ...stored, savedAt: stored.savedAt ?? new Date().toISOString() });
  });
}

/** Troca só os campos informados do lote guardado. `undefined` remove o campo. */
export async function updateSavedBatch(id: string, changes: Pick<StoredBatch, 'bet'>): Promise<void> {
  const updated = await db.savedBatches.update(id, changes);
  // `update` devolve 0 também quando nada muda; só a ausência do lote é erro.
  if (updated === 0 && !(await isBatchSaved(id))) throw new Error('Lote guardado não encontrado');
}

/** Concurso com que o lote é conferido: o apostado ou, sem registro, o que estava em aberto. */
export function contestToCheck(stored: StoredBatch): number | null {
  return stored.bet?.contest ?? stored.contest;
}

/** Resultados já salvos no aparelho dos concursos pedidos. */
export async function getResults(lottery: Lottery, contests: readonly number[]): Promise<Map<number, Draw>> {
  await seedIfEmpty(lottery);
  const keys = [...new Set(contests)].map((contest): [Lottery, number] => [lottery, contest]);
  const draws = await db.draws.bulkGet(keys);
  return new Map(draws.flatMap((draw) => (draw ? [[draw.contestNumber, draw] as const] : [])));
}

/** Apostas registradas em todas as modalidades. */
export async function getRegisteredBets(): Promise<RegisteredBet[]> {
  return (await db.savedBatches.toArray()).flatMap(({ bet }) => (bet ? [bet] : []));
}

/** Marca que a pessoa viu a conferência destes lotes; os avisos deixam de contá-los. */
export async function markResultsSeen(batches: readonly StoredBatch[]): Promise<void> {
  await db.transaction('rw', db.savedBatches, async () => {
    for (const stored of batches) {
      const contest = contestToCheck(stored);
      if (contest !== null) await db.savedBatches.update(stored.id, { resultSeen: contest });
    }
  });
}

export async function isBatchSaved(id: string): Promise<boolean> {
  return (await db.savedBatches.where('id').equals(id).count()) > 0;
}

/** Lotes guardados da modalidade, do mais recente ao mais antigo. */
export async function getSavedBatches(lottery: Lottery): Promise<StoredBatch[]> {
  const rows = await db.savedBatches.where('lottery').equals(lottery).toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function countSavedBatches(): Promise<number> {
  return db.savedBatches.count();
}

export async function deleteSavedBatch(id: string): Promise<void> {
  await db.savedBatches.delete(id);
}

/**
 * Pede ao navegador para não descartar os dados sob falta de espaço. Melhor
 * esforço: sem suporte ou sem permissão, os lotes ficam guardados do mesmo jeito.
 */
export async function requestDurableStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Nada a fazer: o aviso na tela já diz que limpar o navegador apaga os lotes.
  }
}
