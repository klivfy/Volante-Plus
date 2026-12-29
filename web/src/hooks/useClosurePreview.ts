'use client';

import { useEffect, useRef, useState } from 'react';
import { Lottery } from '../types/domain';
import type { ClosurePreviewRequest, ClosurePreviewResponse } from '../workers/closure.worker';

export type ClosurePreview =
  | { status: 'idle' }
  | { status: 'calculating' }
  | { status: 'ready'; games: number }
  | { status: 'failed' };

/** Quantos jogos o fechamento terá, recalculado a cada mudança de dezenas ou garantia. */
export function useClosurePreview(
  lottery: Lottery,
  pool: readonly number[],
  guarantee: number,
  enabled: boolean,
): ClosurePreview {
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const key = `${lottery}:${guarantee}:${pool.join(',')}`;
  const [result, setResult] = useState<{ key: string; games: number | null } | null>(null);

  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const requestId = ++requestIdRef.current;
    const settle = (games: number | null): void => {
      if (requestId === requestIdRef.current) setResult({ key, games });
    };
    try {
      workerRef.current ??= new Worker(new URL('../workers/closure.worker.ts', import.meta.url));
    } catch {
      // Sem worker não há prévia, mas o fechamento ainda pode ser gerado.
      queueMicrotask(() => settle(null));
      return;
    }
    const worker = workerRef.current;
    worker.onmessage = ({ data }: MessageEvent<ClosurePreviewResponse>) => {
      // Resposta de dezenas que já mudaram: a do pedido atual ainda vem.
      if (data.requestId === requestId) settle(data.games);
    };
    worker.onerror = () => settle(null);
    const request: ClosurePreviewRequest = { requestId, lottery, pool: [...pool], guarantee };
    worker.postMessage(request);
    // `key` resume lottery, pool e guarantee.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  if (!enabled) return { status: 'idle' };
  if (result?.key !== key) return { status: 'calculating' };
  return result.games === null ? { status: 'failed' } : { status: 'ready', games: result.games };
}
