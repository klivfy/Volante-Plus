import { describe, expect, it, vi } from 'vitest';
import { analyzeBacktest } from '../../engine/backtestAnalyzer';
import { honestHistory } from '../../engine/calibration/honestHistory';
import { buildKernelProblem, RESULT_WORDS, runReplicates } from '../../engine/integerKernel';
import { createSeededRandom } from '../../engine/random';
import { Lottery } from '../../types/domain';
import { MAX_GPU_BATCH, NullTestProgress, Pace, ReplicateEngine, runReplicateQueue, SlowGpuError } from '../nullTestQueue';

// A própria thread devolve o controle a cada repetição, o que soma alguns segundos.
vi.setConfig({ testTimeout: 60_000 });

const FULL = 20_000;
const REDUCED = 5_000;
/** Quantidade fixa, para os testes que não tratam da adaptação. */
const fixed = (replicates: number): Pace =>
  ({ steps: [replicates], budgetMs: 60_000, measureMs: 0, limitMs: Infinity });

/** Dois concursos bastam: aqui importa quem calcula o quê, não a estatística. */
const history = honestHistory(Lottery.MEGA_SENA, 102, 1);
const problem = buildKernelProblem({
  lottery: Lottery.MEGA_SENA,
  performances: analyzeBacktest(history.slice(0, 100), Lottery.MEGA_SENA, 10, { random: createSeededRandom(1) }),
  validationDraws: history.slice(100),
  gamesPerContest: 2,
  seed: 1,
});
/** O que uma thread de CPU devolve, sem fila. */
const reference = runReplicates(problem, 0, FULL + 1);
const upTo = (replicates: number) => reference.slice(0, (replicates + 1) * RESULT_WORDS);

type Run = (first: number, count: number, call: number) => Uint32Array | Promise<Uint32Array>;

const correct: Run = (first, count) => reference.slice(first * RESULT_WORDS, (first + count) * RESULT_WORDS);

/** Altera um dos inteiros de uma repetição do lote. */
function corrupted(first: number, count: number, index: number, word: number): Uint32Array {
  const values = reference.slice(first * RESULT_WORDS, (first + count) * RESULT_WORDS);
  values[index * RESULT_WORDS + word]++;
  return values;
}

function fakeEngine(kind: ReplicateEngine['kind'], run: Run = correct) {
  const calls: { first: number; count: number }[] = [];
  let busy = false;
  return {
    kind,
    calls,
    close: vi.fn(),
    async run(first: number, count: number): Promise<Uint32Array> {
      expect(busy, 'um pedido por vez').toBe(false);
      busy = true;
      calls.push({ first, count });
      try {
        // Uma volta de verdade no laço de eventos, para intercalar os motores.
        await new Promise((resolve) => setImmediate(resolve));
        return await run(first, count, calls.length - 1);
      } finally {
        busy = false;
      }
    },
  };
}

type Fake = ReturnType<typeof fakeEngine>;

async function runQueue(
  cpu: Fake[], gpu: Fake | null, creation?: Promise<ReplicateEngine | null>, pace = fixed(gpu === null ? REDUCED : FULL),
) {
  const progress: NullTestProgress[] = [];
  const { totals, execution } = await runReplicateQueue({
    problem,
    cpu,
    gpu: creation ?? Promise.resolve(gpu),
    gpuAvailable: gpu !== null || creation !== undefined,
    onProgress: (entry) => progress.push(entry),
    pace,
  });
  const { milliseconds, ...who } = execution;
  expect(milliseconds).toBeGreaterThanOrEqual(0);
  return { totals, execution: who, progress, replicates: totals.length / RESULT_WORDS - 1 };
}

describe('fila sem GPU', () => {
  it('calcula 5.000 repetições, iguais às de uma thread', async () => {
    const cpu = [fakeEngine('cpu'), fakeEngine('cpu')];
    const { totals, execution, progress } = await runQueue(cpu, null);

    expect(totals).toEqual(upTo(REDUCED));
    expect(execution).toEqual({ gpuAvailable: false, gpuReplicates: 0, gpuStopped: null });
    for (const engine of cpu) {
      expect(engine.calls.length).toBeGreaterThan(1);
      expect(engine.calls.every(({ count }) => count <= 4)).toBe(true);
      expect(engine.close).toHaveBeenCalled();
    }
    expect(progress.at(-1)).toEqual({ completed: REDUCED, target: REDUCED, gpu: false });
  });

  it('sem worker nenhum, calcula na própria thread', async () => {
    expect((await runQueue([], null)).totals).toEqual(upTo(REDUCED));
  });

  it.each<[string, Run]>([
    ['lança erro', () => { throw new Error('worker morreu'); }],
    ['responde pela metade', (first, count) => correct(first, count - 1, 0)],
    ['pula um concurso', (first, count) => corrupted(first, count, count - 1, 3)],
  ])('worker que %s: o pedido volta à fila', async (_, broken) => {
    const failing = fakeEngine('cpu', (first, count, call) => (call < 3 ? correct : broken)(first, count, call));
    const healthy = fakeEngine('cpu');
    expect((await runQueue([failing, healthy], null)).totals).toEqual(upTo(REDUCED));
    expect(failing.calls).toHaveLength(4);
    expect(failing.close).toHaveBeenCalled();
  });

  it('todos os workers falham: a própria thread termina', async () => {
    const broken: Run = () => { throw new Error('worker morreu'); };
    expect((await runQueue([fakeEngine('cpu', broken), fakeEngine('cpu', broken)], null)).totals).toEqual(upTo(REDUCED));
  });
});

describe('fila com GPU', () => {
  it('calcula 20.000 repetições e respeita os tamanhos de lote', async () => {
    const cpu = fakeEngine('cpu');
    const gpu = fakeEngine('gpu');
    const { totals, execution, progress } = await runQueue([cpu], gpu);

    expect(totals).toEqual(reference);
    expect(execution).toMatchObject({ gpuAvailable: true, gpuStopped: null });
    const [check, ...batches] = gpu.calls;
    expect(check).toEqual({ first: 0, count: 4 });
    expect(batches[0].count).toBe(16);
    batches.forEach(({ first, count }, index) => {
      expect(count).toBeLessThanOrEqual(MAX_GPU_BATCH);
      expect(count).toBeLessThanOrEqual(Math.max(1, Math.floor((FULL - first + 1) / 2)));
      if (index > 0) expect(count).toBeLessThanOrEqual(2 * batches[index - 1].count);
    });
    expect(Math.max(...batches.map(({ count }) => count))).toBe(MAX_GPU_BATCH);
    expect(execution.gpuReplicates).toBe(batches.reduce((sum, { count }) => sum + count, 0));
    expect(progress.some((entry) => entry.gpu)).toBe(true);
    expect(gpu.close).toHaveBeenCalled();
  });

  it('GPU lenta para responder recebe lotes que miram 1,5 s', async () => {
    const now = vi.spyOn(performance, 'now');
    let clock = 0;
    now.mockImplementation(() => clock);
    // 100 ms por repetição: 16 levam 1.600 ms, e o lote seguinte cai para 15.
    const gpu = fakeEngine('gpu', (first, count) => {
      clock += 100 * count;
      return correct(first, count, 0);
    });
    try {
      expect((await runQueue([fakeEngine('cpu')], gpu)).totals).toEqual(reference);
    } finally {
      now.mockRestore();
    }
    expect(gpu.calls.slice(1, 4).map(({ count }) => count)).toEqual([16, 15, 15]);
  });

  it.each([
    ['falha ao criar', () => Promise.reject(new Error('shader não compilou'))],
    ['não devolve motor', () => Promise.resolve(null)],
  ])('%s: segue só na CPU', async (_, create) => {
    const cpu = fakeEngine('cpu');
    const { totals, execution } = await runQueue([cpu], null, create());
    expect(totals).toEqual(upTo(REDUCED));
    expect(execution).toEqual({ gpuAvailable: true, gpuReplicates: 0, gpuStopped: 'inicio' });
  });

  it('a CPU não espera pela GPU, e um motor atrasado é encerrado', async () => {
    const gpu = fakeEngine('gpu');
    let deliver: (engine: ReplicateEngine) => void = () => undefined;
    const { totals, execution } = await runQueue(
      [fakeEngine('cpu')], null, new Promise((resolve) => { deliver = resolve; }),
    );
    expect(totals).toEqual(upTo(REDUCED));
    expect(execution).toEqual({ gpuAvailable: true, gpuReplicates: 0, gpuStopped: null });
    deliver(gpu);
    await vi.waitFor(() => expect(gpu.close).toHaveBeenCalled());
    expect(gpu.calls).toEqual([]);
  });

  it.each([0, 1, 2, 4])('conferência inicial diferente na palavra %i: nada da GPU é usado', async (word) => {
    const gpu = fakeEngine('gpu', (first, count) => corrupted(first, count, 3, word));
    const { totals, execution } = await runQueue([fakeEngine('cpu')], gpu);
    expect(totals).toEqual(reference);
    expect(execution).toEqual({ gpuAvailable: true, gpuReplicates: 0, gpuStopped: 'conferencia' });
    expect(gpu.calls).toHaveLength(1);
    expect(gpu.close).toHaveBeenCalled();
  });

  it.each([
    ['erro', new Error('dispositivo perdido')],
    ['lenta', new SlowGpuError('envio demorado')],
  ] as const)('parada por %s no meio: os lotes já conferidos valem', async (reason, error) => {
    const gpu = fakeEngine('gpu', (first, count, call) => {
      if (call === 4) throw error;
      return correct(first, count, call);
    });
    const { totals, execution } = await runQueue([fakeEngine('cpu')], gpu);
    expect(totals).toEqual(reference);
    expect(execution.gpuStopped).toBe(reason);
    expect(execution.gpuReplicates).toBe(gpu.calls.slice(1, 4).reduce((sum, { count }) => sum + count, 0));
    expect(gpu.calls).toHaveLength(5);
  });

  it.each<[string, Run]>([
    ['a primeira repetição do lote difere só na assinatura', (first, count) => corrupted(first, count, 0, 4)],
    ['falta um concurso na última repetição', (first, count) => corrupted(first, count, count - 1, 3)],
    ['o lote vem incompleto', (first, count) => correct(first, count - 1, 0)],
  ])('auditoria: %s, e tudo o que a GPU fez é refeito', async (_, broken) => {
    // Lotes anteriores com um erro que a amostra não pega: só o descarte os corrige.
    const gpu = fakeEngine('gpu', (first, count, call) => {
      if (call === 0) return correct(first, count, call);
      return call < 6 ? corrupted(first, count, count - 1, 0) : broken(first, count, call);
    });
    const { totals, execution, progress, replicates } = await runQueue([fakeEngine('cpu'), fakeEngine('cpu')], gpu);
    expect(totals).toEqual(upTo(replicates));
    expect(execution).toEqual({ gpuAvailable: true, gpuReplicates: 0, gpuStopped: 'auditoria' });
    expect(gpu.calls).toHaveLength(7);
    expect(progress.some((entry, i) => i > 0 && entry.completed < progress[i - 1].completed)).toBe(true);
    expect(progress.at(-1)).toEqual({ completed: replicates, target: replicates, gpu: false });
  });

  it('GPU e workers falham juntos: a própria thread termina', async () => {
    const broken: Run = () => { throw new Error('falhou'); };
    const { totals } = await runQueue([fakeEngine('cpu', broken)], fakeEngine('gpu', broken));
    expect(totals).toEqual(reference);
  });
});

describe('quantidade de repetições conforme a velocidade', () => {
  const pace: Pace = { steps: [100, 1_000, 5_000, 20_000], budgetMs: 60_000, measureMs: 4_000, limitMs: 120_000 };

  /** Motores que gastam tempo de um relógio falso. Um motor por vez, para o relógio ser exato. */
  async function runTimed(
    { cpuMs, gpuMs, gpuRun = correct, change }: { cpuMs: number; gpuMs?: number; gpuRun?: Run; change?: Partial<Pace> },
  ) {
    let clock = 0;
    const now = vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const timed = (ms: number, run: Run): Run => (first, count, call) => {
      clock += ms * count;
      return run(first, count, call);
    };
    try {
      const gpu = gpuMs === undefined ? null : fakeEngine('gpu', timed(gpuMs, gpuRun));
      const output = await runQueue([fakeEngine('cpu', timed(cpuMs, correct))], gpu, undefined, { ...pace, ...change });
      expect(output.totals).toEqual(upTo(output.replicates));
      return { ...output, clock };
    } finally {
      now.mockRestore();
    }
  }

  it.each([
    ['rápido', 5, 5_000],
    ['médio', 40, 1_000],
    ['lento', 300, 100],
  ])('computador %s só com CPU: a maior quantidade que cabe em 60 s', async (_, cpuMs, expected) => {
    const { replicates, progress } = await runTimed({ cpuMs });
    expect(replicates).toBe(expected);
    expect(progress[0].target).toBeNull();
    expect(progress.at(-1)).toEqual({ completed: expected, target: expected, gpu: false });
  });

  it('a GPU aumenta a quantidade', async () => {
    const { replicates, execution } = await runTimed({ cpuMs: 100, gpuMs: 1 });
    expect(replicates).toBe(20_000);
    expect(execution.gpuReplicates).toBeGreaterThan(0);
  });

  it('GPU que falha depois da medição: a CPU não herda o alvo dela', async () => {
    const { replicates, execution } = await runTimed({
      cpuMs: 40, gpuMs: 2,
      gpuRun: (first, count, call) => {
        if (first > 6_000) throw new Error('dispositivo perdido');
        return correct(first, count, call);
      },
    });
    expect(execution.gpuStopped).toBe('erro');
    // O que já foi entregue vale; o resto dos 20.000, não.
    expect(replicates).toBeGreaterThan(6_000);
    expect(replicates).toBeLessThan(7_000);
  });

  it('GPU que erra depois da medição: tudo dela sai, e a CPU refaz só o que alcança', async () => {
    const { replicates, execution } = await runTimed({
      cpuMs: 40, gpuMs: 2,
      gpuRun: (first, count, call) => (first > 6_000 ? corrupted(first, count, 0, 4) : correct(first, count, call)),
    });
    expect(execution).toEqual({ gpuAvailable: true, gpuReplicates: 0, gpuStopped: 'auditoria' });
    expect(replicates).toBeLessThanOrEqual(1_000);
  });

  it('passado o limite de tempo, termina só o que já foi entregue', async () => {
    // Sem medição, o alvo continuaria no máximo.
    const { replicates, clock } = await runTimed({ cpuMs: 100, change: { measureMs: Infinity } });
    expect(replicates).toBeGreaterThanOrEqual(1_190);
    expect(replicates).toBeLessThan(1_210);
    expect(clock).toBeLessThan(121_000);
  });
});
