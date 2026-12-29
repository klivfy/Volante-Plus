import { betDeadline, deadlineProximity } from '../engine/betDeadline';
import { Lottery, NextDrawInfo } from '../types/domain';
import { contestToCheck, getResults } from './batches';
import { fetchNextDraw } from './caixaApi';
import { db, StoredBatch } from './db';
import { getPermission, showLocalNotification } from './pushService';

/**
 * Avisos sobre os lotes guardados: resultado que saiu e prazo de aposta que
 * está acabando. Tudo é calculado no aparelho, sem servidor.
 */

export interface ResultNotice {
  lottery: Lottery;
  /** Lotes com resultado que a pessoa ainda não viu. */
  count: number;
  contests: number[];
}

export interface DeadlineNotice {
  lottery: Lottery;
  contest: number;
  /** Lotes guardados para o concurso, sem aposta registrada. */
  count: number;
  when: 'today' | 'tomorrow';
  /** Último dia para apostar, `aaaa-mm-dd`. */
  date: string;
}

export interface SavedNotices {
  results: ResultNotice[];
  deadlines: DeadlineNotice[];
}

export async function getSavedNotices(
  now: Date = new Date(),
  fetchNext: (lottery: Lottery) => Promise<NextDrawInfo | null> = fetchNextDraw,
): Promise<SavedNotices> {
  const saved = await db.savedBatches.toArray();
  const notices: SavedNotices = { results: [], deadlines: [] };

  for (const lottery of Object.values(Lottery)) {
    const batches = saved.filter((stored) => stored.lottery === lottery && contestToCheck(stored) !== null);
    if (batches.length === 0) continue;
    const contestOf = (stored: StoredBatch): number => contestToCheck(stored)!;
    const results = await getResults(lottery, batches.map(contestOf));

    const unseen = batches.filter((stored) => results.has(contestOf(stored)) && stored.resultSeen !== contestOf(stored));
    if (unseen.length > 0) {
      notices.results.push({
        lottery,
        count: unseen.length,
        contests: [...new Set(unseen.map(contestOf))].sort((a, b) => a - b),
      });
    }

    const open = batches.filter((stored) => !stored.bet && !results.has(contestOf(stored)));
    const next = open.length > 0 ? await fetchNext(lottery) : null;
    const when = next && deadlineProximity(next, now);
    const count = next ? open.filter((stored) => contestOf(stored) === next.contestNumber).length : 0;
    if (next && when && count > 0) {
      notices.deadlines.push({ lottery, contest: next.contestNumber, count, when, date: betDeadline(next) });
    }
  }
  return notices;
}

const ENABLED_KEY = 'savedAlertsEnabled';
const SENT_KEY = 'savedAlertsSent';
const MAX_SENT = 50;

export async function areAlertsEnabled(): Promise<boolean> {
  return getPermission() === 'granted' && (await db.config.get(ENABLED_KEY))?.value === '1';
}

export async function setAlertsEnabled(enabled: boolean): Promise<void> {
  if (enabled) await db.config.put({ key: ENABLED_KEY, value: '1' });
  else await db.config.delete(ENABLED_KEY);
}

export interface AlertTexts {
  result(notice: ResultNotice): { title: string; body: string };
  deadline(notice: DeadlineNotice): { title: string; body: string };
}

async function readSent(): Promise<string[]> {
  try {
    const sent: unknown = JSON.parse((await db.config.get(SENT_KEY))?.value ?? '[]');
    return Array.isArray(sent) ? sent.filter((key) => typeof key === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Notificação do sistema para o que há de novo, uma vez por concurso (e por dia,
 * no prazo). Só funciona com o app aberto, mesmo em segundo plano. Devolve
 * quantas mostrou.
 */
export async function showSavedAlerts(
  texts: AlertTexts,
  load: () => Promise<SavedNotices> = () => getSavedNotices(),
  show: typeof showLocalNotification = showLocalNotification,
): Promise<number> {
  if (!(await areAlertsEnabled())) return 0;
  const { results, deadlines } = await load();
  const due = [
    ...results.map((notice) => ({
      key: `result:${notice.lottery}:${notice.contests.join(',')}`,
      ...texts.result(notice),
    })),
    ...deadlines.map((notice) => ({
      key: `deadline:${notice.lottery}:${notice.contest}:${notice.when}`,
      ...texts.deadline(notice),
    })),
  ];
  const sent = await readSent();
  const fresh = due.filter(({ key }) => !sent.includes(key));
  for (const { key, title, body } of fresh) {
    await show(title, body);
    sent.push(key);
    await db.config.put({ key: SENT_KEY, value: JSON.stringify(sent.slice(-MAX_SENT)) });
  }
  return fresh.length;
}
