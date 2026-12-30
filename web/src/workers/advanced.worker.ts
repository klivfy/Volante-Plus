import { analyzeBacktest } from '../engine/backtestAnalyzer';
import { MonteCarloBankrollResult, monteCarloBankroll } from '../engine/bankrollSimulation';
import { frequencyFairnessTest, gapTest, serialCorrelationTest } from '../engine/fairnessTests';
import { KernelProblem, runReplicates } from '../engine/integerKernel';
import { NullTestResult, planNullTest, summarizeNullTest } from '../engine/nullTest';
import { createSeededRandom } from '../engine/random';
import { BenchmarkResult, runStrategyBenchmark } from '../engine/strategyBenchmark';
import {
  multiCutWalkForward,
  StabilityAnalysis,
  stabilityAnalysis,
  WalkForwardCutResult,
  WalkForwardPart,
} from '../engine/walkForwardMulti';
import { Draw, Lottery } from '../types/domain';
import { createGpuEngine, requestNullTestAdapter } from './nullTestGpu';
import { NullTestExecution, NullTestProgress, ReplicateEngine, runReplicateQueue } from './nullTestQueue';

/**
 * Web Worker dos cálculos pesados da Análise Avançada.
 *
 * WHY separado de `backtest.worker.ts`: aquele é carregado na tela inicial.
 * Juntar aqui o walk-forward, as oito estratégias e a simulação de banca
 * aumentaria o que a tela inicial baixa sem que ela use nada disso.
 */

/** Concursos finais usados na validação do benchmark e da simulação de banca. */
export const RECENT_CONTESTS = 20;

/** Histórico a partir do qual vale dividir a validação por períodos entre os núcleos. */
const PARALLEL_MIN_DRAWS = 1000;
const MAX_PARTS = 8;
/** No máximo 4 mensagens de andamento por segundo. */
const PROGRESS_INTERVAL_MS = 250;

interface RequestBase {
  lottery: Lottery;
  draws: Draw[];
  /** Semente opcional, para resultado reproduzível. A tela não a usa. */
  seed?: number;
}

export type AdvancedRequest =
  | (RequestBase & { kind: 'fairness' })
  | (RequestBase & { kind: 'walkForward'; part?: WalkForwardPart })
  | (RequestBase & { kind: 'benchmark'; gamesPerContest: number })
  | (RequestBase & {
      kind: 'bankroll';
      gamesPerContest: number;
      initialBankroll: number;
      ticketCost: number;
      prizeTable: Record<string, number>;
    })
  | (RequestBase & { kind: 'nullTest' })
  | { kind: 'nullTestPart'; problem: KernelProblem; first: number; count: number };

export interface FairnessResult {
  frequency: ReturnType<typeof frequencyFairnessTest>;
  serial: ReturnType<typeof serialCorrelationTest>;
  /** Os 5 maiores desvios de intervalo. */
  gaps: ReturnType<typeof gapTest>;
  stability: StabilityAnalysis;
}

export interface AdvancedResults {
  fairness: FairnessResult;
  /** Cortes de uma fatia da validação por períodos: uso interno de `fairnessInParts`. */
  walkForward: WalkForwardCutResult[];
  benchmark: BenchmarkResult;
  bankroll: MonteCarloBankrollResult;
  nullTest: NullTestResult & { execution: NullTestExecution };
  /** Totais de algumas repetições: uso interno de `nullTestInWorkers`. */
  nullTestPart: Uint32Array;
}

export type AdvancedKind = keyof AdvancedResults;

/** `nullTest` fica de fora: ele coordena outros workers e a GPU. */
type DirectKind = Exclude<AdvancedKind, 'nullTest'>;
type DirectRequest = Exclude<AdvancedRequest, { kind: 'nullTest' }>;

export type AdvancedResponse =
  | { ok: true; progress: NullTestProgress }
  | { ok: true; value: AdvancedResults[AdvancedKind] }
  | { ok: false; message: string };

/** Núcleo puro do worker, testável sem `self`. */
export function computeAdvanced<K extends DirectKind>(
  request: Extract<DirectRequest, { kind: K }>,
): AdvancedResults[K];
export function computeAdvanced(
  request: DirectRequest,
): AdvancedResults[DirectKind] {
  if (request.kind === 'nullTestPart') return runReplicates(request.problem, request.first, request.count);
  const { lottery, draws, seed } = request;
  switch (request.kind) {
    case 'fairness':
      return fairnessResult(request, computeAdvanced<'walkForward'>({ ...request, kind: 'walkForward' }));
    case 'walkForward':
      return multiCutWalkForward(
        draws, lottery, { seed }, { stepMonths: 6, minValidation: 15, part: request.part },
      );
    case 'benchmark': {
      const history = [...draws].sort((a, b) => a.date.localeCompare(b.date));
      const validationSize = Math.min(RECENT_CONTESTS, Math.floor(history.length * 0.1));
      return runStrategyBenchmark(
        history.slice(0, history.length - validationSize),
        history.slice(history.length - validationSize),
        lottery,
        { gamesPerContest: request.gamesPerContest, simulationRounds: 50, seed },
      );
    }
    case 'bankroll': {
      const history = [...draws].sort((a, b) => a.contestNumber - b.contestNumber);
      const validation = history.slice(-RECENT_CONTESTS);
      const performances = analyzeBacktest(
        history.slice(0, -RECENT_CONTESTS),
        lottery,
        50,
        seed === undefined ? {} : { random: createSeededRandom(seed) },
      );
      return monteCarloBankroll(
        {
          initialBankroll: request.initialBankroll,
          ticketCost: request.ticketCost,
          gamesPerWeek: request.gamesPerContest,
          weeks: validation.length,
          strategy: 'tier-weighted',
        },
        validation,
        lottery,
        performances,
        request.prizeTable,
        100,
        seed,
      );
    }
  }
}

function fairnessResult({ draws, lottery }: RequestBase, cuts: WalkForwardCutResult[]): FairnessResult {
  return {
    frequency: frequencyFairnessTest(draws, lottery),
    serial: serialCorrelationTest(draws, lottery),
    gaps: gapTest(draws, lottery)
      .sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore))
      .slice(0, 5),
    stability: stabilityAnalysis(cuts),
  };
}

type FairnessRequest = Extract<AdvancedRequest, { kind: 'fairness' }>;
type WalkForwardRequest = Extract<AdvancedRequest, { kind: 'walkForward' }>;

/** Em quantas partes dividir: deixa um núcleo livre para a tela. */
export function partsFor(draws: number, cores: number): number {
  return draws < PARALLEL_MIN_DRAWS ? 1 : Math.min(MAX_PARTS, Math.max(1, cores - 1));
}

/**
 * Os testes de aleatoriedade com a validação por períodos dividida em `parts`.
 * Se alguma parte falhar, refaz tudo aqui mesmo, sem dividir.
 */
export async function fairnessInParts(
  request: FairnessRequest,
  parts: number,
  runPart: (part: WalkForwardRequest) => Promise<WalkForwardCutResult[]>,
): Promise<FairnessResult> {
  if (parts <= 1) return computeAdvanced<'fairness'>(request);
  try {
    const cuts = await Promise.all(
      Array.from({ length: parts }, (_, index) =>
        runPart({ ...request, kind: 'walkForward', part: { index, count: parts } })),
    );
    return fairnessResult(request, cuts.flat().sort((a, b) => a.cutoff.localeCompare(b.cutoff)));
  } catch {
    return computeAdvanced<'fairness'>(request);
  }
}

/**
 * Calcula uma parte em outro worker deste mesmo arquivo. Eles nascem dentro
 * deste, então cancelar na tela encerra todos.
 */
async function runInOwnWorker(part: WalkForwardRequest): Promise<WalkForwardCutResult[]> {
  const worker = new Worker(self.location.href);
  try {
    return await ask<'walkForward'>(worker, part);
  } finally {
    worker.terminate();
  }
}

/** Um pedido por vez para um worker filho. */
function ask<K extends DirectKind>(
  worker: Worker,
  request: Extract<DirectRequest, { kind: K }>,
): Promise<AdvancedResults[K]> {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<AdvancedResponse>) => {
      if (!data.ok) reject(new Error(data.message));
      else if ('value' in data) resolve(data.value as AdvancedResults[K]);
    };
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(request);
  });
}

/** Quantos workers filhos abrir. O Safari antigo não cria um worker dentro de outro. */
function childWorkers(draws: number): number {
  return typeof Worker === 'undefined' ? 0 : partsFor(draws, navigator.hardwareConcurrency || 1);
}

type NullTestRequest = Extract<AdvancedRequest, { kind: 'nullTest' }>;

/** O teste contra o acaso dividido entre workers filhos e, quando houver, a placa de vídeo. */
async function nullTestInWorkers(
  { lottery, draws, seed }: NullTestRequest,
  onProgress: (progress: NullTestProgress) => void,
): Promise<AdvancedResults['nullTest']> {
  const plan = planNullTest(lottery, draws, seed);
  const adapter = await requestNullTestAdapter();
  const { totals, execution } = await runReplicateQueue({
    problem: plan.problem,
    cpu: openCpuEngines(plan.problem, childWorkers(draws.length)),
    gpu: adapter === null ? Promise.resolve(null) : createGpuEngine(adapter, plan.problem),
    gpuAvailable: adapter !== null,
    onProgress,
  });
  return { ...summarizeNullTest(plan, totals), execution };
}

/** Workers que ficam abertos entre os pedidos. Sem nenhum, a fila calcula nesta thread. */
function openCpuEngines(problem: KernelProblem, count: number): ReplicateEngine[] {
  const engines: ReplicateEngine[] = [];
  try {
    while (engines.length < count) {
      const worker = new Worker(self.location.href);
      engines.push({
        kind: 'cpu',
        run: (first, size) => ask<'nullTestPart'>(worker, { kind: 'nullTestPart', problem, first, count: size }),
        close: () => worker.terminate(),
      });
    }
  } catch {
    // Segue com os que abriram.
  }
  return engines;
}

/** Deixa passar no máximo uma mensagem por `PROGRESS_INTERVAL_MS`. */
function throttledProgress(): (progress: NullTestProgress) => void {
  let last = -Infinity;
  return (progress) => {
    const now = performance.now();
    if (now - last < PROGRESS_INTERVAL_MS) return;
    last = now;
    self.postMessage({ ok: true, progress } satisfies AdvancedResponse);
  };
}

function respond(request: AdvancedRequest): AdvancedResults[AdvancedKind] | Promise<AdvancedResults[AdvancedKind]> {
  switch (request.kind) {
    case 'fairness':
      return fairnessInParts(request, childWorkers(request.draws.length), runInOwnWorker);
    case 'nullTest':
      return nullTestInWorkers(request, throttledProgress());
    default:
      return computeAdvanced(request);
  }
}

// Só registra o listener dentro de um worker de verdade; o teste importa o módulo no Node.
if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = async ({ data: request }: MessageEvent<AdvancedRequest>) => {
    let response: AdvancedResponse;
    try {
      response = { ok: true, value: await respond(request) };
    } catch (error) {
      response = { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
    self.postMessage(response);
  };
}
