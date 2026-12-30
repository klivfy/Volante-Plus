import { Draw, Lottery, MAX_GAMES, NumberPerformance } from '../types/domain';
import { MID_TIER_SHARE, PAYOUT_CANDIDATES, tiersOf, TOP_TIER_SHARE } from './gameGenerator';
import { POPULARITY_MODELS } from './measuredPopularity';
import { classifyHits, hasTrevos, lotteryRules } from './prizeRules';

/**
 * Núcleo inteiro do teste contra o acaso. Contrato em `docs/calculo-gpu.md`.
 *
 * É a mesma regra de geração de `gameGenerator.ts`, só com inteiros de 32 bits,
 * para que `integerKernelWgsl.ts` devolva os mesmos números na GPU. Qualquer
 * mudança aqui precisa ser feita também lá.
 */

/** Entrada do núcleo. Objeto simples, copiável por `postMessage`. */
export interface KernelProblem {
  seed: number;
  universe: number;
  picks: number;
  games: number;
  contests: number;
  candidates: number;
  /** Primeira posição do ranking no segundo e no terceiro tier. */
  topCut: number;
  midCut: number;
  topThreshold: number;
  midThreshold: number;
  /** Bit `h` ligado quando `h` acertos premiam. */
  prizeMask: number;
  /** Peso inteiro por posição do ranking. */
  weights: Uint32Array;
  /** Dezena menos 1 em cada posição do ranking. */
  observedLabels: Uint32Array;
  /** Popularidade inteira por dezena menos 1. */
  popularity: Int32Array;
  /** Quatro palavras por concurso, com um bit por dezena sorteada. */
  draws: Uint32Array;
}

/** Inteiros por repetição: acertos, apostas premiadas, concursos premiados, concursos, assinatura. */
export const RESULT_WORDS = 5;

const UINT32_RANGE = 2 ** 32;
const WEIGHT_SCALE = 2 ** 24;
/** Os pesos de popularidade publicados têm 5 casas: a conversão é exata. */
const POPULARITY_SCALE = 100_000;
const DRAW_WORDS = 4;

const PERMUTATION_DOMAIN = 1;
const GAMES_DOMAIN = 2;

/** @throws RangeError quando a modalidade não é coberta ou alguma entrada é inválida. */
export function buildKernelProblem({ lottery, performances, validationDraws, gamesPerContest, seed }: {
  lottery: Lottery;
  performances: NumberPerformance[];
  validationDraws: Draw[];
  gamesPerContest: number;
  seed: number;
}): KernelProblem {
  const { numberUniverse: universe, numbersPerBet: picks, numbersDrawn } = lotteryRules(lottery);
  const popularityModel = POPULARITY_MODELS[lottery];
  if (hasTrevos(lottery) || popularityModel === undefined) {
    throw new RangeError(`O teste contra o acaso não cobre a modalidade ${lottery}`);
  }
  if (!Number.isInteger(seed) || seed < 0 || seed >= UINT32_RANGE) {
    throw new RangeError(`Semente deve ser inteiro de 32 bits sem sinal (recebido: ${seed})`);
  }
  if (
    !Number.isInteger(gamesPerContest) || gamesPerContest < 1 ||
    gamesPerContest > MAX_GAMES || gamesPerContest * picks > universe
  ) {
    throw new RangeError(`Jogos por concurso fora do limite (recebido: ${gamesPerContest})`);
  }
  if (validationDraws.length === 0) {
    throw new RangeError('Sem concursos na validação');
  }
  if (!coversOnce(performances.map(({ number }) => number), universe, universe)) {
    throw new RangeError(`Os pesos devem cobrir as dezenas de 1 a ${universe}, uma vez cada`);
  }
  const invalid = performances.find(({ weight }) => !Number.isFinite(weight) || weight > 1);
  if (invalid !== undefined) {
    throw new RangeError(`Peso inválido na dezena ${invalid.number}: ${invalid.weight}`);
  }

  const tiers = tiersOf(performances);
  const single = tiers.length === 1;
  const topCut = tiers[0].numbers.length;
  const midCut = single ? topCut : topCut + tiers[1].numbers.length;

  const draws = new Uint32Array(DRAW_WORDS * validationDraws.length);
  validationDraws.forEach((draw, contest) => {
    if (draw.lottery !== lottery || !coversOnce(draw.numbers, numbersDrawn, universe)) {
      throw new RangeError(`Concurso ${draw.contestNumber} inválido para a modalidade ${lottery}`);
    }
    for (const number of draw.numbers) {
      draws[DRAW_WORDS * contest + ((number - 1) >> 5)] |= 1 << ((number - 1) & 31);
    }
  });

  let prizeMask = 0;
  for (let hits = 0; hits <= picks; hits++) {
    if (classifyHits(lottery, hits) !== null) prizeMask |= 1 << hits;
  }

  return {
    seed,
    universe,
    picks,
    games: gamesPerContest,
    contests: validationDraws.length,
    candidates: PAYOUT_CANDIDATES,
    topCut,
    midCut,
    // Para cima: `u < limiar` fica igual a `u / 2^32 < proporção`.
    topThreshold: Math.ceil(TOP_TIER_SHARE * UINT32_RANGE),
    midThreshold: Math.ceil((TOP_TIER_SHARE + MID_TIER_SHARE) * UINT32_RANGE),
    prizeMask,
    // Mínimo de 1: dispensa o caso especial de tier com soma zero.
    weights: Uint32Array.from(
      tiers.flatMap((tier) => [...tier.weights]),
      (weight) => (single ? WEIGHT_SCALE : Math.max(1, Math.round(weight * WEIGHT_SCALE))),
    ),
    observedLabels: Uint32Array.from(tiers.flatMap((tier) => tier.numbers), (number) => number - 1),
    popularity: Int32Array.from(popularityModel.numberWeights, (weight) => Math.round(weight * POPULARITY_SCALE)),
    draws,
  };
}

/** `true` quando a lista tem `size` dezenas diferentes, todas de 1 a `universe`. */
function coversOnce(numbers: readonly number[], size: number, universe: number): boolean {
  return (
    numbers.length === size &&
    new Set(numbers).size === size &&
    numbers.every((number) => Number.isInteger(number) && number >= 1 && number <= universe)
  );
}

/** Os 32 bits altos de `a * b`. O produto direto passaria de 2^53. */
export function multiplyHigh(a: number, b: number): number {
  const aHigh = a >>> 16;
  const aLow = a & 0xffff;
  const bHigh = b >>> 16;
  const bLow = b & 0xffff;
  const lowHigh = aLow * bHigh;
  const highLow = aHigh * bLow;
  const middle = Math.floor((aLow * bLow) / 65536) + (lowHigh % 65536) + (highLow % 65536);
  return aHigh * bHigh + Math.floor(lowHigh / 65536) + Math.floor(highLow / 65536) + (middle >>> 16);
}

/** `pcg4d`: uma bijeção, então pares diferentes nunca recebem o mesmo estado. */
function streamState(seed: number, replicate: number, contest: number, domain: number): Int32Array {
  const v = Int32Array.of(seed, replicate, contest, domain);
  for (let i = 0; i < 4; i++) v[i] = Math.imul(v[i], 1664525) + 1013904223;
  mix(v);
  for (let i = 0; i < 4; i++) v[i] ^= v[i] >>> 16;
  mix(v);
  return v;
}

function mix(v: Int32Array): void {
  v[0] += Math.imul(v[1], v[3]);
  v[1] += Math.imul(v[2], v[0]);
  v[2] += Math.imul(v[0], v[1]);
  v[3] += Math.imul(v[1], v[2]);
}

/** Um fluxo `xoshiro128++` por repetição, concurso e domínio (1 = permutação, 2 = jogos). */
export function kernelStream(seed: number, replicate: number, contest: number, domain: 1 | 2): () => number {
  let [s0, s1, s2, s3] = streamState(seed, replicate, contest, domain);
  return () => {
    const sum = (s0 + s3) | 0;
    const value = (((sum << 7) | (sum >>> 25)) + s0) >>> 0;
    const shifted = s1 << 9;
    s2 ^= s0;
    s3 ^= s1;
    s1 ^= s2;
    s0 ^= s3;
    s2 ^= shifted;
    s3 = (s3 << 11) | (s3 >>> 21);
    return value;
  };
}

/** Dezena menos 1 em cada posição do ranking. A repetição 0 é a observada. */
export function replicateLabels(problem: KernelProblem, replicate: number): Uint32Array {
  if (replicate === 0) return problem.observedLabels.slice();
  const labels = Uint32Array.from({ length: problem.universe }, (_, index) => index);
  const next = kernelStream(problem.seed, replicate, 0, PERMUTATION_DOMAIN);
  for (let j = problem.universe - 1; j > 0; j--) {
    const x = multiplyHigh(next(), j + 1);
    const label = labels[j];
    labels[j] = labels[x];
    labels[x] = label;
  }
  return labels;
}

/** Dezenas de cada jogo de um concurso, na ordem de sorteio. */
export function contestGames(problem: KernelProblem, replicate: number, contest: number): number[][] {
  const games: number[][] = [];
  const labels = replicateLabels(problem, replicate);
  createReplicateRunner(problem)(replicate, labels, contest, contest + 1, (positions) => {
    games.push(Array.from(positions, (position) => labels[position] + 1));
  });
  return games;
}

/** Repetições `first..first+count-1`, com `RESULT_WORDS` inteiros cada. */
export function runReplicates(problem: KernelProblem, first: number, count: number): Uint32Array {
  const totals = new Uint32Array(count * RESULT_WORDS);
  const run = createReplicateRunner(problem);
  for (let index = 0; index < count; index++) {
    const replicate = first + index;
    totals.set(
      run(replicate, replicateLabels(problem, replicate), 0, problem.contests),
      index * RESULT_WORDS,
    );
  }
  return totals;
}

type ReplicateRunner = (
  replicate: number,
  labels: Uint32Array,
  firstContest: number,
  endContest: number,
  onGame?: (positions: Int32Array) => void,
) => Uint32Array;

/**
 * Prepara as áreas de trabalho e devolve a função que calcula um trecho de uma repetição.
 *
 * WHY (gerador, `mulhi` e soma por tier repetidos no corpo): são centenas de
 * milhões de sorteios por execução. A versão com funções e listas é a do
 * pseudocódigo do contrato, e o teste de reprodução confere as duas.
 */
function createReplicateRunner(problem: KernelProblem): ReplicateRunner {
  const { universe, picks, games, candidates, topCut, midCut, topThreshold, midThreshold, prizeMask, draws } = problem;
  const weights = Int32Array.from(problem.weights);
  /** Peso de cada posição livre; 0 quando está em uso. */
  const freeWeights = new Int32Array(universe);
  const popularity = new Int32Array(universe);
  const candidate = new Int32Array(picks);
  const best = new Int32Array(picks);

  let topTotal = 0;
  let midTotal = 0;
  let lowTotal = 0;
  weights.forEach((weight, position) => {
    if (position < topCut) topTotal += weight;
    else if (position < midCut) midTotal += weight;
    else lowTotal += weight;
  });

  return (replicate, labels, firstContest, endContest, onGame) => {
    for (let position = 0; position < universe; position++) {
      popularity[position] = problem.popularity[labels[position]];
    }
    let hits = 0;
    let prizedBets = 0;
    let prizedContests = 0;
    let signature = 0;

    for (let contest = firstContest; contest < endContest; contest++) {
      const state = streamState(problem.seed, replicate, contest, GAMES_DOMAIN);
      let s0 = state[0];
      let s1 = state[1];
      let s2 = state[2];
      let s3 = state[3];
      const word = contest * DRAW_WORDS;
      const drawn0 = draws[word];
      const drawn1 = draws[word + 1];
      const drawn2 = draws[word + 2];

      freeWeights.set(weights);
      let topFree = topTotal;
      let midFree = midTotal;
      let lowFree = lowTotal;
      let digest = 0;
      let prized = 0;

      for (let game = 0; game < games; game++) {
        let bestPopularity = 0;
        for (let attempt = 0; attempt < candidates; attempt++) {
          let top = topFree;
          let mid = midFree;
          let low = lowFree;
          let sum = 0;
          for (let pick = 0; pick < picks; pick++) {
            let x = (s0 + s3) | 0;
            const u = (((x << 7) | (x >>> 25)) + s0) >>> 0;
            let shifted = s1 << 9;
            s2 ^= s0; s3 ^= s1; s1 ^= s2; s0 ^= s3; s2 ^= shifted;
            s3 = (s3 << 11) | (s3 >>> 21);
            x = (s0 + s3) | 0;
            const v = (((x << 7) | (x >>> 25)) + s0) >>> 0;
            shifted = s1 << 9;
            s2 ^= s0; s3 ^= s1; s1 ^= s2; s0 ^= s3; s2 ^= shifted;
            s3 = (s3 << 11) | (s3 >>> 21);

            let tier = u < topThreshold ? 0 : u < midThreshold ? 1 : 2;
            if (tier === 0 && top === 0) tier = 1;
            if (tier === 1 && mid === 0) tier = 2;
            if (tier === 2 && low === 0) tier = top !== 0 ? 0 : 1;

            const total = tier === 0 ? top : tier === 1 ? mid : low;
            // `multiplyHigh` na forma curta, exata porque `total` fica abaixo de 2^31.
            const r = Math.floor((v * (total >>> 16) + Math.floor((v * (total & 0xffff)) / 65536)) / 65536);
            let position = tier === 0 ? 0 : tier === 1 ? topCut : midCut;
            let cumulative = freeWeights[position];
            while (cumulative <= r) cumulative += freeWeights[++position];

            const weight = freeWeights[position];
            freeWeights[position] = 0;
            if (tier === 0) top -= weight;
            else if (tier === 1) mid -= weight;
            else low -= weight;
            candidate[pick] = position;
            sum += popularity[position];
            digest = (Math.imul(digest, 31) + r + position) | 0;
          }
          for (let pick = 0; pick < picks; pick++) {
            freeWeights[candidate[pick]] = weights[candidate[pick]];
          }
          if (attempt === 0 || sum < bestPopularity) {
            bestPopularity = sum;
            for (let pick = 0; pick < picks; pick++) best[pick] = candidate[pick];
          }
        }
        digest = (Math.imul(digest, 31) + bestPopularity) | 0;

        let gameHits = 0;
        for (let pick = 0; pick < picks; pick++) {
          const position = best[pick];
          const label = labels[position];
          freeWeights[position] = 0;
          if (position < topCut) topFree -= weights[position];
          else if (position < midCut) midFree -= weights[position];
          else lowFree -= weights[position];
          gameHits += ((label < 32 ? drawn0 : label < 64 ? drawn1 : drawn2) >>> (label & 31)) & 1;
        }
        onGame?.(best);
        hits += gameHits;
        if ((prizeMask >>> gameHits) & 1) {
          prizedBets++;
          prized = 1;
        }
      }
      prizedContests += prized;
      signature = (signature + digest) | 0;
    }
    return Uint32Array.of(hits, prizedBets, prizedContests, endContest - firstContest, signature);
  };
}
