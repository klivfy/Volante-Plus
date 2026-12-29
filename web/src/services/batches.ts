import type { BatchCoverage } from '../engine/suggestionModel';
import { GameBatch, Lottery } from '../types/domain';
import { db, StoredBatch } from './db';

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

/** Guarda o lote. Repetir com o mesmo lote não cria cópia. */
export async function saveBatch(stored: StoredBatch): Promise<void> {
  await db.savedBatches.put({ ...stored, savedAt: stored.savedAt ?? new Date().toISOString() });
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
