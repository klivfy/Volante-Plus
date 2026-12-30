'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdvancedKind, AdvancedRequest, AdvancedResponse, AdvancedResults } from '../workers/advanced.worker';
import type { NullTestProgress } from '../workers/nullTestQueue';

type State<T> =
  | { key: string; status: 'running'; progress: NullTestProgress | null }
  | { key: string; status: 'done'; value: T }
  | { key: string; status: 'failed'; message: string };

/**
 * Roda um cálculo da Análise Avançada fora da thread da tela.
 *
 * `key` descreve as entradas em tela (modalidade, jogos, valores). Quando ela
 * muda, o cálculo em andamento é cancelado e o resultado anterior some. Cada
 * execução usa um worker próprio, criado só no clique e encerrado ao responder,
 * então uma resposta atrasada não tem como chegar à tela.
 *
 * `progress` só existe no teste contra o acaso e enquanto ele calcula.
 */
export function useAdvancedWorker<K extends AdvancedKind>(kind: K, key: string) {
  const [state, setState] = useState<State<AdvancedResults[K]> | null>(null);
  /** Encerra a execução atual, inclusive a que ainda está preparando os dados. */
  const cancelRef = useRef<() => void>(() => undefined);

  useEffect(
    () => () => {
      cancelRef.current();
      // Sem limpar, voltar à modalidade cancelada mostraria "calculando" para sempre.
      setState(null);
    },
    [key],
  );

  const run = useCallback(
    (prepare: () => Promise<Omit<Extract<AdvancedRequest, { kind: K }>, 'kind'>>): void => {
      cancelRef.current();
      let cancelled = false;
      let worker: Worker | null = null;
      const stop = (): void => {
        cancelled = true;
        worker?.terminate();
      };
      cancelRef.current = stop;
      const finish = (next: State<AdvancedResults[K]>): void => {
        if (cancelled) return;
        stop();
        setState(next);
      };
      const fail = (error: unknown): void =>
        finish({ key, status: 'failed', message: error instanceof Error ? error.message : String(error) });

      setState({ key, status: 'running', progress: null });
      prepare()
        .then((input) => {
          if (cancelled) return;
          worker = new Worker(new URL('../workers/advanced.worker.ts', import.meta.url));
          worker.onmessage = ({ data }: MessageEvent<AdvancedResponse>) => {
            if (cancelled) return;
            if (!data.ok) finish({ key, status: 'failed', message: data.message });
            else if ('value' in data) finish({ key, status: 'done', value: data.value as AdvancedResults[K] });
            else setState({ key, status: 'running', progress: data.progress });
          };
          worker.onerror = (event) => fail(event.message);
          worker.postMessage({ kind, ...input });
        })
        .catch(fail);
    },
    [kind, key],
  );

  const current = state?.key === key ? state : null;
  return {
    loading: current?.status === 'running',
    progress: current?.status === 'running' ? current.progress : null,
    result: current?.status === 'done' ? current.value : null,
    error: current?.status === 'failed' ? current.message : null,
    run,
  };
}
