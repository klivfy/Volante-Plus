import type {
  UnifiedPlan,
  UnifiedPlanInput,
  UnifiedPlanning,
  UnifiedRefusal,
  UnifiedResult,
} from '../engine/unifiedResult';
import type { UnifiedResponse, UnifiedSizes, UnifiedTask, UnifiedRequest } from './unifiedResult.worker';

/**
 * Reparte o resultado único entre workers. A repartição não muda o resultado:
 * cada histórico depende só do próprio índice e é guardado na posição dele.
 *
 * Um worker que falha é encerrado, e a parte dele volta para a fila. Sem nenhum
 * worker, a execução falha.
 */

/** O que a fila usa de um `Worker`. */
export interface UnifiedWorkerLike {
  postMessage(request: UnifiedRequest): void;
  terminate(): void;
  onmessage: ((event: { data: UnifiedResponse }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
}

export interface UnifiedProgress {
  /** Históricos sintéticos já medidos. */
  completed: number;
  total: number;
}

export type UnifiedOutcome =
  | { ok: true; result: UnifiedResult }
  | { ok: false; reason: UnifiedRefusal; training: number; validation: number };

/** Históricos por pedido: na Quina, perto de 0,1 s cada lote. */
export const UNIFIED_BATCH = 100;
export const MAX_UNIFIED_WORKERS = 8;

/** Um núcleo fica livre para a tela. */
export function unifiedWorkerCount(cores: number | undefined): number {
  return Math.max(1, Math.min(MAX_UNIFIED_WORKERS, (cores ?? 2) - 1));
}

export function runUnifiedQueue({ input, sizes, createWorker, workers, batch = UNIFIED_BATCH, onProgress }: {
  input: UnifiedPlanInput;
  sizes?: UnifiedSizes;
  createWorker: () => UnifiedWorkerLike;
  workers: number;
  batch?: number;
  onProgress?: (progress: UnifiedProgress) => void;
}): { promise: Promise<UnifiedOutcome>; cancel: () => void } {
  interface Job {
    id: number;
    task: UnifiedTask;
    done: (value: unknown) => void;
  }
  interface Slot {
    worker: UnifiedWorkerLike;
    job: Job | null;
  }

  let cancel: () => void = () => undefined;
  const promise = new Promise<UnifiedOutcome>((resolve, reject) => {
    const slots = new Set<Slot>();
    const queue: Job[] = [];
    let finished = false;
    let nextId = 0;
    let lastFailure = '';

    const settle = (finish: () => void): void => {
      if (finished) return;
      finished = true;
      for (const slot of slots) slot.worker.terminate();
      slots.clear();
      queue.length = 0;
      finish();
    };
    const fail = (message: string): void => settle(() => reject(new Error(message)));
    cancel = () => fail('Cálculo cancelado');

    const add = (task: UnifiedTask, done: Job['done']): void => {
      queue.push({ id: ++nextId, task, done });
    };

    const pump = (): void => {
      for (const slot of slots) {
        if (finished) return;
        if (slot.job !== null) continue;
        const job = queue.shift();
        if (job === undefined) return;
        slot.job = job;
        try {
          slot.worker.postMessage({ id: job.id, task: job.task });
        } catch (error) {
          drop(slot, error instanceof Error ? error.message : String(error));
        }
      }
    };

    const drop = (slot: Slot, message: string): void => {
      if (finished || !slots.delete(slot)) return;
      slot.worker.terminate();
      lastFailure = message;
      if (slot.job !== null) queue.unshift(slot.job);
      if (slots.size === 0) fail(lastFailure);
      else pump();
    };

    const measure = (plan: UnifiedPlan): void => {
      const total = plan.replicates + plan.reachReplicates;
      let completed = 0;
      let pending = 0;
      const parts = (['honest', 'reach'] as const).map((part) => {
        const count = part === 'honest' ? plan.replicates : plan.reachReplicates;
        let values = new Float64Array(0);
        for (let from = 1; from <= count; from += batch) {
          const to = Math.min(count, from + batch - 1);
          pending++;
          add({ kind: 'measures', part, plan, from, to }, (value) => {
            const measured = value as Float64Array;
            const stride = measured.length / (to - from + 1);
            if (values.length === 0) values = new Float64Array(count * stride).fill(NaN);
            values.set(measured, (from - 1) * stride);
            completed += to - from + 1;
            onProgress?.({ completed, total });
            if (--pending === 0) combine(plan, parts[0](), parts[1]());
          });
        }
        return () => values;
      });
      onProgress?.({ completed, total });
    };

    const combine = (plan: UnifiedPlan, pool: Float64Array, reach: Float64Array): void => {
      add({ kind: 'combine', plan, pool, reach }, (value) =>
        settle(() => resolve({ ok: true, result: value as UnifiedResult })));
    };

    add({ kind: 'plan', input, sizes }, (value) => {
      const planning = value as UnifiedPlanning;
      if (planning.ok) measure(planning.plan);
      else settle(() => resolve(planning));
    });

    for (let index = 0; index < Math.max(1, workers); index++) {
      let worker: UnifiedWorkerLike;
      try {
        worker = createWorker();
      } catch (error) {
        lastFailure = error instanceof Error ? error.message : String(error);
        continue;
      }
      const slot: Slot = { worker, job: null };
      slots.add(slot);
      worker.onmessage = ({ data }) => {
        const job = slot.job;
        if (finished || !slots.has(slot) || job === null || data.id !== job.id) return;
        if (!data.ok) {
          drop(slot, data.message);
          return;
        }
        slot.job = null;
        job.done(data.value);
        pump();
      };
      worker.onerror = (event) => drop(slot, event.message ?? 'O worker do resultado único falhou');
    }
    if (slots.size === 0) fail(lastFailure);
    else pump();
  });
  return { promise, cancel };
}
