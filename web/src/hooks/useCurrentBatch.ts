'use client';

import { useCallback, useEffect, useState } from 'react';
import { getCurrentBatch, setCurrentBatch } from '../services/batches';
import { StoredBatch } from '../services/db';
import { reportDbError } from '../services/errorReporter';
import { Lottery } from '../types/domain';

interface CurrentBatchState {
  lottery: Lottery;
  current: StoredBatch | null;
  /** Lote que o atual substituiu nesta visita. */
  previous: StoredBatch | null;
}

function report(error: unknown, operation: string, lottery: Lottery): void {
  reportDbError(error instanceof Error ? error : new Error(String(error)), {
    table: 'currentBatches',
    operation,
    tags: { lottery: lottery.toString() },
  });
}

/**
 * Último lote gerado em cada modalidade. Fica gravado: trocar de tela, de
 * modalidade ou fechar o app não apaga os jogos. Gerar de novo substitui o lote,
 * e `undo` traz o anterior de volta.
 */
export function useCurrentBatch(lottery: Lottery) {
  const [state, setState] = useState<CurrentBatchState>({ lottery, current: null, previous: null });
  // Ajuste durante a renderização, como em `useNextDraw`: o lote de uma
  // modalidade nunca aparece, nem por um quadro, na tela de outra.
  if (state.lottery !== lottery) setState({ lottery, current: null, previous: null });

  useEffect(() => {
    let cancelled = false;
    getCurrentBatch(lottery)
      .then((stored) => {
        if (cancelled || !stored) return;
        // Um lote gerado antes de a leitura terminar vale mais que o gravado.
        setState((now) => (now.lottery === lottery && !now.current ? { ...now, current: stored } : now));
      })
      .catch((error) => report(error, 'load', lottery));
    return () => {
      cancelled = true;
    };
  }, [lottery]);

  const show = useCallback((next: StoredBatch) => {
    setState((now) => ({
      lottery: next.lottery,
      current: next,
      previous: now.lottery === next.lottery ? now.current : null,
    }));
    // Sem gravar, os jogos seguem em tela; só não voltam depois de navegar.
    setCurrentBatch(next).catch((error) => report(error, 'save', next.lottery));
  }, []);

  const { current, previous } = state.lottery === lottery ? state : { current: null, previous: null };
  const undo = useCallback(() => {
    if (previous) show(previous);
  }, [previous, show]);

  return { current, previous, show, undo };
}
