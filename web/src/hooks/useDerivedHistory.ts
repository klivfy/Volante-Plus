'use client';

import { useCallback, useEffect, useState } from 'react';
import { getDraws } from '../services/db';
import { reportDbError } from '../services/errorReporter';
import { HISTORY_UPDATED_EVENT } from '../services/syncService';
import { Draw, Lottery } from '../types/domain';

/**
 * Valor calculado do histórico salvo da loteria, refeito quando a sincronização
 * grava concursos novos. `derive` precisa ser estável entre renderizações.
 */
export function useDerivedHistory<T>(
  lottery: Lottery,
  derive: (lottery: Lottery, draws: readonly Draw[]) => T,
): { value: T | null; failed: boolean; retry: () => void } {
  const [loaded, setLoaded] = useState<{ lottery: Lottery; result: { value: T } | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = (): void => {
      void getDraws(lottery)
        .then((draws) => {
          if (!cancelled) setLoaded({ lottery, result: { value: derive(lottery, draws) } });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          // Uma releitura que falha não apaga o que já está na tela.
          setLoaded((current) =>
            current?.lottery === lottery && current.result ? current : { lottery, result: null });
          reportDbError(err instanceof Error ? err : new Error('Failed to load derived history'), {
            table: 'draws',
            operation: 'load',
            tags: { lottery: lottery.toString() },
          });
        });
    };
    load();
    window.addEventListener(HISTORY_UPDATED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(HISTORY_UPDATED_EVENT, load);
    };
  }, [lottery, derive, attempt]);

  const retry = useCallback(() => {
    setLoaded(null);
    setAttempt((value) => value + 1);
  }, []);

  const current = loaded?.lottery === lottery ? loaded : null;
  return {
    value: current?.result?.value ?? null,
    failed: current !== null && current.result === null,
    retry,
  };
}
