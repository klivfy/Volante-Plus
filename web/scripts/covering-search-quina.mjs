// Busca de coberturas C(v, 5, t) por recozimento simulado, para a Quina.
//
// Reproduz `src/engine/closureTablesQuina.ts`:
//   mkdir -p covering-out && node scripts/covering-search-quina.mjs <v> <t> <blocosIniciais> <segundos> <semente>
//   13 4 158 150 3 → 157    14 4 236 300 4 → 233    15 3 58 90 5 → 57
//
// Troca uma dezena de um bloco por outra e minimiza os t-subconjuntos
// descobertos. Ao achar uma cobertura completa, grava, tira um bloco e continua.
// A sequência depende só da semente: o tempo só decide quando parar. Sai em
// `covering-out/best_5_<v>_<t>.json`, com blocos como máscaras de bits.
// Toda cobertura é reverificada exaustivamente pelos testes antes de ser usada.
import fs from 'node:fs';

const [v, t, initialBlocks, seconds, seed] = process.argv.slice(2).map(Number);
const K = 5;

let state = (v * 1000 + t * 7 + seed * 7919 + 1) >>> 0 || 1;
const random = () => {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) / 4294967296;
};
const popcount = (mask) => {
  let count = 0;
  for (; mask; mask &= mask - 1) count++;
  return count;
};

const targetId = new Int32Array(1 << v).fill(-1);
const blockId = new Int32Array(1 << v).fill(-1);
const blocks = [];
let targets = 0;
for (let mask = 0; mask < 1 << v; mask++) {
  if (popcount(mask) === t) targetId[mask] = targets++;
  if (popcount(mask) === K) blockId[mask] = blocks.push(mask) - 1;
}
// Alvos de cada bloco: C(5,4) = 5 ou C(5,3) = 10.
const PER_BLOCK = t === 4 ? 5 : 10;
const covers = new Int32Array(blocks.length * PER_BLOCK);
blocks.forEach((block, index) => {
  let slot = index * PER_BLOCK;
  for (let sub = block; sub; sub = (sub - 1) & block) {
    if (popcount(sub) === t) covers[slot++] = targetId[sub];
  }
});

const deadline = Date.now() + seconds * 1000;
const counts = new Int32Array(targets);
let current = Array.from({ length: initialBlocks }, () => Math.floor(random() * blocks.length));
let best = null;

while (Date.now() < deadline) {
  const size = current.length;
  const chosen = Int32Array.from(current);
  counts.fill(0);
  let uncovered = targets;
  for (const block of chosen) {
    for (let k = 0; k < PER_BLOCK; k++) if (counts[covers[block * PER_BLOCK + k]]++ === 0) uncovered--;
  }
  let temperature = 0.6;
  let sweep = 0;
  while (uncovered > 0 && Date.now() < deadline) {
    for (let step = 0; step < 200000 && uncovered > 0; step++) {
      const slot = Math.floor(random() * size);
      const from = chosen[slot];
      const mask = blocks[from];
      let out;
      do out = Math.floor(random() * v); while (!((mask >> out) & 1));
      let into;
      do into = Math.floor(random() * v); while ((mask >> into) & 1);
      const to = blockId[(mask ^ (1 << out)) | (1 << into)];
      let delta = 0;
      for (let k = 0; k < PER_BLOCK; k++) if (--counts[covers[from * PER_BLOCK + k]] === 0) delta++;
      for (let k = 0; k < PER_BLOCK; k++) if (counts[covers[to * PER_BLOCK + k]]++ === 0) delta--;
      if (delta <= 0 || random() < Math.exp(-delta / temperature)) {
        chosen[slot] = to;
        uncovered += delta;
      } else {
        for (let k = 0; k < PER_BLOCK; k++) counts[covers[to * PER_BLOCK + k]]--;
        for (let k = 0; k < PER_BLOCK; k++) counts[covers[from * PER_BLOCK + k]]++;
      }
    }
    sweep++;
    temperature = Math.max(0.12, 0.6 * 0.985 ** (sweep % 180)); // esfria e reaquece
  }
  if (uncovered > 0) break;
  best = [...chosen].map((block) => blocks[block]);
  fs.writeFileSync(`covering-out/best_5_${v}_${t}.json`, JSON.stringify({ v, t, blocks: best }));
  console.log(`v=${v} t=${t}: cobertura com ${size} blocos`);
  current = [...chosen];
  current.splice(Math.floor(random() * size), 1);
}
console.log(best ? `FINAL v=${v} t=${t} = ${best.length}` : `nenhuma cobertura com ${initialBlocks} blocos`);
