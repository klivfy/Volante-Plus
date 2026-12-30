import { Draw, Lottery } from '../types/domain';
import { analyzeBacktest } from './backtestAnalyzer';
import { statisticsOf } from './backtestEngine';
import { expectedNumberHits } from './hypergeometric';
import { buildKernelProblem, KernelProblem, RESULT_WORDS, runReplicates } from './integerKernel';
import { empiricalTwoSidedPValue } from './nullCalibration';
import { createSeededRandom } from './random';
import { wilsonInterval95 } from './statUtils';

/**
 * Teste contra o acaso: os pesos do histórico levam a mais acertos, ou a menos,
 * do que os mesmos pesos trocados de dezena ao acaso?
 *
 * Contrato em `docs/calculo-gpu.md`. Os valores abaixo estão registrados em
 * `docs/estudos/teste-contra-o-acaso/protocolo.md` e não mudam depois do resultado.
 */
export const NULL_TEST = {
  seed: 20261230,
  gamesPerContest: 5,
  trainingShare: 0.75,
  analysisRounds: 200,
  /** No estudo registrado. No programa, a quantidade segue a velocidade do computador (`nullTestQueue.ts`). */
  replicates: 20_000,
  minDraws: 400,
  familyAlpha: 0.05,
} as const;

export const NULL_TEST_LOTTERIES: readonly Lottery[] = [Lottery.MEGA_SENA, Lottery.QUINA];

/** Bonferroni: o alfa do conjunto dividido pelas modalidades testadas. */
export const NULL_TEST_ALPHA = NULL_TEST.familyAlpha / NULL_TEST_LOTTERIES.length;

export function supportsNullTest(lottery: Lottery): boolean {
  return NULL_TEST_LOTTERIES.includes(lottery);
}

export interface NullTestPlan {
  lottery: Lottery;
  problem: KernelProblem;
  trainingDraws: number;
  validationDraws: number;
  cutoffDate: string;
  lastContest: number;
}

/**
 * Divide o histórico, mede os pesos só no treino e monta o problema do núcleo.
 *
 * @throws RangeError com modalidade não coberta, histórico curto ou entrada inválida.
 */
export function planNullTest(lottery: Lottery, draws: Draw[], seed: number = NULL_TEST.seed): NullTestPlan {
  if (!supportsNullTest(lottery)) {
    throw new RangeError(`O teste contra o acaso não cobre a modalidade ${lottery}`);
  }
  if (draws.length < NULL_TEST.minDraws) {
    throw new RangeError(
      `O teste contra o acaso exige ao menos ${NULL_TEST.minDraws} concursos (recebido: ${draws.length})`,
    );
  }
  const history = [...draws].sort((a, b) => a.contestNumber - b.contestNumber);
  const cutoffDate = history[Math.floor(NULL_TEST.trainingShare * history.length) - 1].date;
  const training = history.filter((draw) => draw.date <= cutoffDate);
  const validation = history.filter((draw) => draw.date > cutoffDate);

  return {
    lottery,
    problem: buildKernelProblem({
      lottery,
      performances: analyzeBacktest(training, lottery, NULL_TEST.analysisRounds, {
        random: createSeededRandom(seed),
      }),
      validationDraws: validation,
      gamesPerContest: NULL_TEST.gamesPerContest,
      seed,
    }),
    trainingDraws: training.length,
    validationDraws: validation.length,
    cutoffDate,
    lastContest: history[history.length - 1].contestNumber,
  };
}

export interface NullTestResult {
  lottery: Lottery;
  /** Repetições com pesos trocados, sem contar a observada. */
  replicates: number;
  gamesPerContest: number;
  trainingDraws: number;
  validationDraws: number;
  cutoffDate: string;
  lastContest: number;
  /** Acertos por jogo com os pesos do histórico. */
  observedMeanHits: number;
  /** Acertos por jogo esperados pelo modelo teórico. */
  expectedMeanHits: number;
  /** Acertos por jogo com os pesos trocados. */
  nullMeanHits: { mean: number; stdDeviation: number };
  /** Bicaudal, sobre o total de acertos. */
  pValue: number;
  /** Margem de 95% da simulação, sobre a fração de repetições tão distantes quanto a observada. */
  pValueInterval: { lower: number; upper: number };
  /** Fração de apostas premiadas. Informativa, não muda o rótulo. */
  observedPrizeRate: number;
  nullPrizeRate: { mean: number; stdDeviation: number };
  prizePValue: number;
  alpha: number;
  verdict: 'consistente-com-o-acaso' | 'acima-do-nulo' | 'abaixo-do-nulo';
}

/**
 * Resume os totais das repetições 0..R, em ordem.
 *
 * @throws RangeError se faltar alguma repetição ou algum concurso.
 */
export function summarizeNullTest(plan: NullTestPlan, totals: Uint32Array): NullTestResult {
  const { games, contests } = plan.problem;
  const replicates = totals.length / RESULT_WORDS - 1;
  if (!Number.isInteger(replicates) || replicates < 1) {
    throw new RangeError(`Totais incompletos (${totals.length} inteiros)`);
  }
  for (let replicate = 0; replicate <= replicates; replicate++) {
    if (totals[replicate * RESULT_WORDS + 3] !== contests) {
      throw new RangeError(`Repetição ${replicate} incompleta`);
    }
  }

  const bets = contests * games;
  const hits = measure(totals, 0, bets);
  const prizes = measure(totals, 1, bets);
  const extremes = Math.round(hits.pValue * (replicates + 1)) - 1;

  return {
    lottery: plan.lottery,
    replicates,
    gamesPerContest: games,
    trainingDraws: plan.trainingDraws,
    validationDraws: plan.validationDraws,
    cutoffDate: plan.cutoffDate,
    lastContest: plan.lastContest,
    observedMeanHits: hits.observed,
    expectedMeanHits: expectedNumberHits(plan.lottery),
    nullMeanHits: hits.null,
    pValue: hits.pValue,
    pValueInterval: wilsonInterval95(extremes, replicates),
    observedPrizeRate: prizes.observed,
    nullPrizeRate: prizes.null,
    prizePValue: prizes.pValue,
    alpha: NULL_TEST_ALPHA,
    verdict:
      hits.pValue > NULL_TEST_ALPHA
        ? 'consistente-com-o-acaso'
        : hits.observed > hits.null.mean
          ? 'acima-do-nulo'
          : 'abaixo-do-nulo',
  };
}

/** Uma das contagens do núcleo, por aposta. O valor p usa os totais inteiros, sem arredondamento. */
function measure(totals: Uint32Array, word: number, bets: number) {
  const [observed, ...permuted] = Array.from(
    { length: totals.length / RESULT_WORDS },
    (_, replicate) => totals[replicate * RESULT_WORDS + word],
  );
  const { mean, stdDeviation } = statisticsOf(permuted.map((total) => total / bets));
  return {
    observed: observed / bets,
    null: { mean, stdDeviation },
    pValue: empiricalTwoSidedPValue(observed, permuted),
  };
}

/** O teste inteiro na CPU, em uma thread. Usado em testes, calibração e estudo. */
export function runNullTest(
  lottery: Lottery,
  draws: Draw[],
  { replicates = NULL_TEST.replicates, seed }: { replicates?: number; seed?: number } = {},
): NullTestResult {
  if (!Number.isInteger(replicates) || replicates < 1) {
    throw new RangeError(`Repetições deve ser inteiro >= 1 (recebido: ${replicates})`);
  }
  const plan = planNullTest(lottery, draws, seed);
  return summarizeNullTest(plan, runReplicates(plan.problem, 0, replicates + 1));
}
