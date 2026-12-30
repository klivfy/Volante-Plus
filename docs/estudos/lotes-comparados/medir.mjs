// Quantos lotes comparar por geração (ver resultado.md). Só combinatória, sem histórico.
//   node docs/estudos/lotes-comparados/medir.mjs            # cerca de 1 minuto em 4 núcleos
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '../../../web');
const SIZES = [200, 500, 1_000, 2_000, 5_000, 20_000];
// Apostas por concurso: quartil inferior dos 120 concursos até 3.099 e 7.193 (arrecadação / preço).
const GAMES = { megasena: { universe: 60, size: 6, bets: 6.27e6 }, quina: { universe: 80, size: 5, bets: 2.42e6 } };

function mulberry(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** Lotes de `count` jogos disjuntos e o escore de cada jogo. */
function space(universe, size, count, score, random) {
  const deck = Int32Array.from({ length: universe }, (_, i) => i + 1);
  const swap = (i, j) => { const t = deck[i]; deck[i] = deck[j]; deck[j] = t; };
  const shuffle = (from) => { for (let i = from; i < count * size; i++) swap(i, i + Math.floor(random() * (universe - i))); };
  const game = (g) => deck.subarray(g * size, (g + 1) * size);
  const total = (from = 0) => { let s = 0; for (let g = from; g < count; g++) s += score(game(g)); return s; };
  const best = (n) => {
    let min = Infinity, kept;
    for (let i = 0; i < n; i++) { shuffle(0); const s = total(); if (s < min) { min = s; kept = deck.slice(0, count * size); } }
    return Array.from({ length: count }, (_, g) => kept.slice(g * size, (g + 1) * size));
  };
  return { deck, swap, shuffle, score, total, best, size, count };
}

/**
 * Concentração R(n): quantas vezes mais provável que no sorteio uniforme é outro
 * usuário receber um jogo meu. Um lote de escore s tem densidade n·(1 − F(s))^(n−1)
 * no melhor de n; empates dividem a densidade.
 */
function concentration(sp, n, own, sorted, random, inner) {
  own.forEach((v, i) => sp.swap(i, sp.deck.indexOf(v)));
  const base = sp.score(own);
  const rank = (s, inclusive) => {
    let a = 0, b = sorted.length;
    while (a < b) { const m = a + b >> 1; if (sorted[m] < s || inclusive && sorted[m] === s) a = m + 1; else b = m; }
    return a / sorted.length;
  };
  let sum = 0;
  for (let q = 0; q < inner; q++) {
    sp.shuffle(sp.size);
    const s = base + sp.total(1);
    const [below, upTo] = [rank(s, false), rank(s, true)];
    const mass = upTo - below;
    sum += mass > 1e-3 ? ((1 - below) ** n - (1 - upTo) ** n) / mass : n * (1 - (below + upTo) / 2) ** (n - 1);
  }
  return sum / inner;
}

function measure({ lottery, count, scores, sample, users }) {
  const { universe, size, bets } = GAMES[lottery];
  const random = mulberry(20261230 + count);
  const sp = space(universe, size, count, scores.capped, random);
  const sorted = new Float64Array(sample);
  for (let i = 0; i < sample; i++) { sp.shuffle(0); sorted[i] = sp.total(); }
  sorted.sort();
  return SIZES.map((n) => {
    const people = Math.min(users, Math.floor(6e6 / n));
    const rs = [], pe = [], pt = [];
    for (let u = 0; u < people; u++) {
      const batch = sp.best(n);
      for (const game of batch) { pe.push(scores.estimated(game)); pt.push(scores.theoretical(game)); }
      rs.push(concentration(sp, n, batch[Math.floor(random() * count)], sorted, random, 2_000));
    }
    const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
    const r = mean(rs);
    return { n, r, rError: Math.sqrt(mean(rs.map((v) => (v - r) ** 2)) / people), estimated: mean(pe), theoretical: mean(pt) };
  }).map((row, _, [base]) => ({
    lottery, count, ...row,
    // Usuários com lotes deste tamanho, no mesmo concurso, a partir dos quais a repetição anula o ganho sobre 200.
    breakEven: row === base ? null : (base.estimated - row.estimated) * bets / (count * (row.r - base.r)),
  }));
}

/** Universo pequeno: a fórmula precisa bater com a repetição contada entre pares de usuários. */
function selfCheck() {
  const random = mulberry(7);
  const weights = Array.from({ length: 13 }, () => random());
  const sp = space(12, 3, 2, (g) => g.reduce((s, v) => s + weights[v], 0), random);
  const sorted = new Float64Array(200_000).map(() => { sp.shuffle(0); return sp.total(); }).sort();
  const key = (g) => [...g].sort((a, b) => a - b).join();
  let shared = 0, r = 0; const pairs = 60_000, n = 20;
  for (let i = 0; i < pairs; i++) {
    const mine = sp.best(n)[0], other = sp.best(n);
    if (other.some((g) => key(g) === key(mine))) shared++;
    if (i < 3_000) r += concentration(sp, n, mine, sorted, random, 200) / 3_000;
  }
  const counted = shared / pairs * 220 / 2; // 220 = C(12, 3); 2 jogos por lote
  if (Math.abs(counted / r - 1) > .06) throw new Error(`fórmula ${r} contra contagem ${counted}`);
  return { formula: r, counted };
}

async function engine() {
  const { build } = createRequire(path.join(web, 'package.json'))('esbuild');
  const outfile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lotes-')), 'engine.mjs');
  await build({
    stdin: { contents: "export * from './src/engine/measuredPopularity'", resolveDir: web, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error',
  });
  return outfile;
}

if (isMainThread) {
  const file = await engine();
  const jobs = Object.keys(GAMES).flatMap((lottery) => [2, 3, 4, 6, 8].map((count) => ({ lottery, count, file })));
  const rows = [], queue = [...jobs];
  const check = selfCheck();
  await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, async () => {
    for (let job; (job = queue.shift());) {
      rows.push(...await new Promise((resolve, reject) =>
        new Worker(new URL(import.meta.url), { workerData: job }).on('message', resolve).on('error', reject)));
    }
  }));
  rows.sort((a, b) => a.lottery.localeCompare(b.lottery) || a.count - b.count || a.n - b.n);
  fs.writeFileSync(path.join(here, 'resultados.json'), `${JSON.stringify({ check, rows }, (_, v) => typeof v === 'number' ? +v.toPrecision(5) : v, 1)}\n`);
  console.log('conferência', check);
  console.table(rows.map((r) => ({ ...r, r: r.r.toFixed(1), rError: r.rError.toFixed(2), estimated: r.estimated.toFixed(3), theoretical: r.theoretical.toFixed(3), breakEven: r.breakEven && Math.round(r.breakEven) })));
} else {
  const { cappedPopularityScore, measuredPopularity, POPULARITY_MODELS } = await import(pathToFileURL(workerData.file));
  const { lottery, count } = workerData;
  const { exponents } = POPULARITY_MODELS[lottery];
  parentPort.postMessage(measure({
    lottery, count, sample: 400_000, users: 300,
    scores: {
      capped: (g) => cappedPopularityScore(lottery, g),
      estimated: (g) => measuredPopularity(lottery, g, exponents.estimated),
      theoretical: (g) => measuredPopularity(lottery, g, exponents.theoretical),
    },
  }));
}
