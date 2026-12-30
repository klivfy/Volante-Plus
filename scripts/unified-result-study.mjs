#!/usr/bin/env node
/**
 * Estudo pré-registrado do resultado único do backtesting
 * (docs/estudos/resultado-unico/protocolo.md).
 *
 *   node scripts/unified-result-study.mjs --controls   # controles exigidos, só sintético
 *   node scripts/unified-result-study.mjs --synthetic  # percurso do estudo, só sintético
 *   node scripts/unified-result-study.mjs              # o estudo, sobre o histórico real
 *
 * O cálculo vem de web/src/engine/unifiedResult.ts, empacotado com o esbuild do
 * web/ como em null-test-study.mjs, e é repartido entre worker_threads. Os modos
 * --controls e --synthetic não leem web/src/data/history.
 *
 * Código de saída: 0 = concluído; 1 = controle reprovado ou estudo recusado; 2 = erro de ambiente.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), '..');
const webDir = path.join(repoRoot, 'web');
const studyDir = path.join(repoRoot, 'docs', 'estudos', 'resultado-unico');
const protocolFile = path.join(studyDir, 'protocolo.md');
const controlsFile = path.join(studyDir, 'controles.json');
const resultsFile = path.join(studyDir, 'resultados.json');

/** Tamanhos do protocolo. `yearAgo` é o `c` do corte "Há 1 ano". */
const LOTTERIES = [
  { key: 'MEGA_SENA', name: 'Mega-Sena', file: 'megasena.json', size: 3099, yearAgo: 2954 },
  { key: 'MAIS_MILIONARIA', name: '+Milionária', file: 'maismilionaria.json', size: 417, yearAgo: 315 },
  { key: 'QUINA', name: 'Quina', file: 'quina.json', size: 7192, yearAgo: 6915 },
];

/** Históricos por modalidade e corte, e limites da seção "Controles exigidos". */
const CONTROLS = {
  negative: 10_000,
  positive: 1_000,
  maxNegativeUnified: 0.06,
  maxNegativeSignal: 0.05,
  minDetection: 0.8,
};
/** O limite de 5% dividido entre as três modalidades. */
const STUDY_ALPHA = 0.0167;

const sha256 = (content) => createHash('sha256').update(content).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim();
const relative = (file) => path.relative(repoRoot, file);
const percent = (rate) => `${(rate * 100).toFixed(2)}%`;

class Refusal extends Error {}

/** Empacota o motor e devolve o SHA-256 só dos arquivos que entraram no pacote. */
async function buildEngine(outfile) {
  let esbuild;
  try {
    esbuild = createRequire(path.join(webDir, 'package.json'))('esbuild');
  } catch {
    throw new Error('esbuild não encontrado. Rode `npm ci` dentro de web/ e tente de novo.');
  }
  const modules = ['./types/domain', './engine/unifiedResult', './engine/statUtils'];
  const { metafile } = await esbuild.build({
    absWorkingDir: repoRoot,
    stdin: {
      contents: modules.map((module) => `export * from '${module}';`).join('\n'),
      resolveDir: path.join(webDir, 'src'),
      loader: 'ts',
    },
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    logLevel: 'warning',
    metafile: true,
  });
  const inputs = Object.keys(metafile.inputs).filter((input) => input !== '<stdin>').sort();
  if (inputs.some((input) => input.includes('data/history'))) {
    throw new Error('O pacote do motor não pode conter o histórico real');
  }
  return sha256(inputs.map((input) => `${input} ${sha256(fs.readFileSync(path.join(repoRoot, input)))}\n`).join(''));
}

/* Tarefas executadas nos workers: medidas dos históricos `from` a `to`. */
const TASKS = ['honestMeasures', 'reachMeasures', 'honestControlMeasures', 'deviatedControlMeasures'];

function createPool(bundle) {
  const workers = Array.from({ length: os.availableParallelism() }, () =>
    new Worker(scriptPath, { workerData: { bundle } }));
  /** Resultados na ordem dos pedidos, qualquer que seja a ordem de chegada. */
  const run = (inputs) => new Promise((resolve, reject) => {
    const results = new Array(inputs.length);
    let next = 0;
    let done = 0;
    const give = (worker) => {
      if (next >= inputs.length) return;
      const index = next++;
      worker.once('message', (result) => {
        worker.off('error', reject);
        results[index] = result;
        if (++done === inputs.length) resolve(results);
        else give(worker);
      });
      worker.once('error', reject);
      worker.postMessage(inputs[index]);
    };
    workers.forEach(give);
  });
  return { run, close: () => Promise.all(workers.map((worker) => worker.terminate())) };
}

/** Medidas dos históricos 1 a `total`, calculadas em partes e juntadas em ordem. */
async function measuresOf(pool, task, problem, total) {
  const step = 250;
  const parts = await pool.run(Array.from({ length: Math.ceil(total / step) }, (_, i) =>
    ({ task, problem, from: i * step + 1, to: Math.min(total, (i + 1) * step) })));
  const joined = new Float64Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

async function runControlCase(engine, pool, lottery, contests, training) {
  const problem = engine.unifiedProblem(lottery, contests, training);
  const stride = engine.unifiedMeasures(lottery).length;
  const prepared = engine.preparePool(lottery,
    await measuresOf(pool, 'honestMeasures', problem, engine.UNIFIED_RESULT_PROTOCOL.replicates));

  const count = async (task, total) => {
    const values = await measuresOf(pool, task, problem, total);
    let unified = 0;
    let signal = 0;
    for (let i = 0; i < total; i++) {
      const result = engine.evaluateMeasures(prepared, values.subarray(i * stride, (i + 1) * stride));
      if (result.unified <= engine.UNIFIED_RESULT_PROTOCOL.alpha) unified++;
      if (result.reading === 'sinal-no-passado') signal++;
    }
    return { unified, signal };
  };
  /** `approved` é nulo quando o item só é informado. */
  const item = (hits, total, criterion, approved) => ({
    contagem: hits,
    historicos: total,
    taxa: hits / total,
    wilson95: engine.wilsonInterval95(hits, total),
    criterio: criterion,
    aprovado: approved === null ? null : approved(hits / total),
  });

  const honest = await count('honestControlMeasures', CONTROLS.negative);
  const deviated = await count('deviatedControlMeasures', CONTROLS.positive);
  const atMost = (limit) => (rate) => rate <= limit;
  const atLeast = (limit) => (rate) => rate >= limit;
  const informed = lottery === engine.Lottery.MAIS_MILIONARIA;
  const itens = {
    negativoResultadoUnico: item(honest.unified, CONTROLS.negative,
      `taxa até ${percent(CONTROLS.maxNegativeUnified)}`, atMost(CONTROLS.maxNegativeUnified)),
    negativoSinalNoPassado: item(honest.signal, CONTROLS.negative,
      `taxa até ${percent(CONTROLS.maxNegativeSignal)}`, atMost(CONTROLS.maxNegativeSignal)),
    positivoResultadoUnico: item(deviated.unified, CONTROLS.positive,
      `ao menos ${percent(CONTROLS.minDetection)}`, atLeast(CONTROLS.minDetection)),
    positivoSinalNoPassado: item(deviated.signal, CONTROLS.positive,
      informed ? 'só informado' : `ao menos ${percent(CONTROLS.minDetection)}`,
      informed ? null : atLeast(CONTROLS.minDetection)),
  };
  return { concursos: contests, treino: training, itens,
    aprovado: Object.values(itens).every((i) => i.aprovado !== false) };
}

async function runControls(engine, pool, engineHash) {
  const modalidades = {};
  for (const { key, name, size, yearAgo } of LOTTERIES) {
    const cuts = { 'Máximo possível': engine.UNIFIED_RESULT_PROTOCOL.minTraining, 'Há 1 ano': yearAgo };
    modalidades[name] = {};
    for (const [cut, training] of Object.entries(cuts)) {
      const result = await runControlCase(engine, pool, engine.Lottery[key], size, training);
      modalidades[name][cut] = result;
      const i = result.itens;
      console.log(`${name}, ${cut} (c=${training}): negativo ${percent(i.negativoResultadoUnico.taxa)}, `
        + `sinal ${percent(i.negativoSinalNoPassado.taxa)}, detecção ${percent(i.positivoResultadoUnico.taxa)}, `
        + `detecção do sinal ${percent(i.positivoSinalNoPassado.taxa)}: ${result.aprovado ? 'aprovado' : 'REPROVADO'}`);
    }
  }
  const aprovado = Object.values(modalidades).every((cuts) => Object.values(cuts).every((c) => c.aprovado));
  fs.writeFileSync(controlsFile, `${JSON.stringify({
    versao: engine.UNIFIED_RESULT_PROTOCOL.version,
    semente: engine.UNIFIED_RESULT_PROTOCOL.seed,
    grupoHonesto: engine.UNIFIED_RESULT_PROTOCOL.replicates,
    aprovado,
    git: git('rev-parse', 'HEAD'),
    motorSha256: engineHash,
    modalidades,
    geradoEm: new Date().toISOString(),
  }, null, 2)}\n`);
  console.log(`${aprovado ? 'APROVADO' : 'REPROVADO'}: ${relative(controlsFile)}`);
  if (!aprovado) process.exitCode = 1;
}

/** Commitado e sem alteração desde então. */
const isCommitted = (file) =>
  git('ls-files', '--', relative(file)) !== '' && git('status', '--porcelain', '--', relative(file)) === '';

/** Tudo o que impede o estudo real, menos os hashes dos históricos, conferidos na leitura. */
function refusals(engineHash) {
  const reasons = [];
  if (!isCommitted(protocolFile)) reasons.push('o protocolo não está commitado sem alteração');
  if (!fs.existsSync(controlsFile)) {
    reasons.push('controles.json não existe (rode --controls)');
  } else {
    if (!isCommitted(controlsFile)) reasons.push('controles.json não está commitado sem alteração');
    const controls = JSON.parse(fs.readFileSync(controlsFile, 'utf8'));
    if (controls.aprovado !== true) reasons.push('os controles reprovaram');
    if (controls.motorSha256 !== engineHash) reasons.push('o motor mudou depois dos controles (rode --controls)');
  }
  if (fs.existsSync(resultsFile)) reasons.push('resultados.json já existe: o estudo roda uma única vez');
  return reasons;
}

/**
 * Histórico embutido, só usado no estudo real. Os três hashes são conferidos
 * antes de interpretar as dezenas de qualquer um.
 */
function realHistories(engine) {
  const protocol = fs.readFileSync(protocolFile, 'utf8');
  const files = LOTTERIES.map((entry) => {
    const content = fs.readFileSync(path.join(webDir, 'src', 'data', 'history', entry.file));
    const hash = sha256(content);
    const row = protocol.split('\n').find((line) => line.startsWith(`| ${entry.name} |`));
    if (hash !== row?.match(/`([0-9a-f]{64})`/)?.[1]) {
      throw new Refusal(`o SHA-256 de ${entry.file} difere do registrado no protocolo`);
    }
    return { entry, hash, content };
  });
  return files.map(({ entry, hash, content }) => {
    const lottery = engine.Lottery[entry.key];
    const draws = JSON.parse(content).map(([contestNumber, date, numbers, trevos]) =>
      ({ lottery, contestNumber, date, numbers, ...(trevos ? { trevos } : {}) }));
    return { entry, lottery, hash, draws };
  });
}

function syntheticHistories(engine) {
  return LOTTERIES.map((entry) => {
    const lottery = engine.Lottery[entry.key];
    const draws = engine.syntheticDraws(lottery, entry.size, engine.UNIFIED_RESULT_PROTOCOL.seed);
    return { entry, lottery, hash: sha256(JSON.stringify(draws)), draws };
  });
}

async function runStudy(engine, pool, engineHash, synthetic) {
  const reasons = refusals(engineHash);
  if (reasons.length > 0) {
    const text = reasons.map((reason) => `  - ${reason}`).join('\n');
    if (!synthetic) throw new Refusal(`\n${text}`);
    console.log(`No estudo real, a execução seria recusada:\n${text}`);
  }
  const inputs = synthetic ? syntheticHistories(engine) : realHistories(engine);

  const modalidades = {};
  for (const { entry, lottery, hash, draws } of inputs) {
    const dates = draws.map((draw) => draw.date).sort();
    const cutoffDate = dates[engine.UNIFIED_RESULT_PROTOCOL.minTraining - 1];
    const planning = engine.planUnifiedResult({ lottery, draws, cutoffDate });
    if (!planning.ok) throw new Error(`${entry.name}: histórico recusado pelo motor (${planning.reason})`);
    const { plan } = planning;
    const honest = await measuresOf(pool, 'honestMeasures', plan, plan.replicates);
    const reach = await measuresOf(pool, 'reachMeasures', plan, plan.reachReplicates);
    const result = engine.combineUnifiedResult(plan, honest, reach);
    const passed = result.unified <= STUDY_ALPHA;
    modalidades[entry.name] = { sha256: hash, limite: STUDY_ALPHA, passaDoLimite: passed, resultado: result };
    console.log(`${entry.name}: resultado único ${result.unified.toFixed(4)}, direção ${result.direction.toFixed(4)}, `
      + `${result.reading}, ${passed ? 'passa' : 'não passa'} do limite de ${percent(STUDY_ALPHA)}`);
  }

  const conteudo = {
    sintetico: synthetic,
    versao: engine.UNIFIED_RESULT_PROTOCOL.version,
    git: git('rev-parse', 'HEAD'),
    motorSha256: engineHash,
    semente: engine.UNIFIED_RESULT_PROTOCOL.seed,
    modalidades,
  };
  const file = synthetic
    ? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'volante-estudo-')), 'resultados.json')
    : resultsFile;
  // 'wx' falha se o arquivo já existir.
  fs.writeFileSync(file, `${JSON.stringify({
    conteudo,
    conteudoSha256: sha256(JSON.stringify(conteudo)),
    geradoEm: new Date().toISOString(),
  }, null, 2)}\n`, { flag: 'wx' });
  console.log(file);
}

async function main(args) {
  const [mode, ...rest] = args;
  if (rest.length > 0 || ![undefined, '--controls', '--synthetic'].includes(mode)) {
    throw new Error('Uso: node scripts/unified-result-study.mjs [--controls | --synthetic]');
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'volante-motor-'));
  const bundle = path.join(tmp, 'motor.mjs');
  let pool;
  try {
    const engineHash = await buildEngine(bundle);
    const engine = await import(pathToFileURL(bundle).href);
    pool = createPool(bundle);
    if (mode === '--controls') await runControls(engine, pool, engineHash);
    else await runStudy(engine, pool, engineHash, mode === '--synthetic');
  } finally {
    await pool?.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (isMainThread) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Refusal ? `Estudo recusado: ${error.message}` : error.message);
    process.exitCode = error instanceof Refusal ? 1 : 2;
  });
} else {
  const engine = await import(pathToFileURL(workerData.bundle).href);
  parentPort.on('message', ({ task, problem, from, to }) => {
    if (!TASKS.includes(task)) throw new Error(`Tarefa desconhecida: ${task}`);
    parentPort.postMessage(engine[task](problem, from, to));
  });
}
