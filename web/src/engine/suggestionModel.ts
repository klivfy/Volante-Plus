import {
  CoverageValidation,
  Draw,
  GameBatch,
  Lottery,
  NumberPerformance,
  TrevoStrategy,
} from '../types/domain';
import { DrawWeights, evaluateBatchCoverage, subsetMass } from './batchOdds';
import { confirmedWeights } from './evidence/prospectiveEvidence';
import { FROZEN_EVIDENCE_MODELS } from './evidence/preregistration';
import { generateGames } from './gameGenerator';
import { binomial } from './hypergeometric';
import { POPULARITY_MODELS, PopularityScore, popularityScore } from './measuredPopularity';
import { classifyHits, lotteryRules } from './prizeRules';
import { createSeededRandom, defaultRandom, RandomSource } from './random';

const CANDIDATE_BATCHES = 16;
/**
 * Lotes sorteados quando só a popularidade os distingue e ela foi medida. A
 * escolha continua aleatória: entre 200 lotes, duas pessoas recebem jogos
 * diferentes, e o app não cria um bilhete popular.
 */
const MEASURED_CANDIDATE_BATCHES = 200;
const PRIOR_DRAWS = 100;
const HISTORICAL_WEIGHT_LIMIT = Math.log(1.25);
const VALIDATION_SEEDS = [20261209, 20261210, 20261211, 20261212];

function validDraws(lottery: Lottery, draws: readonly Draw[]): Draw[] {
  const rules = lotteryRules(lottery);
  const validLabels = (labels: readonly number[], drawn: number, universe: number): boolean =>
    labels.length === drawn && new Set(labels).size === drawn &&
    labels.every((label) => Number.isInteger(label) && label >= 1 && label <= universe);
  const byContest = new Map<number, Draw>();
  for (const draw of draws) {
    if (draw.lottery === lottery &&
        Number.isInteger(draw.contestNumber) && draw.contestNumber > 0 &&
        validLabels(draw.numbers, rules.numbersDrawn, rules.numberUniverse) &&
        validLabels(draw.trevos ?? [], rules.trevosDrawn, rules.trevoUniverse)) {
      byContest.set(draw.contestNumber, draw);
    }
  }
  return [...byContest.values()].sort((a, b) => a.contestNumber - b.contestNumber);
}

/** Pesos por frequência encolhida e limitada. Exportada para conferir os pesos congelados em `evidence/`. */
export function fittedWeights(lottery: Lottery, training: readonly Draw[]): DrawWeights {
  const rules = lotteryRules(lottery);
  function fit(space: 'numbers' | 'trevos', universe: number, drawn: number): number[] {
    if (universe === 0) return [];
    const counts = new Array<number>(universe).fill(0);
    for (const draw of training) {
      for (const label of draw[space] ?? []) counts[label - 1]++;
    }
    const uniform = drawn / universe;
    const uniformOdds = uniform / (1 - uniform);
    return counts.map((hits) => {
      const frequency = (hits + PRIOR_DRAWS * uniform) / (training.length + PRIOR_DRAWS);
      const logRatio = Math.log(frequency / (1 - frequency) / uniformOdds);
      return Math.exp(Math.max(-HISTORICAL_WEIGHT_LIMIT, Math.min(HISTORICAL_WEIGHT_LIMIT, logRatio)));
    });
  }
  return {
    numbers: fit('numbers', rules.numberUniverse, rules.numbersDrawn),
    trevos: fit('trevos', rules.trevoUniverse, rules.trevosDrawn),
  };
}

function uniformPerformances(universe: number): NumberPerformance[] {
  return Array.from({ length: universe }, (_, i) => ({
    number: i + 1,
    weight: 1,
    hitCount: 0,
    simulatedHitRate: 0,
    tier: 'mid',
  }));
}

function candidateBatches(
  lottery: Lottery,
  count: number,
  random: RandomSource,
  trevoStrategy: TrevoStrategy,
  manual?: { numbers: NumberPerformance[]; trevos: NumberPerformance[] },
  size = CANDIDATE_BATCHES,
): GameBatch[] {
  const rules = lotteryRules(lottery);
  const numbers = manual?.numbers ?? uniformPerformances(rules.numberUniverse);
  const trevos = manual?.trevos ?? uniformPerformances(rules.trevoUniverse);
  return Array.from({ length: size }, () =>
    generateGames(lottery, count, numbers, {
      random,
      trevoStrategy,
      trevoPerformances: trevos,
      strategy: manual ? 'BACKTEST_TIERS' : 'FREQUENCY_TIERS',
    }));
}

function selectBatch(
  batches: readonly GameBatch[],
  weights?: DrawWeights,
  score: PopularityScore = popularityScore,
) {
  const softWeights = weights && {
    numbers: weights.numbers.map(Math.sqrt),
    trevos: weights.trevos.map(Math.sqrt),
  };
  // generateGames entrega blocos disjuntos. Para uma seleção, todos os
  // candidatos diferem só pelos rótulos de dezenas e trevos. A cobertura
  // uniforme e os extremos da perturbação de um rótulo são invariantes.
  const uniform = evaluateBatchCoverage(batches[0].lottery, batches[0].games);
  const scored = batches.map((batch) => {
    const mild = softWeights ? evaluateBatchCoverage(batch.lottery, batch.games, softWeights).probability : undefined;
    const historical = weights ? evaluateBatchCoverage(batch.lottery, batch.games, weights).probability : undefined;
    return {
      batch,
      uniform,
      mild,
      historical,
      minimum: Math.min(uniform.minimum, mild ?? Infinity, historical ?? Infinity),
      payoutPenalty: batch.games.reduce(
        (sum, game) => sum + score(batch.lottery, game.numbers), 0,
      ),
    };
  });
  // Empates de cobertura (inclusive relabelings exatos) usam o peso moderado,
  // quando validado, e a preferência existente de rateio como último critério.
  return scored.reduce((best, current) => {
    const margin = current.minimum - best.minimum;
    const mildMargin = (current.mild ?? 0) - (best.mild ?? 0);
    if (Math.abs(margin) > 1e-12) return margin > 0 ? current : best;
    if (Math.abs(mildMargin) > 1e-12) return mildMargin > 0 ? current : best;
    return current.payoutPenalty < best.payoutPenalty ? current : best;
  });
}

function winsPrize(batch: GameBatch, draw: Draw): boolean {
  return batch.games.some((game) => {
    const hits = game.numbers.filter((number) => draw.numbers.includes(number)).length;
    if (classifyHits(batch.lottery, hits)) return true;
    return game.trevoDuplas?.some((pair) => {
      const hitsTrevos = pair.filter((trevo) => draw.trevos?.includes(trevo)).length;
      return classifyHits(batch.lottery, hits, hitsTrevos) !== null;
    }) ?? false;
  });
}

function pairedUpperTail(wins: number, losses: number): number {
  if (wins === 0) return 1;
  if (wins <= losses) return 1 - pairedUpperTail(losses + 1, wins - 1);
  const n = wins + losses;
  let logMass = -n * Math.LN2;
  for (let i = 1; i <= wins; i++) logMass += Math.log((n - i + 1) / i);
  let termRatio = 1;
  let tailRatio = 1;
  for (let i = wins + 1; i <= n; i++) {
    termRatio *= (n - i + 1) / i;
    tailRatio += termRatio;
  }
  return Math.min(1, Math.exp(logMass + Math.log(tailRatio)));
}

function compare(
  lottery: Lottery,
  count: number,
  training: readonly Draw[],
  validation: readonly Draw[],
  trevoStrategy: TrevoStrategy,
): CoverageValidation {
  const rules = lotteryRules(lottery);
  const weights = fittedWeights(lottery, training);
  const comparisons = VALIDATION_SEEDS.map((seed) => {
    const candidates = candidateBatches(lottery, count, createSeededRandom(seed), trevoStrategy);
    return { reference: selectBatch(candidates).batch, historical: selectBatch(candidates, weights).batch };
  });
  const normalization = Math.log(
    binomial(rules.numberUniverse, rules.numbersDrawn) /
    subsetMass(weights.numbers, rules.numbersDrawn)[rules.numbersDrawn],
  ) + Math.log(
    binomial(rules.trevoUniverse, rules.trevosDrawn) /
    subsetMass(weights.trevos, rules.trevosDrawn)[rules.trevosDrawn],
  );
  let historicalPrizes = 0;
  let uniformPrizes = 0;
  let historicalOnly = 0;
  let uniformOnly = 0;
  let logGain = 0;
  for (const draw of validation) {
    const { reference, historical } = comparisons[draw.contestNumber % comparisons.length];
    const h = winsPrize(historical, draw);
    const u = winsPrize(reference, draw);
    historicalPrizes += Number(h);
    uniformPrizes += Number(u);
    historicalOnly += Number(h && !u);
    uniformOnly += Number(u && !h);
    logGain += normalization +
      draw.numbers.reduce((sum, label) => sum + Math.log(weights.numbers[label - 1]), 0) +
      (draw.trevos ?? []).reduce((sum, label) => sum + Math.log(weights.trevos[label - 1]), 0);
  }
  const pairedPValue = pairedUpperTail(historicalOnly, uniformOnly);
  const meanLogGain = validation.length ? logGain / validation.length : 0;
  return {
    contests: validation.length,
    historicalPrizes,
    uniformPrizes,
    historicalOnly,
    uniformOnly,
    pairedPValue,
    meanLogGain,
  };
}

/**
 * Comparação pareada mostrada na tela de backtesting. É só diagnóstico: quem
 * decide se o gerador usa pesos históricos é `confirmedWeights`.
 */
export function validateCoverageHistory(
  lottery: Lottery,
  count: number,
  trainingDraws: readonly Draw[],
  validationDraws: readonly Draw[],
  trevoStrategy = TrevoStrategy.ECONOMICO,
): CoverageValidation {
  const training = validDraws(lottery, trainingDraws);
  const lastContest = training.at(-1)?.contestNumber ?? 0;
  const lastDate = training.reduce((latest, draw) => draw.date > latest ? draw.date : latest, '');
  const validation = validDraws(lottery, validationDraws)
    .filter((draw) => draw.contestNumber > lastContest && draw.date > lastDate);
  return compare(lottery, count, training, validation, trevoStrategy);
}

export function suggestCoveredBatch(
  lottery: Lottery,
  count: number,
  draws: readonly Draw[],
  options: {
    random?: RandomSource;
    manual?: { numbers: NumberPerformance[]; trevos: NumberPerformance[] };
    /** Desempate entre lotes de mesma cobertura. */
    popularity?: PopularityScore;
    /** Lotes comparados quando só a popularidade medida os distingue. */
    measuredCandidates?: number;
    /** Cobertura de trevos da +Milionária; padrão `ECONOMICO`. */
    trevoStrategy?: TrevoStrategy;
  } = {},
) {
  const weights = options.manual ? undefined : confirmedWeights(lottery, draws);
  const candidates = candidateBatches(
    lottery, count, options.random ?? defaultRandom, options.trevoStrategy ?? TrevoStrategy.ECONOMICO, options.manual,
    options.manual || weights || !POPULARITY_MODELS[lottery] ? CANDIDATE_BATCHES
      : options.measuredCandidates ?? MEASURED_CANDIDATE_BATCHES,
  );
  const selected = selectBatch(candidates, weights, options.popularity);
  // Cenários de sensibilidade: os mesmos pesos que a trava pode ligar, mesmo
  // enquanto ela está desligada.
  const frozen = FROZEN_EVIDENCE_MODELS[lottery].weights;
  const mildHistoryProbability = selected.mild ?? evaluateBatchCoverage(
    lottery, selected.batch.games,
    { numbers: frozen.numbers.map(Math.sqrt), trevos: frozen.trevos.map(Math.sqrt) },
  ).probability;
  const fullHistoryProbability = selected.historical ??
    evaluateBatchCoverage(lottery, selected.batch.games, frozen).probability;
  return {
    batch: selected.batch,
    coverage: {
      favorableResults: selected.uniform.coveredMass,
      totalResults: selected.uniform.totalResults,
      minimum: Math.min(selected.minimum, mildHistoryProbability, fullHistoryProbability),
      maximum: Math.max(selected.uniform.maximum, mildHistoryProbability, fullHistoryProbability),
      mildHistoryProbability,
      fullHistoryProbability,
      historyEnabled: Boolean(weights),
      manualPreference: Boolean(options.manual),
    },
  };
}

/** Medida de cobertura que acompanha um lote de jogos avulsos. */
export type BatchCoverage = ReturnType<typeof suggestCoveredBatch>['coverage'];
