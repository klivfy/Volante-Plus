import { HISTORY_SEED_META } from '../data/history';
import { Lottery } from '../types/domain';

/** Dias sem concurso novo a partir dos quais o histórico salvo é tratado como parado. */
export const STALE_HISTORY_DAYS = 10;

export type FreshnessKind = 'seed-only' | 'stale' | 'manual-cache';

export interface FreshnessInput {
  lottery: Lottery;
  lastContest: number | null;
  lastDate: string | null;
  reachable: boolean | null;
  manualCache: boolean;
  manualLastContest?: number;
  /** ISO date (yyyy-mm-dd) usada como "hoje"; injetável nos testes. */
  today: string;
}

export interface FreshnessNotice {
  kind: FreshnessKind;
  /** Chave i18n em `history.*` ou `volante.*`. */
  messageKey: string;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.floor((to - from) / 86_400_000);
}

/**
 * Avisos de frescor da sugestão (spec 004 US5).
 * Não inventa concurso: só declara o que o histórico local realmente cobre.
 */
export function historyFreshnessNotices(input: FreshnessInput): FreshnessNotice[] {
  const notices: FreshnessNotice[] = [];
  const seed = HISTORY_SEED_META[input.lottery];

  if (
    input.lastContest !== null &&
    input.lastContest <= seed.lastContest &&
    // `null` é "ainda não consultou": avisar aí seria acusar uma falha que não houve.
    input.reachable === false
  ) {
    notices.push({ kind: 'seed-only', messageKey: 'history.seedOnly' });
  } else if (input.lastDate && daysBetween(input.lastDate, input.today) > STALE_HISTORY_DAYS) {
    notices.push({ kind: 'stale', messageKey: 'history.stale' });
  }

  if (input.manualCache) {
    notices.push({ kind: 'manual-cache', messageKey: 'history.manualCache' });
  }

  return notices;
}
