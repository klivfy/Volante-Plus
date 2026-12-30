import {
  combineUnifiedResult,
  honestMeasures,
  planUnifiedResult,
  reachMeasures,
  UnifiedPlan,
  UnifiedPlanInput,
} from '../engine/unifiedResult';

/**
 * Web Worker do resultado único. Faz uma parte por vez: o planejamento, um lote
 * de históricos ou a junção. Quem reparte é `unifiedResultQueue.ts`.
 */

/** Quantidades menores, só para testes. O padrão é o do protocolo. */
export type UnifiedSizes = Parameters<typeof planUnifiedResult>[1];

export type UnifiedTask =
  | { kind: 'plan'; input: UnifiedPlanInput; sizes?: UnifiedSizes }
  | { kind: 'measures'; part: 'honest' | 'reach'; plan: UnifiedPlan; from: number; to: number }
  | { kind: 'combine'; plan: UnifiedPlan; pool: Float64Array; reach: Float64Array };

export interface UnifiedRequest {
  id: number;
  task: UnifiedTask;
}

export type UnifiedResponse =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; message: string };

/** Núcleo puro do worker, testável sem `self`. */
export function computeUnifiedTask({ id, task }: UnifiedRequest): UnifiedResponse {
  try {
    if (task.kind === 'plan') return { id, ok: true, value: planUnifiedResult(task.input, task.sizes) };
    if (task.kind === 'combine') {
      return { id, ok: true, value: combineUnifiedResult(task.plan, task.pool, task.reach) };
    }
    const measure = task.part === 'honest' ? honestMeasures : reachMeasures;
    return { id, ok: true, value: measure(task.plan, task.from, task.to) };
  } catch (error) {
    return { id, ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

// Só registra o ouvinte em um worker de verdade: o teste importa este módulo no Node.
if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = ({ data }: MessageEvent<UnifiedRequest>) => {
    const response = computeUnifiedTask(data);
    const value = response.ok ? response.value : null;
    self.postMessage(response, { transfer: value instanceof Float64Array ? [value.buffer] : [] });
  };
}
