import { GeneratedGame, Lottery, MAX_GAMES } from '../types/domain';
import { evaluateBatchCoverage } from './batchOdds';
import { binomial } from './hypergeometric';
import { hasTrevos, isPrized, lotteryRules } from './prizeRules';
import { createSeededRandom } from './random';
import { wilsonInterval95 } from './statUtils';

/**
 * Conferência do lote que a aplicação exporta.
 *
 * A cobertura exata do motor é a referência. Função geradora, re-rotulagem e
 * Monte Carlo são vias separadas para a mesma pergunta: o número de resultados
 * com algum prêmio. Nenhuma delas mede vantagem preditiva.
 *
 * Critérios em `docs/estudos/confiabilidade-exportacao/protocolo.md`.
 */

export const CORROBORATION_SEED = 20261220;
export const MONTE_CARLO_DRAWS = 80_000;
export const PROBABILITY_TOLERANCE = 1e-12;

export type CheckStatus = 'pass' | 'fail' | 'inconclusive' | 'not-applicable';

export interface StructureCheck {
  status: CheckStatus;
  disjoint: boolean;
  reasons: string[];
}

export interface GeneratingFunctionCheck {
  status: CheckStatus;
  probability: number | null;
  absoluteDifference: number | null;
}

export interface RelabelCheck {
  status: CheckStatus;
  probability: number | null;
  absoluteDifference: number | null;
}

export interface MonteCarloCheck {
  status: CheckStatus;
  draws: number;
  prized: number;
  observed: number;
  wilsonLower: number;
  wilsonUpper: number;
}

export interface ExportCorroboration {
  exactProbability: number;
  favorableResults: number;
  totalResults: number;
  structure: StructureCheck;
  generatingFunction: GeneratingFunctionCheck;
  relabel: RelabelCheck;
  monteCarlo: MonteCarloCheck;
  /** Verdadeiro quando as conferências obrigatórias passam. */
  corroborated: boolean;
}

function combinationKey(numbers: readonly number[]): string {
  return [...numbers].sort((a, b) => a - b).join(',');
}

function inspectStructure(lottery: Lottery, games: readonly GeneratedGame[]): StructureCheck {
  const rules = lotteryRules(lottery);
  const reasons: string[] = [];
  if (games.length < 1 || games.length > MAX_GAMES) {
    reasons.push(`lote com ${games.length} jogo(s), fora de 1..${MAX_GAMES}`);
  }
  const seenGames = new Set<string>();
  const seenNumbers = new Set<number>();
  let disjoint = true;
  for (const [index, game] of games.entries()) {
    const numbers = game.numbers;
    if (numbers.length !== rules.numbersPerBet) {
      reasons.push(`jogo ${index + 1} tem ${numbers.length} dezenas`);
    }
    if (new Set(numbers).size !== numbers.length) {
      reasons.push(`jogo ${index + 1} repete dezena`);
    }
    if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > rules.numberUniverse)) {
      reasons.push(`jogo ${index + 1} tem dezena fora do universo`);
    }
    const key = combinationKey(numbers);
    if (seenGames.has(key)) reasons.push(`jogo ${index + 1} repete uma combinação`);
    seenGames.add(key);
    for (const number of numbers) {
      if (seenNumbers.has(number)) disjoint = false;
      seenNumbers.add(number);
    }
    if (hasTrevos(lottery)) {
      const pairs = game.trevoDuplas ?? [];
      if (pairs.length === 0) reasons.push(`jogo ${index + 1} sem dupla de trevos`);
      for (const [a, b] of pairs) {
        if (a === b || a < 1 || b < 1 || a > rules.trevoUniverse || b > rules.trevoUniverse) {
          reasons.push(`jogo ${index + 1} tem dupla de trevos inválida`);
        }
      }
    }
  }
  if (!disjoint) reasons.push('dezenas repetidas entre jogos');
  return { status: reasons.length === 0 ? 'pass' : 'fail', disjoint, reasons };
}

function polyMultiply(left: readonly bigint[], right: readonly bigint[], maxDegree: number): bigint[] {
  const out = new Array<bigint>(maxDegree + 1).fill(BigInt(0));
  for (let i = 0; i < left.length; i++) {
    if (left[i] === BigInt(0)) continue;
    for (let j = 0; j < right.length && i + j <= maxDegree; j++) {
      out[i + j] += left[i] * right[j];
    }
  }
  return out;
}

function binomialBig(n: number, k: number): bigint {
  if (k < 0 || k > n) return BigInt(0);
  const kk = Math.min(k, n - k);
  let value = BigInt(1);
  for (let i = 1; i <= kk; i++) {
    value = (value * BigInt(n - kk + i)) / BigInt(i);
  }
  return value;
}

/** Maior quantidade de acertos de dezenas com a qual o jogo ainda não premia. */
function maxLosingHits(lottery: Lottery, game: GeneratedGame, drawnTrevos: readonly number[]): number {
  const rules = lotteryRules(lottery);
  let losing = -1;
  for (let hits = 0; hits <= rules.numbersDrawn; hits++) {
    const prized = hasTrevos(lottery)
      ? (game.trevoDuplas ?? []).some(([a, b]) => {
          const trevoHits = Number(drawnTrevos.includes(a)) + Number(drawnTrevos.includes(b));
          return isPrized(lottery, hits, trevoHits);
        })
      : isPrized(lottery, hits, 0);
    if (!prized) losing = hits;
  }
  return losing;
}

function losingPolynomial(lottery: Lottery, game: GeneratedGame, drawnTrevos: readonly number[]): bigint[] {
  const size = game.numbers.length;
  const cap = maxLosingHits(lottery, game, drawnTrevos);
  const coeffs = new Array<bigint>(size + 1).fill(BigInt(0));
  for (let hits = 0; hits <= Math.min(cap, size); hits++) {
    coeffs[hits] = binomialBig(size, hits);
  }
  return coeffs;
}

/**
 * Contagem independente da cobertura, só para lotes com dezenas disjuntas.
 * Não chama `batchOdds`.
 */
export function generatingFunctionProbability(
  lottery: Lottery,
  games: readonly GeneratedGame[],
): number {
  const rules = lotteryRules(lottery);
  const used = games.reduce((sum, game) => sum + game.numbers.length, 0);
  const outside = rules.numberUniverse - used;
  const drawn = rules.numbersDrawn;
  const trevoPairs: number[][] = [];
  if (hasTrevos(lottery)) {
    for (let a = 1; a <= rules.trevoUniverse; a++) {
      for (let b = a + 1; b <= rules.trevoUniverse; b++) trevoPairs.push([a, b]);
    }
  } else {
    trevoPairs.push([]);
  }

  let losing = BigInt(0);
  for (const trevos of trevoPairs) {
    let poly = [BigInt(1)];
    for (const game of games) {
      poly = polyMultiply(poly, losingPolynomial(lottery, game, trevos), drawn);
    }
    const outsidePoly = new Array<bigint>(drawn + 1).fill(BigInt(0));
    for (let take = 0; take <= Math.min(drawn, outside); take++) {
      outsidePoly[take] = binomialBig(outside, take);
    }
    const combined = polyMultiply(poly, outsidePoly, drawn);
    losing += combined[drawn] ?? BigInt(0);
  }

  const total = binomialBig(rules.numberUniverse, drawn) * BigInt(trevoPairs.length);
  const favorable = total - losing;
  return Number(favorable) / Number(total);
}

function relabelGames(lottery: Lottery, games: readonly GeneratedGame[]): GeneratedGame[] {
  const universe = lotteryRules(lottery).numberUniverse;
  return games.map((game) => ({
    numbers: game.numbers.map((number) => ((number + 6) % universe) + 1),
    trevoDuplas: game.trevoDuplas,
  }));
}

function sampleDraw(lottery: Lottery, random: ReturnType<typeof createSeededRandom>): {
  numbers: number[];
  trevos: number[];
} {
  const rules = lotteryRules(lottery);
  const numbers = new Set<number>();
  while (numbers.size < rules.numbersDrawn) numbers.add(1 + random.nextInt(rules.numberUniverse));
  const trevos = new Set<number>();
  while (trevos.size < rules.trevosDrawn) trevos.add(1 + random.nextInt(rules.trevoUniverse));
  return { numbers: [...numbers], trevos: [...trevos] };
}

function batchWins(lottery: Lottery, games: readonly GeneratedGame[], draw: { numbers: number[]; trevos: number[] }): boolean {
  const drawn = new Set(draw.numbers);
  return games.some((game) => {
    const hits = game.numbers.filter((number) => drawn.has(number)).length;
    if (!hasTrevos(lottery)) return isPrized(lottery, hits, 0);
    return (game.trevoDuplas ?? []).some(([a, b]) => {
      const trevoHits = Number(draw.trevos.includes(a)) + Number(draw.trevos.includes(b));
      return isPrized(lottery, hits, trevoHits);
    });
  });
}

function monteCarloCheck(lottery: Lottery, games: readonly GeneratedGame[], exact: number): MonteCarloCheck {
  const random = createSeededRandom(CORROBORATION_SEED);
  let prized = 0;
  for (let i = 0; i < MONTE_CARLO_DRAWS; i++) {
    if (batchWins(lottery, games, sampleDraw(lottery, random))) prized++;
  }
  const observed = prized / MONTE_CARLO_DRAWS;
  const interval = wilsonInterval95(prized, MONTE_CARLO_DRAWS);
  const halfWidth = (interval.upper - interval.lower) / 2;
  const resolution = Math.max(0.002, 0.35 * exact);
  const inside = exact >= interval.lower && exact <= interval.upper;
  let status: CheckStatus;
  if (halfWidth > resolution) status = inside ? 'inconclusive' : 'fail';
  else status = inside ? 'pass' : 'fail';
  return {
    status,
    draws: MONTE_CARLO_DRAWS,
    prized,
    observed,
    wilsonLower: interval.lower,
    wilsonUpper: interval.upper,
  };
}

export function corroborateExportedBatch(
  lottery: Lottery,
  games: readonly GeneratedGame[],
): ExportCorroboration {
  const structure = inspectStructure(lottery, games);
  const exact = evaluateBatchCoverage(lottery, games);
  let generatingFunction: GeneratingFunctionCheck;
  if (!structure.disjoint || structure.status === 'fail') {
    generatingFunction = { status: 'not-applicable', probability: null, absoluteDifference: null };
  } else {
    const probability = generatingFunctionProbability(lottery, games);
    const absoluteDifference = Math.abs(probability - exact.probability);
    generatingFunction = {
      status: absoluteDifference <= PROBABILITY_TOLERANCE ? 'pass' : 'fail',
      probability,
      absoluteDifference,
    };
  }

  const relabeled = evaluateBatchCoverage(lottery, relabelGames(lottery, games));
  const relabelDifference = Math.abs(relabeled.probability - exact.probability);
  const relabel: RelabelCheck = {
    status: relabelDifference <= PROBABILITY_TOLERANCE ? 'pass' : 'fail',
    probability: relabeled.probability,
    absoluteDifference: relabelDifference,
  };

  const monteCarlo = structure.status === 'pass'
    ? monteCarloCheck(lottery, games, exact.probability)
    : {
        status: 'fail' as const,
        draws: 0,
        prized: 0,
        observed: 0,
        wilsonLower: 0,
        wilsonUpper: 0,
      };

  const corroborated =
    structure.status === 'pass' &&
    generatingFunction.status === 'pass' &&
    relabel.status === 'pass' &&
    (monteCarlo.status === 'pass' || monteCarlo.status === 'inconclusive');

  return {
    exactProbability: exact.probability,
    favorableResults: exact.coveredMass,
    totalResults: exact.totalResults,
    structure,
    generatingFunction,
    relabel,
    monteCarlo,
    corroborated,
  };
}

/** Exposto para o controle que desloca a referência sem mudar o lote. */
export function probabilitiesAgree(reference: number, independent: number): boolean {
  return Math.abs(reference - independent) <= PROBABILITY_TOLERANCE;
}

export function universeSize(lottery: Lottery): number {
  const rules = lotteryRules(lottery);
  const numbers = binomial(rules.numberUniverse, rules.numbersDrawn);
  const trevos = rules.trevoUniverse > 0 ? binomial(rules.trevoUniverse, rules.trevosDrawn) : 1;
  return numbers * trevos;
}
