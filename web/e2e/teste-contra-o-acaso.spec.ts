import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, Page, test } from '@playwright/test';
import { build } from 'esbuild';
import { honestHistory } from '../src/engine/calibration/honestHistory';
import { runNullTest } from '../src/engine/nullTest';
import { Lottery } from '../src/types/domain';
import { type AdvancedResponse, type AdvancedResults, partsFor } from '../src/workers/advanced.worker';
import { type NullTestProgress, PACE } from '../src/workers/nullTestQueue';

/**
 * Teste contra o acaso: a GPU devolve os mesmos inteiros que a CPU, e o worker
 * publicado chega ao mesmo resultado com e sem ela. Contrato em
 * `docs/calculo-gpu.md`, seção 10.
 *
 * O adaptador é por software. O código testado é o de `src/`, empacotado aqui
 * e servido só dentro do teste: nada é exposto no aplicativo.
 * Só históricos sintéticos, nunca o embutido.
 */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
test.use({
  serviceWorkers: 'block',
  launchOptions: {
    args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'],
    ...(executablePath ? { executablePath } : {}),
  },
});
// Os dois disputariam os mesmos núcleos com o adaptador por software.
test.describe.configure({ mode: 'default', timeout: 180_000 });

const WEB = path.resolve(__dirname, '..');

/** Trecho de um arquivo de `src/` trocado só no pacote do teste. */
interface Replacement {
  file: string;
  from: string;
  to: string;
}

const GPU_FILE = 'workers/nullTestGpu.ts';
/** O adaptador por software pode passar do limite que desliga uma GPU de verdade. */
const NO_TIME_LIMIT: Replacement[] = [
  { file: GPU_FILE, from: 'MAX_SMALLEST_SUBMIT_MS = 200', to: 'MAX_SMALLEST_SUBMIT_MS = 60_000' },
  { file: GPU_FILE, from: 'MAX_SUBMIT_MS = 1_000', to: 'MAX_SUBMIT_MS = 60_000' },
  { file: GPU_FILE, from: 'RESPONSE_TIMEOUT_MS = 5_000', to: 'RESPONSE_TIMEOUT_MS = 60_000' },
  { file: GPU_FILE, from: 'COMPILE_TIMEOUT_MS = 15_000', to: 'COMPILE_TIMEOUT_MS = 60_000' },
];
const SMALLEST_SUBMITS: Replacement = {
  file: GPU_FILE, from: 'MAX_UNITS = 65_535 * WORKGROUP_SIZE', to: 'MAX_UNITS = WORKGROUP_SIZE',
};
const WITHOUT_CARRY: Replacement = {
  file: 'engine/integerKernelWgsl.ts', from: ' + (middle >> 16u);', to: ';',
};

interface ParityCase {
  lottery: Lottery;
  games: number;
  weights: 'medidos' | 'iguais';
  first: number;
  count: number;
}

interface ParityResult {
  gpu: number[];
  cpu: number[];
  submits: number;
}

const HARNESS = `
  import { analyzeBacktest } from './engine/backtestAnalyzer';
  import { honestHistory } from './engine/calibration/honestHistory';
  import { buildKernelProblem, runReplicates } from './engine/integerKernel';
  import { createSeededRandom } from './engine/random';
  import { createGpuEngine, requestNullTestAdapter } from './workers/nullTestGpu';

  let submits = 0;
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (...args) { submits++; return submit.apply(this, args); };

  window.adapters = async () => ({
    production: (await requestNullTestAdapter()) !== null,
    software: (await requestNullTestAdapter({ allowSoftware: true })) !== null,
  });
  window.parity = async ({ lottery, games, weights, first, count }) => {
    const history = honestHistory(lottery, 733, 20261230);
    const problem = buildKernelProblem({
      lottery,
      performances: weights === 'iguais'
        ? analyzeBacktest([], lottery)
        : analyzeBacktest(history.slice(0, 600), lottery, 200, { random: createSeededRandom(1) }),
      // 133 concursos: o último bloco fica incompleto.
      validationDraws: history.slice(600),
      gamesPerContest: games,
      seed: 20261230,
    });
    const engine = await createGpuEngine(await requestNullTestAdapter({ allowSoftware: true }), problem);
    try {
      submits = 0;
      const gpu = await engine.run(first, count);
      const batchSubmits = submits;
      // O segundo lote prova que os totais do primeiro foram zerados.
      const again = await engine.run(first, count);
      if (again.join() !== gpu.join()) throw new Error('O mesmo lote deu totais diferentes');
      return { gpu: [...gpu], cpu: [...runReplicates(problem, first, count)], submits: batchSubmits };
    } finally {
      engine.close();
    }
  };
`;

async function bundle(replacements: Replacement[]): Promise<string> {
  const pending = new Set(replacements);
  const result = await build({
    stdin: { contents: HARNESS, resolveDir: path.join(WEB, 'src'), loader: 'ts' },
    bundle: true,
    write: false,
    format: 'iife',
    plugins: [{
      name: 'trechos-trocados',
      setup({ onLoad }) {
        onLoad({ filter: /[\\/]src[\\/].*\.ts$/ }, ({ path: file }) => {
          let contents = readFileSync(file, 'utf8');
          for (const replacement of replacements) {
            if (path.relative(path.join(WEB, 'src'), file).replaceAll('\\', '/') !== replacement.file) continue;
            if (contents.split(replacement.from).length !== 2) continue;
            contents = contents.replace(replacement.from, () => replacement.to);
            pending.delete(replacement);
          }
          return { contents, loader: 'ts' };
        });
      },
    }],
  });
  expect([...pending], 'trechos que não foram encontrados uma única vez').toEqual([]);
  return result.outputFiles[0].text;
}

const STATIC = '/_next/static/';
const WORKER = '/worker.js';
/** O worker recusa adaptador por software. Aqui ele é apresentado como uma GPU comum. */
const DISGUISE = 'Object.defineProperty(GPUAdapterInfo.prototype, "isFallbackAdapter", { get: () => false });';

let workerRequests = 0;
/**
 * Uma página vazia, os arquivos do build e o worker publicado, com `?gpu`
 * para aceitar o adaptador por software.
 *
 * WHY não `page.route`: ele não alcança os pedidos dos workers filhos, que
 * falhariam sem aviso e deixariam todo o cálculo no coordenador.
 */
const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  response.setHeader('cache-control', 'no-store');
  if (url.pathname === '/') {
    response.setHeader('content-type', 'text/html');
    response.end('<!doctype html><title>teste</title>');
  } else if (url.pathname === WORKER) {
    workerRequests++;
    response.setHeader('content-type', 'text/javascript');
    response.end(`${url.search === '?gpu' ? DISGUISE : ''} importScripts(${JSON.stringify(compiledWorker())});`);
  } else if (compiledFiles().includes(url.pathname)) {
    response.setHeader('content-type', 'text/javascript');
    response.end(readCompiled(url.pathname));
  } else {
    response.writeHead(404).end();
  }
});
test.beforeAll(() => new Promise<void>((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
}));
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

/** 127.0.0.1 é um contexto seguro, condição do WebGPU. */
async function openBlank(page: Page): Promise<void> {
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
}

const compiledFiles = (): string[] =>
  readdirSync(path.join(WEB, '.next', 'static'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.js'))
    .map((file) => STATIC + file.replaceAll('\\', '/'));
const readCompiled = (url: string): string =>
  readFileSync(path.join(WEB, '.next', 'static', url.slice(STATIC.length)), 'utf8');

/** O arquivo publicado do worker da Análise Avançada (`npm run build`). */
function compiledWorker(): string {
  const files = compiledFiles().filter((file) => readCompiled(file).includes('nullTestPart'));
  if (files.length !== 1) throw new Error(`Worker não encontrado no build: ${files.join(', ') || 'nenhum arquivo'}`);
  return files[0];
}

async function openHarness(page: Page, replacements: Replacement[] = []): Promise<void> {
  await openBlank(page);
  await page.addScriptTag({ content: await bundle([...NO_TIME_LIMIT, ...replacements]) });
}

const parity = (page: Page, input: ParityCase): Promise<ParityResult> =>
  page.evaluate((value) => (window as unknown as { parity(v: ParityCase): Promise<ParityResult> }).parity(value), input);

const CASES: ParityCase[] = [Lottery.MEGA_SENA, Lottery.QUINA].flatMap((lottery) =>
  [2, 5, 8].flatMap((games) =>
    (['medidos', 'iguais'] as const).map((weights) => ({
      lottery, games, weights, first: games === 5 ? 19_990 : games === 8 ? 37 : 0, count: 10,
    }))));

test('o adaptador por software só é aceito quando o teste pede', async ({ page }) => {
  await openHarness(page);
  expect(await page.evaluate(() =>
    (window as unknown as { adapters(): Promise<unknown> }).adapters())).toEqual({ production: false, software: true });
});

test('CPU e GPU devolvem os mesmos inteiros', async ({ page }) => {
  await openHarness(page);
  for (const input of CASES) {
    const { gpu, cpu } = await parity(page, input);
    expect(cpu).toHaveLength(50);
    expect(gpu, JSON.stringify(input)).toEqual(cpu);
  }
});

test('a comparação reprova quando falta o vai-um da multiplicação', async ({ page }) => {
  await openHarness(page, [WITHOUT_CARRY]);
  for (const input of CASES.filter(({ weights }) => weights === 'medidos')) {
    const { gpu, cpu } = await parity(page, input);
    expect(gpu, JSON.stringify(input)).not.toEqual(cpu);
  }
});

test('o tamanho dos envios não muda os totais', async ({ page }) => {
  const input: ParityCase = { lottery: Lottery.QUINA, games: 5, weights: 'medidos', first: 1, count: 64 };
  await openHarness(page);
  const adaptive = await parity(page, input);
  await openHarness(page, [SMALLEST_SUBMITS]);
  const smallest = await parity(page, input);

  expect(adaptive.gpu).toEqual(adaptive.cpu);
  expect(smallest.gpu).toEqual(adaptive.gpu);
  // 64 repetições × 34 blocos, em envios de 64 unidades.
  expect(smallest.submits).toBe(34);
  expect(adaptive.submits).toBeLessThan(smallest.submits);
});

async function runCompiledWorker(page: Page, lottery: Lottery, contests: number, acceptSoftware: boolean) {
  await openBlank(page);
  workerRequests = 0;
  const draws = honestHistory(lottery, contests, 20261230);
  const output = await page.evaluate(({ url, request }) => new Promise<{
    value: AdvancedResults['nullTest']; progress: NullTestProgress[]; milliseconds: number;
  }>((resolve, reject) => {
    const progress: NullTestProgress[] = [];
    const start = performance.now();
    const instance = new Worker(url);
    instance.onerror = (event) => reject(new Error(event.message));
    instance.onmessage = ({ data }: MessageEvent<AdvancedResponse>) => {
      if (!data.ok) reject(new Error(data.message));
      else if ('progress' in data) progress.push(data.progress);
      else {
        instance.terminate();
        resolve({
          value: data.value as AdvancedResults['nullTest'], progress, milliseconds: performance.now() - start,
        });
      }
    };
    instance.postMessage(request);
  }), { url: WORKER + (acceptSoftware ? '?gpu' : ''), request: { kind: 'nullTest', lottery, draws } });

  const { execution: { milliseconds, ...execution }, ...result } = output.value;
  // O limite de tempo só não vale para o mínimo de repetições.
  if (result.replicates > PACE.steps[0]) expect(milliseconds).toBeLessThan(PACE.limitMs + 30_000);
  test.info().annotations.push({
    type: 'medição', description: `${JSON.stringify(execution)}, ${result.replicates} em ${output.milliseconds.toFixed(0)} ms`,
  });
  // O coordenador e um filho por parte.
  expect(workerRequests).toBe(1 + partsFor(contests, await page.evaluate(() => navigator.hardwareConcurrency)));
  expect(result).toEqual(runNullTest(lottery, draws, { replicates: result.replicates }));
  expect(output.progress.length).toBeGreaterThan(0);
  expect(output.progress.length).toBeLessThanOrEqual(output.milliseconds / 250 + 1);
  return { result, execution, progress: output.progress };
}

test('worker publicado, sem GPU: repetições iguais às de uma thread', async ({ page }) => {
  // Com 1.000 concursos o trabalho se divide entre os núcleos.
  const { result, execution } = await runCompiledWorker(page, Lottery.QUINA, 1000, false);
  expect(result.replicates).toBeGreaterThanOrEqual(PACE.steps[0]);
  expect(execution).toEqual({ gpuAvailable: false, gpuReplicates: 0, gpuStopped: null });
});

test('worker publicado, com GPU: o resultado é o da CPU com as mesmas repetições', async ({ page }) => {
  const { result, execution, progress } = await runCompiledWorker(page, Lottery.MEGA_SENA, 400, true);
  expect(execution.gpuAvailable).toBe(true);
  expect(execution.gpuReplicates).toBeGreaterThan(0);
  expect(progress.some(({ gpu }) => gpu)).toBe(true);
  // Só a lentidão do adaptador por software pode encurtar a execução.
  if (execution.gpuStopped !== null) expect(execution.gpuStopped).toBe('lenta');
  expect(result.replicates).toBeGreaterThanOrEqual(PACE.steps[0]);
});
