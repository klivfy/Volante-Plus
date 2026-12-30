'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { UnifiedPlanInput } from '../engine/unifiedResult';
import {
  runUnifiedQueue,
  unifiedWorkerCount,
  UnifiedOutcome,
  UnifiedProgress,
  UnifiedWorkerLike,
} from '../workers/unifiedResultQueue';

type State =
  | { key: string; status: 'running'; progress: UnifiedProgress | null }
  | { key: string; status: 'done'; outcome: UnifiedOutcome }
  | { key: string; status: 'failed'; message: string };

const createWorker = (): UnifiedWorkerLike =>
  new Worker(new URL('../workers/unifiedResult.worker.ts', import.meta.url)) as unknown as UnifiedWorkerLike;

/**
 * Resultado único fora da thread da tela, repartido entre workers. Trocar `key`
 * (a modalidade), desmontar ou rodar de novo cancela a execução anterior, e uma
 * resposta atrasada não chega à tela.
 */
export function useUnifiedResult(key: string) {
  const [state, setState] = useState<State | null>(null);
  const cancelRef = useRef<() => void>(() => undefined);
  /** Quem chama lê o banco antes de `run`, e a tela pode fechar nesse intervalo. */
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(
    () => () => {
      cancelRef.current();
      // Sem limpar, voltar à modalidade cancelada mostraria "calculando" para sempre.
      setState(null);
    },
    [key],
  );

  const run = useCallback(
    (input: UnifiedPlanInput): void => {
      if (!mountedRef.current) return;
      cancelRef.current();
      let cancelled = false;
      setState({ key, status: 'running', progress: null });
      const queue = runUnifiedQueue({
        input,
        createWorker,
        workers: unifiedWorkerCount(navigator.hardwareConcurrency),
        onProgress: (progress) => {
          if (!cancelled) setState({ key, status: 'running', progress });
        },
      });
      cancelRef.current = () => {
        cancelled = true;
        queue.cancel();
      };
      queue.promise.then(
        (outcome) => {
          if (!cancelled) setState({ key, status: 'done', outcome });
        },
        (error: Error) => {
          if (!cancelled) setState({ key, status: 'failed', message: error.message });
        },
      );
    },
    [key],
  );

  const current = state?.key === key ? state : null;
  return {
    loading: current?.status === 'running',
    progress: current?.status === 'running' ? current.progress : null,
    outcome: current?.status === 'done' ? current.outcome : null,
    error: current?.status === 'failed' ? current.message : null,
    run,
  };
}
