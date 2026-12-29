/** Aposta que a pessoa registrou. Valores em reais. */
export interface RegisteredBet {
  /** Dia da aposta, `aaaa-mm-dd`. */
  date: string;
  paid: number;
  /** Ausente enquanto a pessoa não informa. */
  received?: number;
}

export interface SpendingTotal {
  bets: number;
  paid: number;
  received: number;
  /** Recebido menos apostado. */
  balance: number;
}

const cents = (value: number): number => Math.round(value * 100);

/** Soma em centavos, para não acumular erro de ponto flutuante. */
export function totalSpending(bets: readonly RegisteredBet[]): SpendingTotal {
  const paid = bets.reduce((sum, bet) => sum + cents(bet.paid), 0);
  const received = bets.reduce((sum, bet) => sum + cents(bet.received ?? 0), 0);
  return { bets: bets.length, paid: paid / 100, received: received / 100, balance: (received - paid) / 100 };
}

/** Só as apostas do mês `aaaa-mm`. */
export function monthlySpending(bets: readonly RegisteredBet[], month: string): SpendingTotal {
  return totalSpending(bets.filter((bet) => bet.date.startsWith(`${month}-`)));
}
