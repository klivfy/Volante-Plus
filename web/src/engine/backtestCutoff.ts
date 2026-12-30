/**
 * Limites do campo "data de corte" do backtesting, por modalidade.
 *
 * O piso é o PRIMEIRO SORTEIO OFICIAL da modalidade (concurso 1): corte
 * anterior a ele não treina nada — não houve sorteio — e só abre espaço para
 * data digitada errônea. O teto é o dia atual (UTC, padrão do projeto): data
 * futura só produziria janela de validação vazia; o próximo concurso é sempre
 * hoje ou depois, então "hoje" também nunca ultrapassa o próximo sorteio.
 *
 * Fontes dos pisos (concurso 1 de cada modalidade):
 * - Mega-Sena: 11/03/1996 · +Milionária: 28/05/2022 · Quina: 13/03/1994.
 * - Conferência cruzada com o seed versionado (`data/history`, que alimenta o
 *   app): concurso 1 bate nas três modalidades. O espelho de terceiros
 *   (`data/mirrorSnapshot`) tem a coluna de datas da +Milionária deslocada
 *   (ver README do espelho) — por isso o piso vem dos registros oficiais,
 *   confirmados contra o seed, nunca do espelho.
 */

import { Lottery } from '../types/domain';
import { MIN_CUTOFF_DATES } from './backtestEngine';

export interface CutoffBounds {
  /** Primeiro sorteio oficial da modalidade (inclusive). */
  min: string;
  /** Dia atual em UTC (inclusive) — nenhum corte futuro. */
  max: string;
}

/** Data UTC corrente no formato `yyyy-MM-dd` (padrão do projeto: tudo UTC). */
export function todayUtcIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Limites do seletor de data de corte para a modalidade. */
export function cutoffBounds(lottery: Lottery, todayUtc: string): CutoffBounds {
  return { min: MIN_CUTOFF_DATES[lottery], max: todayUtc };
}

export type CutoffValidation =
  | { ok: true; value: string }
  | { ok: false; reason: 'invalid-format' | 'before-first-draw' | 'future' };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Valida a data de corte contra os limites da modalidade: formato `yyyy-MM-dd`,
 * nunca anterior ao primeiro sorteio oficial, nunca futura. As comparações são
 * lexicográficas — seguras porque todas as datas envolvidas são `yyyy-MM-dd`.
 */
export function validateCutoffDate(
  input: string,
  lottery: Lottery,
  todayUtc: string,
): CutoffValidation {
  if (!ISO_DATE.test(input)) return { ok: false, reason: 'invalid-format' };
  if (input < MIN_CUTOFF_DATES[lottery]) return { ok: false, reason: 'before-first-draw' };
  if (input > todayUtc) return { ok: false, reason: 'future' };
  return { ok: true, value: input };
}

/**
 * Concursos que só treinam, antes do primeiro que pode validar. Registrado em
 * `docs/estudos/resultado-unico/protocolo.md`: com menos, os pesos são quase só sorte.
 */
export const MIN_TRAINING_CONTESTS = 104;

/** Atalhos do campo "data de corte": quantos meses antes de hoje. */
export const CUTOFF_SHORTCUT_MONTHS = [6, 12, 24] as const;

/**
 * Data `months` meses antes de `todayUtc`, nunca antes do primeiro sorteio. Em
 * mês mais curto fica no último dia dele (31/03 menos 1 mês é 28 ou 29/02).
 */
export function cutoffMonthsAgo(lottery: Lottery, todayUtc: string, months: number): string {
  const [year, month, day] = todayUtc.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  const date = new Date(Date.UTC(year, month - 1 - months, Math.min(day, lastDay))).toISOString().slice(0, 10);
  const { min } = cutoffBounds(lottery, todayUtc);
  return date < min ? min : date;
}

/**
 * Data do concurso de número `MIN_TRAINING_CONTESTS` de cada modalidade: o corte
 * mais antigo que ainda deixa o treino mínimo. Conferida contra `data/history`.
 */
export const MIN_TRAINING_CUTOFF_DATES: Record<Lottery, string> = {
  [Lottery.MEGA_SENA]: '1998-03-01',
  [Lottery.MAIS_MILIONARIA]: '2023-12-16',
  [Lottery.QUINA]: '1995-04-27',
};

export interface CutoffShortcut {
  /** Meses antes de hoje, ou `max` para o maior período de validação. */
  id: '6' | '12' | '24' | '60' | 'max';
  date: string;
  /** Preenchido só quando o atalho está desligado: o primeiro dia em que ele vale. */
  availableFrom: string | null;
}

/** Primeiro dia em que "`months` meses atrás" já não cai antes do treino mínimo. */
function firstDayAvailable(lottery: Lottery, months: number): string {
  const min = MIN_TRAINING_CUTOFF_DATES[lottery];
  // Mesma conta de `cutoffMonthsAgo`, para a frente: meses negativos.
  let day = cutoffMonthsAgo(lottery, min, -months);
  // Em fim de mês a volta pode parar um dia antes do mínimo: avança até alcançar.
  while (cutoffMonthsAgo(lottery, day, months) < min) {
    day = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  }
  return day;
}

/** Atalhos de data de corte do programa de Windows. */
export function cutoffShortcuts(lottery: Lottery, todayUtc: string): CutoffShortcut[] {
  const min = MIN_TRAINING_CUTOFF_DATES[lottery];
  const periods: CutoffShortcut[] = ([6, 12, 24, 60] as const).map((months) => {
    const date = cutoffMonthsAgo(lottery, todayUtc, months);
    return {
      id: `${months}`,
      date,
      availableFrom: date < min ? firstDayAvailable(lottery, months) : null,
    };
  });
  return [...periods, { id: 'max', date: min, availableFrom: null }];
}
