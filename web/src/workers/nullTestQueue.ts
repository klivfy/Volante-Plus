import { KernelProblem, RESULT_WORDS, runReplicates } from '../engine/integerKernel';

/**
 * Divisão das repetições do teste contra o acaso entre a CPU e a GPU.
 * Regras nas seções 7 e 8 de `docs/calculo-gpu.md`.
 *
 * Quem calcula não muda o resultado: as duas implementações devolvem os mesmos
 * inteiros, e tudo o que a GPU entrega é conferido por amostra na CPU.
 */

/** Calcula repetições seguidas e devolve `RESULT_WORDS` inteiros por repetição. */
export interface ReplicateEngine {
  readonly kind: 'cpu' | 'gpu';
  run(first: number, count: number): Promise<Uint32Array>;
  close(): void;
}

export interface NullTestProgress {
  /** Repetições com pesos trocados já calculadas. */
  completed: number;
  /** `null` enquanto a velocidade deste computador é medida. */
  target: number | null;
  /** `true` enquanto a placa de vídeo participa, depois de conferida. */
  gpu: boolean;
}

export interface NullTestExecution {
  gpuAvailable: boolean;
  /** Repetições do resultado que vieram da GPU. */
  gpuReplicates: number;
  /** Por que a GPU foi desligada; `null` se não foi. */
  gpuStopped: null | 'inicio' | 'conferencia' | 'erro' | 'auditoria' | 'lenta';
  milliseconds: number;
}

/** Quanto calcular: depende só da velocidade medida, nunca do valor p parcial. */
export interface Pace {
  /** Quantidades possíveis, em ordem crescente. A primeira é o mínimo, mesmo fora do tempo. */
  steps: readonly number[];
  /** Espera desejada. */
  budgetMs: number;
  /** Tempo de medição antes de escolher, contado depois que a GPU entra ou é descartada. */
  measureMs: number;
  /** Passado este tempo, termina só o que já foi entregue. */
  limitMs: number;
}

export const PACE: Pace = {
  steps: [1_000, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000],
  budgetMs: 60_000,
  measureMs: 4_000,
  limitMs: 120_000,
};

/** O motor da GPU lança este erro quando um envio passa do tempo aceitável. */
export class SlowGpuError extends Error {}

/** Maior pedido feito à GPU. */
export const MAX_GPU_BATCH = 256;

/** Repetições 0 a 3: calculadas na CPU e usadas para conferir a GPU. */
const CHECK_REPLICATES = 4;
const CPU_BATCH = 4;
const FIRST_GPU_BATCH = 16;
const GPU_BATCH_MS = 1500;

interface Chunk {
  first: number;
  count: number;
}

export function runReplicateQueue({ problem, cpu, gpu, gpuAvailable, onProgress, pace = PACE }: {
  problem: KernelProblem;
  cpu: ReplicateEngine[];
  gpu: Promise<ReplicateEngine | null>;
  gpuAvailable: boolean;
  onProgress?: (progress: NullTestProgress) => void;
  pace?: Pace;
}): Promise<{ totals: Uint32Array; execution: NullTestExecution }> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let target = pace.steps[pace.steps.length - 1];
    /** `false` enquanto mede a velocidade. */
    let decided = false;
    /** Início da medição; `null` enquanto a GPU não entra nem é descartada. */
    let measuringSince = gpuAvailable ? null : start;
    /** Repetições por milissegundo no último pedido de cada motor. */
    const speeds = new Map<ReplicateEngine, number>();
    const totals = new Uint32Array((target + 1) * RESULT_WORDS);
    /** Quem calculou cada repetição; `undefined` enquanto falta. */
    const origins = new Array<ReplicateEngine['kind'] | undefined>(target + 1).fill(undefined);
    /** Trechos que voltaram à fila. Saem antes dos novos. */
    const returned: Chunk[] = [];
    let next = CHECK_REPLICATES;
    let completed = 0;
    let finished = false;

    const cpuEngines = new Set(cpu);
    const idle: ReplicateEngine[] = [];

    let gpuEngine: ReplicateEngine | null = null;
    let gpuStopped: NullTestExecution['gpuStopped'] = null;
    let gpuBatch = FIRST_GPU_BATCH;

    const remaining = (): number =>
      target - next + 1 + returned.reduce((sum, chunk) => sum + chunk.count, 0);

    const take = (limit: number): Chunk | null => {
      const chunk = returned[0];
      if (chunk !== undefined) {
        const count = Math.min(limit, chunk.count);
        if (count === chunk.count) returned.shift();
        else returned[0] = { first: chunk.first + count, count: chunk.count - count };
        return { first: chunk.first, count };
      }
      const count = Math.min(limit, target - next + 1);
      if (count <= 0) return null;
      next += count;
      return { first: next - count, count };
    };

    const store = ({ first, count }: Chunk, values: Uint32Array, kind: ReplicateEngine['kind']): void => {
      totals.set(values, first * RESULT_WORDS);
      origins.fill(kind, first, first + count);
      // Um pedido em andamento pode passar do alvo que diminuiu.
      completed += Math.max(0, Math.min(count, target - first + 1));
    };

    const giveBack = ({ first, count }: Chunk): void => {
      const inside = Math.min(count, target - first + 1);
      if (inside > 0) returned.push({ first, count: inside });
    };

    /** Só diminui. O que já foi calculado acima do alvo deixa de contar. */
    const lowerTarget = (value: number): void => {
      if (value >= target) return;
      target = value;
      next = Math.min(next, target + 1);
      for (const chunk of returned.splice(0)) giveBack(chunk);
      completed = 0;
      for (let replicate = 0; replicate <= target; replicate++) {
        if (origins[replicate] !== undefined) completed++;
      }
    };

    /** Maior quantidade que cabe na espera desejada, na velocidade atual. */
    const affordable = (): number => {
      let speed = 0;
      for (const engine of activeEngines()) speed += speeds.get(engine) ?? 0;
      return pace.steps.reduce((best, step) => (step <= speed * pace.budgetMs ? step : best), pace.steps[0]);
    };

    const activeEngines = (): ReplicateEngine[] => [...cpuEngines, ...(gpuEngine === null ? [] : [gpuEngine])];

    const adjustTarget = (): void => {
      const now = performance.now();
      if (!decided && measuringSince !== null && now - measuringSince >= pace.measureMs &&
          activeEngines().every((engine) => speeds.has(engine))) {
        decided = true;
        lowerTarget(Math.max(affordable(), next - 1));
      }
      if (now - start >= pace.limitMs) {
        decided = true;
        lowerTarget(Math.max(pace.steps[0], next - 1));
      }
    };

    const report = (): void =>
      onProgress?.({
        // A repetição observada não entra na conta mostrada.
        completed: completed - 1,
        target: decided ? target : null,
        gpu: gpuEngine !== null,
      });

    const settle = (finish: () => void): void => {
      finished = true;
      gpuEngine?.close();
      for (const engine of cpuEngines) engine.close();
      finish();
    };

    /** Entrega trabalho a quem está parado e termina quando não falta nada. */
    const pump = (): void => {
      if (finished) return;
      adjustTarget();
      if (completed === target + 1) {
        settle(() => resolve({
          totals: totals.slice(0, (target + 1) * RESULT_WORDS),
          execution: {
            gpuAvailable,
            gpuReplicates: origins.slice(0, target + 1).filter((origin) => origin === 'gpu').length,
            gpuStopped,
            milliseconds: performance.now() - start,
          },
        }));
        return;
      }
      for (const engine of idle.splice(0)) {
        const limit = engine.kind === 'cpu'
          ? CPU_BATCH
          : Math.max(1, Math.min(gpuBatch, MAX_GPU_BATCH, Math.floor(remaining() / 2)));
        const chunk = take(limit);
        if (chunk === null) idle.push(engine);
        else if (engine.kind === 'cpu') void runCpu(engine, chunk);
        else void runGpu(engine, chunk);
      }
    };

    const runCpu = async (engine: ReplicateEngine, chunk: Chunk): Promise<void> => {
      try {
        const asked = performance.now();
        const values = await engine.run(chunk.first, chunk.count);
        if (finished) return;
        if (!isComplete(problem, values, chunk.count)) throw new Error('Resposta incompleta da CPU');
        store(chunk, values, 'cpu');
        speeds.set(engine, chunk.count / Math.max(1, performance.now() - asked));
        idle.push(engine);
        report();
      } catch (error) {
        if (finished) return;
        engine.close();
        cpuEngines.delete(engine);
        giveBack(chunk);
        if (engine instanceof InlineEngine) {
          settle(() => reject(error));
          return;
        }
        if (cpuEngines.size === 0) addInlineEngine();
      }
      pump();
    };

    const runGpu = async (engine: ReplicateEngine, chunk: Chunk): Promise<void> => {
      let failure: NullTestExecution['gpuStopped'] = null;
      try {
        const asked = performance.now();
        const values = await engine.run(chunk.first, chunk.count);
        const elapsed = Math.max(1, performance.now() - asked);
        if (finished) return;
        if (isComplete(problem, values, chunk.count) && sameValues(values.subarray(0, RESULT_WORDS), runReplicates(problem, chunk.first, 1))) {
          store(chunk, values, 'gpu');
          speeds.set(engine, chunk.count / elapsed);
          idle.push(engine);
          gpuBatch = Math.max(1, Math.min(2 * chunk.count, Math.floor((chunk.count * GPU_BATCH_MS) / elapsed)));
        } else {
          failure = 'auditoria';
        }
      } catch (error) {
        if (finished) return;
        failure = failureOf(error);
      }
      if (failure !== null) {
        giveBack(chunk);
        stopGpu(failure);
        // Sem como saber quando a GPU começou a errar, nada do que ela fez é aproveitado.
        if (failure === 'auditoria') discardGpuResults();
        // Com a medição concluída, o alvo volta ao que a CPU alcança sozinha.
        if (decided) lowerTarget(failure === 'auditoria' ? affordable() : Math.max(affordable(), next - 1));
      }
      report();
      pump();
    };

    const discardGpuResults = (): void => {
      origins.forEach((origin, replicate) => {
        if (origin !== 'gpu') return;
        origins[replicate] = undefined;
        if (replicate > target) return;
        completed--;
        const last = returned[returned.length - 1];
        if (last !== undefined && last.first + last.count === replicate) last.count++;
        else returned.push({ first: replicate, count: 1 });
      });
    };

    const stopGpu = (reason: NonNullable<NullTestExecution['gpuStopped']>): void => {
      gpuStopped = reason;
      gpuEngine?.close();
      gpuEngine = null;
    };

    const addInlineEngine = (): void => {
      const engine = new InlineEngine(problem);
      cpuEngines.add(engine);
      idle.push(engine);
    };

    const startGpu = async (): Promise<void> => {
      let engine: ReplicateEngine | null = null;
      let failure: NullTestExecution['gpuStopped'] = null;
      try {
        engine = await gpu;
      } catch {
        // Tratado abaixo, como ausência de motor.
      }
      if (engine === null) {
        failure = 'inicio';
      } else if (!finished) {
        try {
          const values = await engine.run(0, CHECK_REPLICATES);
          const expected = totals.subarray(0, CHECK_REPLICATES * RESULT_WORDS);
          if (!sameValues(values, expected)) failure = 'conferencia';
        } catch (error) {
          failure = failureOf(error);
        }
      }
      if (finished || failure !== null) engine?.close();
      if (finished) return;
      measuringSince = performance.now();
      if (failure !== null) {
        stopGpu(failure);
      } else if (engine !== null) {
        gpuEngine = engine;
        idle.push(engine);
      }
      report();
      pump();
    };

    // A GPU é preparada em paralelo: a CPU não espera por ela.
    if (gpuAvailable) void startGpu();
    try {
      const check = { first: 0, count: CHECK_REPLICATES };
      store(check, runReplicates(problem, check.first, check.count), 'cpu');
    } catch (error) {
      settle(() => reject(error));
      return;
    }
    if (cpuEngines.size === 0) addInlineEngine();
    else idle.push(...cpuEngines);
    report();
    pump();
  });
}

/** A CPU na própria thread, para quando não há worker. Devolve o controle a cada repetição. */
class InlineEngine implements ReplicateEngine {
  readonly kind = 'cpu';
  private closed = false;

  constructor(private readonly problem: KernelProblem) {}

  async run(first: number, count: number): Promise<Uint32Array> {
    const totals = new Uint32Array(count * RESULT_WORDS);
    for (let index = 0; index < count; index++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (this.closed) throw new Error('Cálculo encerrado');
      totals.set(runReplicates(this.problem, first + index, 1), index * RESULT_WORDS);
    }
    return totals;
  }

  close(): void {
    this.closed = true;
  }
}

function failureOf(error: unknown): 'lenta' | 'erro' {
  return error instanceof SlowGpuError ? 'lenta' : 'erro';
}

/** Todas as repetições vieram, e cada uma passou por todos os concursos. */
function isComplete(problem: KernelProblem, values: Uint32Array, count: number): boolean {
  if (values.length !== count * RESULT_WORDS) return false;
  for (let index = 0; index < count; index++) {
    if (values[index * RESULT_WORDS + 3] !== problem.contests) return false;
  }
  return true;
}

function sameValues(a: Uint32Array, b: Uint32Array): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
