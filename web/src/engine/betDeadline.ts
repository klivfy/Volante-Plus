import { NextDrawInfo } from '../types/domain';
import { isMegaDaVirada } from './contestEconomics';

const DAY_MS = 24 * 60 * 60 * 1000;

const brasiliaDate = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** Dia de hoje em Brasília, `aaaa-mm-dd`. */
export function todayInBrasilia(now: Date = new Date()): string {
  return brasiliaDate.format(now);
}

/**
 * Último dia para apostar, `aaaa-mm-dd`. É o dia do sorteio, menos na Mega da
 * Virada: o sorteio é na manhã de 1º de janeiro e as apostas encerram na véspera.
 * Não traz a hora, que a Caixa muda de tempos em tempos.
 */
export function betDeadline(draw: NextDrawInfo): string {
  const date = draw.drawDate.slice(0, 10);
  return isMegaDaVirada(draw)
    ? new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10)
    : date;
}

/** Aviso de prazo só na véspera e no dia; antes disso não há o que lembrar. */
export function deadlineProximity(draw: NextDrawInfo, now: Date = new Date()): 'today' | 'tomorrow' | null {
  const days = (Date.parse(betDeadline(draw)) - Date.parse(todayInBrasilia(now))) / DAY_MS;
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : null;
}
