import { HISTORY_SEED_META } from '../data/history';
import { Lottery } from '../types/domain';

/** Dias sem concurso novo a partir dos quais o histórico salvo é tratado como parado. */
export const STALE_HISTORY_DAYS = 10;

/** Uma consulta à fonte vale por este prazo; depois disso, "em dia" precisa ser conferido de novo. */
export const SOURCE_CHECK_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * O que a última consulta à fonte permite afirmar:
 * - `up-to-date`: a fonte respondeu há pouco e não há concurso mais novo;
 * - `behind`: respondeu há pouco e há concurso que não está salvo;
 * - `offline`: a última consulta falhou;
 * - `checking`: nunca consultou, ou a consulta está velha demais para valer.
 */
export type SourceConfirmation = 'up-to-date' | 'behind' | 'offline' | 'checking';

export function sourceConfirmation(
  lastContest: number | null,
  check: { latestKnown: number | null; checkedAt: number; reachable: boolean } | null,
  now: number,
): SourceConfirmation {
  if (!check) return 'checking';
  if (!check.reachable) return 'offline';
  if (now - check.checkedAt > SOURCE_CHECK_TTL_MS) return 'checking';
  return lastContest !== null && check.latestKnown !== null && lastContest >= check.latestKnown
    ? 'up-to-date'
    : 'behind';
}

export type FreshnessKind = 'seed-only' | 'stale' | 'manual-cache';

export interface FreshnessInput {
  lottery: Lottery;
  lastContest: number | null;
  lastDate: string | null;
  confirmation: SourceConfirmation;
  manualCache: boolean;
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
    input.confirmation === 'offline'
  ) {
    notices.push({ kind: 'seed-only', messageKey: 'history.seedOnly' });
  } else if (
    // Em dia: o intervalo é do calendário da loteria (a semana da Virada passa
    // de 10 dias), não atraso do app. Conferindo: ainda não há falha a acusar.
    (input.confirmation === 'offline' || input.confirmation === 'behind') &&
    input.lastDate &&
    daysBetween(input.lastDate, input.today) > STALE_HISTORY_DAYS
  ) {
    notices.push({ kind: 'stale', messageKey: 'history.stale' });
  }

  if (input.manualCache) {
    notices.push({ kind: 'manual-cache', messageKey: 'history.manualCache' });
  }

  return notices;
}
