'use client';

import { useCallback, useEffect, useState } from 'react';
import { buildScoreboard, Scoreboard } from '../engine/evidence/scoreboard';
import { getDraws } from '../services/db';
import { reportDbError } from '../services/errorReporter';
import { HISTORY_UPDATED_EVENT } from '../services/syncService';
import { Lottery } from '../types/domain';

type Loaded = { lottery: Lottery; board: Scoreboard | null };

/** Placar da loteria, refeito quando a sincronização grava concursos novos. */
export function useScoreboard(lottery: Lottery): {
  board: Scoreboard | null;
  failed: boolean;
  retry: () => void;
} {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = (): void => {
      void getDraws(lottery)
        .then((draws) => {
          if (!cancelled) setLoaded({ lottery, board: buildScoreboard(lottery, draws) });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          // Uma releitura que falha não apaga o placar que já está na tela.
          setLoaded((current) =>
            current?.lottery === lottery && current.board ? current : { lottery, board: null });
          reportDbError(err instanceof Error ? err : new Error('Failed to load scoreboard'), {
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
  }, [lottery, attempt]);

  const retry = useCallback(() => {
    setLoaded(null);
    setAttempt((value) => value + 1);
  }, []);

  const current = loaded?.lottery === lottery ? loaded : null;
  return { board: current?.board ?? null, failed: current !== null && current.board === null, retry };
}
