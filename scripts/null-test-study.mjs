#!/usr/bin/env node
/**
 * Estudo pré-registrado do teste contra o acaso
 * (docs/estudos/teste-contra-o-acaso/protocolo.md e docs/calculo-gpu.md).
 *
 *   node scripts/null-test-study.mjs --controls   # três testes exigidos, só sintético
 *   node scripts/null-test-study.mjs --synthetic  # percurso do estudo, só sintético
 *   node scripts/null-test-study.mjs              # o estudo, sobre o histórico real
 *
 * O cálculo vem de web/src/engine, empacotado com o esbuild do web/ como em
 * audit-report.mjs, e é repartido entre worker_threads, só na CPU. Os modos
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
const studyDir = path.join(repoRoot, 'docs', 'estudos', 'teste-contra-o-acaso');
const protocolFile = path.join(studyDir, 'protocolo.md');
const controlsFile = path.join(studyDir, 'controles.json');
const ENGINE = 'web/src/engine';

/** Tamanho atual de cada histórico, conforme o protocolo. */
const LOTTERIES = [
  { key: 'MEGA_SENA', name: 'Mega-Sena', file: 'megasena.json', size: 3099 },
  { key: 'QUINA', name: 'Quina', file: 'quina.json', size: 7192 },
];

const sha256 = (content) => createHash('sha256').update(content).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim();

/** Identifica o conteúdo do motor em disco: o mesmo antes e depois de um commit. */
function engineSha256() {
  const root = path.join(repoRoot, ENGINE);
  const files = fs.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
  return sha256(files.map((file) => `${file} ${sha256(fs.readFileSync(path.join(root, file)))}\n`).join(''));
}

async function buildEngine(outfile) {
  let esbuild;
  try {
    esbuild = createRequire(path.join(webDir, 'package.json'))('esbuild');
  } catch {
    throw new Error('esbuild não encontrado. Rode `npm ci` dentro de web/ e tente de novo.');
  }
  const modules = [
    './types/domain', './engine/nullTest', './engine/integerKernel', './engine/backtestAnalyzer',
    './engine/batchOdds', './engine/hypergeometric', './engine/prizeRules', './engine/statUtils',
    './engine/calibration/honestHistory', './engine/__tests__/fixtures',
  ];
  const { metafile } = await esbuild.build({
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
  if (Object.keys(metafile.inputs).some((input) => input.includes('data/history'))) {
    throw new Error('O pacote do motor não pode conter o histórico real');
  }
}

/* Tarefas executadas nos workers. */
const TASKS = {
  replicates: (engine, { problem, first, count }) => engine.runReplicates(problem, first, count),
  /** Teste 2: alarmes em históricos honestos. */
  negative: (engine, { lottery, first, count }) => {
    let alarms = 0;
    for (let i = first; i < first + count; i++) {
      const draws = engine.honestHistory(lottery, 400, engine.NULL_TEST.seed + i);
      if (engine.runNullTest(lottery, draws, { replicates: 39 }).verdict !== 'consistente-com-o-acaso') alarms++;
    }
    return alarms;
  },
  /** Teste 3: veredito em um histórico com as dezenas 1 a 6 favorecidas. */
  positive: (engine, { lottery, size, index }) => {
    const draws = engine.generateBiasedHistory(lottery, size, engine.NULL_TEST.seed + index, 3);
    return engine.runNullTest(lottery, draws, { replicates: 199 }).verdict;
  },
};

function createPool(bundle) {
  const workers = Array.from({ length: os.availableParallelism() }, () =>
    new Worker(scriptPath, { workerData: { bundle } }));
  /** Resultados na ordem dos pedidos, qualquer que seja a ordem de chegada. */
  const run = (task, inputs) => new Promise((resolve, reject) => {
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
      worker.postMessage({ task, input: inputs[index] });
    };
    workers.forEach(give);
  });
  return { run, size: workers.length, close: () => Promise.all(workers.map((worker) => worker.terminate())) };
}

const ranges = (total, step) =>
  Array.from({ length: Math.ceil(total / step) }, (_, i) => ({ first: i * step, count: Math.min(step, total - i * step) }));

/** Teste 1: totais com pesos iguais contra o valor e a variância exatos. */
async function exactChance(engine, pool, lottery, variant) {
  const [contests, replicates] = variant === 'A' ? [200, 500] : [100_000, 1];
  const published = engine.buildKernelProblem({
    lottery,
    performances: engine.analyzeBacktest([], lottery),
    validationDraws: engine.honestHistory(lottery, contests, engine.NULL_TEST.seed + 1),
    gamesPerContest: engine.NULL_TEST.gamesPerContest,
    seed: engine.NULL_TEST.seed,
  });
  const problem = variant === 'A' ? { ...published, popularity: new Int32Array(published.universe) } : published;
  const parts = await pool.run('replicates', ranges(replicates, 25).map((range) => ({ problem, ...range })));
  const sums = [0, 0, 0];
  for (const totals of parts) {
    totals.forEach((value, index) => {
      if (index % engine.RESULT_WORDS < 3) sums[index % engine.RESULT_WORDS] += value;
    });
  }

  const { numberUniverse: N, numbersPerBet: K } = engine.lotteryRules(lottery);
  const games = problem.games;
  const covered = games * K;
  const pBet = engine.singleBetAnyPrizeProbability(lottery);
  const anyPrize = (count) => engine.batchAnyPrizeProbability(
    lottery,
    Array.from({ length: count }, (_, g) => Array.from({ length: K }, (_, i) => g * K + i + 1)),
  );
  // P(dois jogos disjuntos premiarem no mesmo concurso), por inclusão e exclusão.
  const pBoth = 2 * pBet - anyPrize(2);
  const pAny = anyPrize(games);
  const mean = [engine.expectedNumberHits(lottery) * games, games * pBet, pAny];
  const variance = [
    (covered * K * (N - K) * (N - covered)) / (N * N * (N - 1)),
    games * pBet * (1 - pBet) + games * (games - 1) * (pBoth - pBet * pBet),
    pAny * (1 - pAny),
  ];
  const n = contests * replicates;
  const measures = ['acertos', 'apostasPremiadas', 'concursosPremiados'].map((medida, i) => ({
    medida,
    total: sums[i],
    esperado: n * mean[i],
    z: (sums[i] - n * mean[i]) / Math.sqrt(n * variance[i]),
  }));
  return { caso: variant, concursos: contests, repeticoes: replicates, medidas: measures,
    aprovado: measures.every(({ z }) => Math.abs(z) <= 4) };
}

async function runControls(engine, pool) {
  const modalidades = {};
  for (const { key, name, size } of LOTTERIES) {
    const lottery = engine.Lottery[key];
    const exata = [await exactChance(engine, pool, lottery, 'A'), await exactChance(engine, pool, lottery, 'B')];
    console.log(`${name}: chance exata, maior |z| ${Math.max(...exata.flatMap((c) => c.medidas.map((m) => Math.abs(m.z)))).toFixed(2)}`);

    const histories = 2000;
    const alarmes = (await pool.run('negative', ranges(histories, 50).map((range) => ({ lottery, ...range }))))
      .reduce((sum, value) => sum + value, 0);
    const wilson = engine.wilsonInterval95(alarmes, histories);
    const negativo = { historicos: histories, concursos: 400, repeticoes: 39, alarmes,
      taxa: alarmes / histories, wilson95: wilson,
      aprovado: wilson.upper <= 0.045 && alarmes / histories >= 0.015 };
    console.log(`${name}: controle negativo, ${alarmes} alarmes em ${histories}, Wilson até ${(wilson.upper * 100).toFixed(2)}%`);

    const verdicts = await pool.run('positive', Array.from({ length: 100 }, (_, index) => ({ lottery, size, index })));
    const count = (verdict) => verdicts.filter((value) => value === verdict).length;
    const positivo = { historicos: 100, concursos: size, repeticoes: 199, peso: 3,
      acima: count('acima-do-nulo'), abaixo: count('abaixo-do-nulo'),
      aprovado: count('acima-do-nulo') >= 95 && count('abaixo-do-nulo') === 0 };
    console.log(`${name}: controle positivo, ${positivo.acima} acima e ${positivo.abaixo} abaixo em 100`);

    modalidades[name] = { chanceExata: exata, controleNegativo: negativo, controlePositivo: positivo };
  }
  const aprovado = Object.values(modalidades).every((m) =>
    m.chanceExata.every((c) => c.aprovado) && m.controleNegativo.aprovado && m.controlePositivo.aprovado);
  fs.writeFileSync(controlsFile, `${JSON.stringify({
    aprovado,
    commit: git('rev-parse', 'HEAD'),
    motorSha256: engineSha256(),
    semente: engine.NULL_TEST.seed,
    modalidades,
    geradoEm: new Date().toISOString(),
  }, null, 2)}\n`);
  console.log(`${aprovado ? 'APROVADO' : 'REPROVADO'}: ${path.relative(repoRoot, controlsFile)}`);
  if (!aprovado) process.exitCode = 1;
}

/** Tudo o que impede o estudo real, menos os hashes, conferidos na leitura. */
function refusals() {
  const reasons = [];
  if (!fs.existsSync(controlsFile)) {
    reasons.push('controles.json não existe (rode --controls)');
  } else {
    const controls = JSON.parse(fs.readFileSync(controlsFile, 'utf8'));
    if (controls.aprovado !== true) reasons.push('os controles reprovaram');
    if (controls.motorSha256 !== engineSha256()) reasons.push(`${ENGINE} mudou depois dos controles (rode --controls)`);
  }
  if (git('status', '--porcelain', '--', ENGINE) !== '') reasons.push(`há mudança não commitada em ${ENGINE}`);
  const protocol = path.relative(repoRoot, protocolFile);
  if (git('ls-files', '--', protocol) === '' || git('status', '--porcelain', '--', protocol) !== '') {
    reasons.push('o protocolo não está commitado');
  }
  return reasons;
}

/** Histórico embutido, só lido no estudo real e depois de conferido o hash do protocolo. */
function realHistory(lottery, { name, file }) {
  const content = fs.readFileSync(path.join(webDir, 'src', 'data', 'history', file));
  const hash = sha256(content);
  const registered = fs.readFileSync(protocolFile, 'utf8')
    .match(new RegExp(`^\\| ${name} \\|.*\`([0-9a-f]{64})\` \\|$`, 'm'))?.[1];
  if (hash !== registered) throw new Refusal(`o SHA-256 de ${file} difere do registrado no protocolo`);
  const draws = JSON.parse(content).map(([contestNumber, date, numbers]) => ({ lottery, contestNumber, date, numbers }));
  return { hash, draws };
}

class Refusal extends Error {}

async function runStudy(engine, pool, synthetic) {
  const reasons = refusals();
  if (reasons.length > 0) {
    const text = reasons.map((reason) => `  - ${reason}`).join('\n');
    if (!synthetic) throw new Refusal(`\n${text}`);
    console.log(`No estudo real, a execução seria recusada:\n${text}`);
  }
  // Todos os hashes são conferidos antes do primeiro cálculo.
  const inputs = LOTTERIES.map((entry) => {
    const lottery = engine.Lottery[entry.key];
    if (!synthetic) return { entry, lottery, ...realHistory(lottery, entry) };
    const draws = engine.honestHistory(lottery, entry.size, engine.NULL_TEST.seed);
    return { entry, lottery, draws, hash: sha256(JSON.stringify(draws)) };
  });

  const replicates = engine.NULL_TEST.replicates;
  const modalidades = {};
  for (const { entry, lottery, draws, hash } of inputs) {
    const plan = engine.planNullTest(lottery, draws);
    const parts = await pool.run('replicates',
      ranges(replicates + 1, 100).map((range) => ({ problem: plan.problem, ...range })));
    const totals = new Uint32Array((replicates + 1) * engine.RESULT_WORDS);
    let offset = 0;
    for (const part of parts) {
      totals.set(part, offset);
      offset += part.length;
    }
    const result = engine.summarizeNullTest(plan, totals);
    const bets = plan.problem.contests * plan.problem.games;
    const prized = engine.wilsonInterval95(Math.round(result.prizePValue * (replicates + 1)) - 1, replicates);
    const contests = [...draws].sort((a, b) => a.contestNumber - b.contestNumber);
    const period = (slice) => ({
      concursos: slice.length,
      primeiro: slice[0].contestNumber,
      ultimo: slice.at(-1).contestNumber,
      de: slice[0].date,
      ate: slice.at(-1).date,
    });
    modalidades[entry.name] = {
      sha256: hash,
      corte: plan.cutoffDate,
      treino: period(contests.slice(0, plan.trainingDraws)),
      validacao: period(contests.slice(plan.trainingDraws)),
      apostas: bets,
      observado: { acertos: totals[0], apostasPremiadas: totals[1], concursosPremiados: totals[2] },
      permutadas: {
        acertosPorJogo: result.nullMeanHits,
        taxaDePremiadas: result.nullPrizeRate,
      },
      resultado: result,
      margemPremiadas: prized,
      noLimite: result.pValueInterval.lower <= result.alpha && result.alpha <= result.pValueInterval.upper,
    };
    console.log(`${entry.name}: p = ${result.pValue.toFixed(5)}, ${result.verdict}`);
  }

  const conteudo = {
    sintetico: synthetic,
    commit: git('rev-parse', 'HEAD'),
    motorSha256: engineSha256(),
    semente: engine.NULL_TEST.seed,
    repeticoes: replicates,
    modalidades,
  };
  const dir = synthetic ? fs.mkdtempSync(path.join(os.tmpdir(), 'volante-estudo-')) : studyDir;
  const file = path.join(dir, 'resultados.json');
  fs.writeFileSync(file, `${JSON.stringify({
    conteudo,
    conteudoSha256: sha256(JSON.stringify(conteudo)),
    geradoEm: new Date().toISOString(),
  }, null, 2)}\n`);
  console.log(file);
}

async function main(args) {
  const [mode, ...rest] = args;
  if (rest.length > 0 || ![undefined, '--controls', '--synthetic'].includes(mode)) {
    throw new Error('Uso: node scripts/null-test-study.mjs [--controls | --synthetic]');
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'volante-motor-'));
  const bundle = path.join(tmp, 'motor.mjs');
  let pool;
  try {
    await buildEngine(bundle);
    const engine = await import(pathToFileURL(bundle).href);
    pool = createPool(bundle);
    if (mode === '--controls') await runControls(engine, pool);
    else await runStudy(engine, pool, mode === '--synthetic');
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
  parentPort.on('message', ({ task, input }) => parentPort.postMessage(TASKS[task](engine, input)));
}
