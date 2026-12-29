import { db } from './db';

/** Limite mensal que a pessoa escolheu, em reais. Só avisa: não bloqueia nada. */
const LIMIT_KEY = 'monthlySpendingLimit';

export async function getSpendingLimit(): Promise<number | null> {
  const value = Number((await db.config.get(LIMIT_KEY))?.value);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export async function setSpendingLimit(limit: number | null): Promise<void> {
  if (limit === null) await db.config.delete(LIMIT_KEY);
  else await db.config.put({ key: LIMIT_KEY, value: String(limit) });
}
