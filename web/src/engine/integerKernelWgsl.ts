import { KernelProblem, RESULT_WORDS } from './integerKernel';
import { MAX_GAMES } from '../types/domain';

/**
 * O núcleo de `integerKernel.ts` em WGSL. Contrato em `docs/calculo-gpu.md`.
 *
 * Uma invocação calcula um bloco de concursos de uma repetição e soma os
 * totais dela. Os rótulos permutados chegam prontos da CPU.
 */

/** Palavras por repetição no buffer de rótulos. Comporta o maior universo, o da Quina. */
export const LABEL_STRIDE = 80;
/** Concursos por invocação. Uma repetição inteira passaria do tempo aceitável por envio. */
export const BLOCK_CONTESTS = 4;

const MAX_PICKS = 6;

/** Parâmetros do shader, na ordem da estrutura `Params`. */
export function kernelUniforms(
  problem: KernelProblem,
  firstReplicate: number,
  unitStart: number,
  unitEnd: number,
): Uint32Array<ArrayBuffer> {
  return Uint32Array.of(
    problem.seed,
    firstReplicate,
    problem.contests,
    BLOCK_CONTESTS,
    Math.ceil(problem.contests / BLOCK_CONTESTS),
    unitStart,
    unitEnd,
    problem.universe,
    problem.picks,
    problem.games,
    problem.candidates,
    problem.prizeMask,
    problem.topCut,
    problem.midCut,
    problem.topThreshold,
    problem.midThreshold,
  );
}

export const KERNEL_WGSL = /* wgsl */ `
struct Params {
  seed: u32, firstReplicate: u32, contests: u32, blockContests: u32,
  blocksPerReplicate: u32, unitStart: u32, unitEnd: u32, universe: u32,
  picks: u32, games: u32, candidates: u32, prizeMask: u32,
  topCut: u32, midCut: u32, topThreshold: u32, midThreshold: u32,
}
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> weights: array<u32>;
@group(0) @binding(2) var<storage, read> popularity: array<i32>;
@group(0) @binding(3) var<storage, read> draws: array<vec4<u32>>;
@group(0) @binding(4) var<storage, read> labels: array<u32>;
@group(0) @binding(5) var<storage, read_write> totals: array<atomic<u32>>;

var<private> state: vec4<u32>;

fn rotl(x: u32, k: u32) -> u32 { return (x << k) | (x >> (32u - k)); }

fn mix(input: vec4<u32>) -> vec4<u32> {
  var v = input;
  v.x += v.y * v.w;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v.w += v.y * v.z;
  return v;
}

fn pcg4d(input: vec4<u32>) -> vec4<u32> {
  let v = mix(input * 1664525u + 1013904223u);
  return mix(v ^ (v >> vec4<u32>(16u)));
}

fn next() -> u32 {
  let value = rotl(state.x + state.w, 7u) + state.x;
  let shifted = state.y << 9u;
  state.z ^= state.x;
  state.w ^= state.y;
  state.y ^= state.z;
  state.x ^= state.w;
  state.z ^= shifted;
  state.w = rotl(state.w, 11u);
  return value;
}

fn mulhi(a: u32, b: u32) -> u32 {
  let ah = a >> 16u;
  let al = a & 0xffffu;
  let bh = b >> 16u;
  let bl = b & 0xffffu;
  let lh = al * bh;
  let hl = ah * bl;
  let middle = ((al * bl) >> 16u) + (lh & 0xffffu) + (hl & 0xffffu);
  return ah * bh + (lh >> 16u) + (hl >> 16u) + (middle >> 16u);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let unit = params.unitStart + id.x;
  if (unit >= params.unitEnd) { return; }
  let slot = unit / params.blocksPerReplicate;
  let firstContest = (unit % params.blocksPerReplicate) * params.blockContests;
  let endContest = min(firstContest + params.blockContests, params.contests);

  var label: array<u32, ${LABEL_STRIDE}>;
  var freeWeight: array<u32, ${LABEL_STRIDE}>;
  var labelPopularity: array<i32, ${LABEL_STRIDE}>;
  var tierTotal = vec3<u32>(0u);
  for (var i = 0u; i < params.universe; i++) {
    label[i] = labels[slot * ${LABEL_STRIDE}u + i];
    freeWeight[i] = weights[i];
    labelPopularity[i] = popularity[label[i]];
    if (i < params.topCut) { tierTotal.x += weights[i]; }
    else if (i < params.midCut) { tierTotal.y += weights[i]; }
    else { tierTotal.z += weights[i]; }
  }

  var hits = 0u;
  var prizedBets = 0u;
  var prizedContests = 0u;
  var signature = 0u;
  for (var contest = firstContest; contest < endContest; contest++) {
    state = pcg4d(vec4<u32>(params.seed, params.firstReplicate + slot, contest, 2u));
    let drawn = draws[contest];
    var tierFree = tierTotal;
    var digest = 0u;
    var prized = 0u;
    var used: array<u32, ${MAX_GAMES * MAX_PICKS}>;
    var usedCount = 0u;

    for (var game = 0u; game < params.games; game++) {
      var best: array<u32, ${MAX_PICKS}>;
      var bestPopularity = 0i;
      for (var attempt = 0u; attempt < params.candidates; attempt++) {
        var free = tierFree;
        var candidate: array<u32, ${MAX_PICKS}>;
        var sum = 0i;
        for (var pick = 0u; pick < params.picks; pick++) {
          let u = next();
          let v = next();
          var tier = select(select(2u, 1u, u < params.midThreshold), 0u, u < params.topThreshold);
          if (free[tier] == 0u) { tier = (tier + 1u) % 3u; }
          if (free[tier] == 0u) { tier = (tier + 1u) % 3u; }
          let r = mulhi(v, free[tier]);
          var position = select(select(params.midCut, params.topCut, tier == 1u), 0u, tier == 0u);
          var cumulative = freeWeight[position];
          while (cumulative <= r) {
            position++;
            cumulative += freeWeight[position];
          }
          free[tier] -= freeWeight[position];
          freeWeight[position] = 0u;
          candidate[pick] = position;
          sum += labelPopularity[position];
          digest = digest * 31u + r + position;
        }
        for (var pick = 0u; pick < params.picks; pick++) {
          freeWeight[candidate[pick]] = weights[candidate[pick]];
        }
        if (attempt == 0u || sum < bestPopularity) {
          bestPopularity = sum;
          best = candidate;
        }
      }
      digest = digest * 31u + bitcast<u32>(bestPopularity);

      var gameHits = 0u;
      for (var pick = 0u; pick < params.picks; pick++) {
        let position = best[pick];
        let tier = select(select(2u, 1u, position < params.midCut), 0u, position < params.topCut);
        tierFree[tier] -= freeWeight[position];
        freeWeight[position] = 0u;
        used[usedCount] = position;
        usedCount++;
        gameHits += (drawn[label[position] >> 5u] >> (label[position] & 31u)) & 1u;
      }
      hits += gameHits;
      let prize = (params.prizeMask >> gameHits) & 1u;
      prizedBets += prize;
      prized |= prize;
    }
    for (var i = 0u; i < usedCount; i++) { freeWeight[used[i]] = weights[used[i]]; }
    prizedContests += prized;
    signature += digest;
  }

  let offset = slot * ${RESULT_WORDS}u;
  atomicAdd(&totals[offset], hits);
  atomicAdd(&totals[offset + 1u], prizedBets);
  atomicAdd(&totals[offset + 2u], prizedContests);
  atomicAdd(&totals[offset + 3u], endContest - firstContest);
  atomicAdd(&totals[offset + 4u], signature);
}
`;
