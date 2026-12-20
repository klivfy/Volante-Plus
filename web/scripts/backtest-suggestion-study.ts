/**
 * Execução retrospectiva do protocolo v1 de ligação entre backtesting e sugestão.
 * Rodar só depois do commit do protocolo.
 *
 *   npx vite-node scripts/backtest-suggestion-study.ts
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadHistorySeed } from '../src/data/history';
import { analyzeBacktest, analyzeTrevoBacktest } from '../src/engine/backtestAnalyzer';
import { runBacktest, simulateValidation } from '../src/engine/backtestEngine';
import { evaluateBatchCoverage } from '../src/engine/batchOdds';
import { generateGames } from '../src/engine/gameGenerator';
import { expectedNumberHits } from '../src/engine/hypergeometric';
import { hypergeometricStdDev } from '../src/engine/powerAnalysis';
import { classifyHits, hasTrevos, lotteryRules } from '../src/engine/prizeRules';
import { createSeededRandom, RandomSource } from '../src/engine/random';
import { suggestCoveredBatch, validateCoverageHistory } from '../src/engine/suggestionModel';
import { Draw, GameBatch, Lottery, NumberPerformance, TrevoStrategy } from '../src/types/domain';

const LOTTERIES = [Lottery.MEGA_SENA, Lottery.QUINA, Lottery.MAIS_MILIONARIA] as const;
const SEED = 20261220;
const HELD_SEEDS = Array.from({ length: 20 }, (_, i) => SEED + i);
const CONTROL_SEEDS = Array.from({ length: 16 }, (_, i) => SEED + i);
const POSITIVE_SEED = 20261309;
const GAMES = 4;

function splitHistory(history: Draw[]) {
  const cutoff = Math.floor(history.length * 0.75);
  const training = history.slice(0, cutoff);
  const lastTrainingDate = training.reduce((latest, draw) => (draw.date > latest ? draw.date : latest), '');
  const validation = history.slice(cutoff).filter((draw) => draw.date > lastTrainingDate);
  return { training, validation };
}

function uniformPerformances(universe: number): NumberPerformance[] {
  return Array.from({ length: universe }, (_, i) => ({
    number: i + 1,
    weight: 1,
    hitCount: 0,
    simulatedHitRate: 0,
    tier: 'mid' as const,
  }));
}

function batchPrize(batch: GameBatch, draw: Draw): boolean {
  return batch.games.some((game) => {
    const hits = game.numbers.filter((number) => draw.numbers.includes(number)).length;
    if (!hasTrevos(batch.lottery)) return classifyHits(batch.lottery, hits) !== null;
    return (game.trevoDuplas ?? []).some((pair) => {
      const trevoHits = pair.filter((trevo) => draw.trevos?.includes(trevo)).length;
      return classifyHits(batch.lottery, hits, trevoHits) !== null;
    });
  });
}

function scoreHeld(batch: GameBatch, validation: Draw[]) {
  let prizedContests = 0;
  let hitSum = 0;
  let games = 0;
  for (const draw of validation) {
    if (batchPrize(batch, draw)) prizedContests++;
    for (const game of batch.games) {
      hitSum += game.numbers.filter((number) => draw.numbers.includes(number)).length;
      games++;
    }
  }
  return {
    prizedContests,
    prizeRate: validation.length ? prizedContests / validation.length : 0,
    meanHits: games ? hitSum / games : 0,
  };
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

function contestPrizes(
  lottery: Lottery,
  performances: NumberPerformance[],
  trevos: NumberPerformance[],
  validation: Draw[],
  games: number,
  seed: number,
): boolean[] {
  const random = createSeededRandom(seed);
  return validation.map((draw) => {
    const batch = generateGames(lottery, games, performances, {
      random,
      trevoPerformances: trevos,
    });
    return batchPrize(batch, draw);
  });
}

function sampleCombo(universe: number, drawn: number, random: RandomSource): number[] {
  const pool = Array.from({ length: universe }, (_, i) => i + 1);
  for (let i = 0; i < drawn; i++) {
    const j = i + random.nextInt(universe - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, drawn).sort((a, b) => a - b);
}

function syntheticHistory(lottery: Lottery, contests: number, seed: number, forced?: number[]): Draw[] {
  const rules = lotteryRules(lottery);
  const random = createSeededRandom(seed);
  const draws: Draw[] = [];
  const start = Date.UTC(2020, 0, 1);
  for (let i = 0; i < contests; i++) {
    const force = forced && random.nextFloat() < 0.4;
    const numbers = force ? [...forced] : sampleCombo(rules.numberUniverse, rules.numbersDrawn, random);
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    draws.push({
      lottery,
      contestNumber: i + 1,
      date,
      numbers,
      ...(rules.trevosDrawn
        ? { trevos: sampleCombo(rules.trevoUniverse, rules.trevosDrawn, random) }
        : {}),
    });
  }
  return draws;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function jaccard(a: Set<number>, b: Set<number>): number {
  let inter = 0;
  for (const value of a) if (b.has(value)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 1 : inter / union;
}

function topSet(performances: NumberPerformance[]): Set<number> {
  return new Set(performances.filter((row) => row.tier === 'top').map((row) => row.number));
}

function relabel(lottery: Lottery, games: GameBatch['games']) {
  const universe = lotteryRules(lottery).numberUniverse;
  return games.map((game) => ({
    ...game,
    numbers: game.numbers.map((number) => ((number + 6) % universe) + 1).sort((a, b) => a - b),
  }));
}

async function runControls() {
  const negative = [];
  let alarms = 0;
  for (const lottery of LOTTERIES) {
    let lotteryAlarms = 0;
    for (const seed of CONTROL_SEEDS) {
      const history = syntheticHistory(lottery, 400, seed);
      const { training, validation } = splitHistory(history);
      const rules = lotteryRules(lottery);
      const randomA = createSeededRandom(seed);
      const performances = analyzeBacktest(training, lottery, 200, { random: randomA });
      const trevos = analyzeTrevoBacktest(training, lottery, 200, { random: randomA });
      const driven = contestPrizes(lottery, performances, trevos, validation, GAMES, seed);
      const uniform = contestPrizes(
        lottery,
        uniformPerformances(rules.numberUniverse),
        uniformPerformances(rules.trevoUniverse),
        validation,
        GAMES,
        seed + 17,
      );
      let drivenOnly = 0;
      let uniformOnly = 0;
      for (let i = 0; i < validation.length; i++) {
        drivenOnly += Number(driven[i] && !uniform[i]);
        uniformOnly += Number(uniform[i] && !driven[i]);
      }
      const p = pairedUpperTail(drivenOnly, uniformOnly);
      const alarm = drivenOnly > uniformOnly && p <= 0.05;
      if (alarm) {
        lotteryAlarms++;
        alarms++;
      }
      negative.push({ lottery, seed, drivenOnly, uniformOnly, p, alarm });
    }
    if (lotteryAlarms > 2) {
      throw new Error(`Controle negativo falhou em ${lottery}: ${lotteryAlarms} alarmes.`);
    }
  }

  const positiveHistory = syntheticHistory(Lottery.MEGA_SENA, 400, POSITIVE_SEED, [1, 2, 3, 4, 5, 6]);
  const half = Math.floor(positiveHistory.length * 0.5);
  const training = positiveHistory.slice(0, half);
  const validation = positiveHistory.slice(half);
  const driven = runBacktest(Lottery.MEGA_SENA, training, validation, {
    gamesPerContest: GAMES,
    seed: POSITIVE_SEED,
  });
  const uniformSim = simulateValidation(
    Lottery.MEGA_SENA,
    uniformPerformances(60),
    [],
    validation,
    GAMES,
    TrevoStrategy.ECONOMICO,
    createSeededRandom(POSITIVE_SEED + 1),
  );
  const uniformMean = mean(uniformSim.hitsPerGame);
  if (!(driven.stats.mean > uniformMean)) {
    throw new Error(
      `Controle positivo falhou: backtesting ${driven.stats.mean} não superou uniforme ${uniformMean}.`,
    );
  }

  const sample = await loadHistorySeed(Lottery.MEGA_SENA);
  const suggested = suggestCoveredBatch(Lottery.MEGA_SENA, GAMES, sample, {
    random: createSeededRandom(SEED),
  });
  const original = evaluateBatchCoverage(Lottery.MEGA_SENA, suggested.batch.games);
  const shifted = evaluateBatchCoverage(Lottery.MEGA_SENA, relabel(Lottery.MEGA_SENA, suggested.batch.games));
  const coverageDelta = Math.abs(original.probability - shifted.probability);
  if (coverageDelta > 1e-12) {
    throw new Error(`Invariância de cobertura falhou: diferença ${coverageDelta}.`);
  }

  return {
    negativePanels: negative.length,
    negativeAlarms: alarms,
    positiveDrivenMeanHits: driven.stats.mean,
    positiveUniformMeanHits: uniformMean,
    coverageDelta,
  };
}

function heldSummary(
  lottery: Lottery,
  training: Draw[],
  validation: Draw[],
  manual: boolean,
) {
  const rules = lotteryRules(lottery);
  const performances = manual
    ? analyzeBacktest(training, lottery, 200, { random: createSeededRandom(SEED) })
    : undefined;
  const trevos = manual
    ? analyzeTrevoBacktest(training, lottery, 200, { random: createSeededRandom(SEED) })
    : undefined;
  const rows = HELD_SEEDS.map((seed) => {
    const suggestion = suggestCoveredBatch(lottery, GAMES, training, {
      random: createSeededRandom(seed),
      manual: manual && performances ? { numbers: performances, trevos: trevos ?? [] } : undefined,
    });
    const scored = scoreHeld(suggestion.batch, validation);
    const coverage = evaluateBatchCoverage(lottery, suggestion.batch.games);
    const disjoint = new Set(suggestion.batch.games.flatMap((game) => game.numbers)).size
      === suggestion.batch.games.reduce((sum, game) => sum + game.numbers.length, 0);
    return {
      seed,
      ...scored,
      coverage: coverage.probability,
      games: suggestion.batch.games.length,
      disjoint,
      historyEnabled: suggestion.coverage.historyEnabled,
      manualPreference: suggestion.coverage.manualPreference,
    };
  });
  const uniformRows = HELD_SEEDS.map((seed) => {
    const batch = generateGames(lottery, GAMES, uniformPerformances(rules.numberUniverse), {
      random: createSeededRandom(seed),
      trevoPerformances: uniformPerformances(rules.trevoUniverse),
      strategy: 'FREQUENCY_TIERS',
    });
    return { seed, ...scoreHeld(batch, validation), coverage: evaluateBatchCoverage(lottery, batch.games).probability };
  });
  return {
    manual,
    seeds: rows.length,
    meanPrizeRate: mean(rows.map((row) => row.prizeRate)),
    minPrizeRate: Math.min(...rows.map((row) => row.prizeRate)),
    maxPrizeRate: Math.max(...rows.map((row) => row.prizeRate)),
    meanHits: mean(rows.map((row) => row.meanHits)),
    meanCoverage: mean(rows.map((row) => row.coverage)),
    coverageMin: Math.min(...rows.map((row) => row.coverage)),
    coverageMax: Math.max(...rows.map((row) => row.coverage)),
    allDisjoint: rows.every((row) => row.disjoint),
    historyEnabledAny: rows.some((row) => row.historyEnabled),
    uniformMeanPrizeRate: mean(uniformRows.map((row) => row.prizeRate)),
    uniformMeanHits: mean(uniformRows.map((row) => row.meanHits)),
    rows,
  };
}

async function main() {
  const started = Date.now();
  const controls = await runControls();
  const lotteries = [];

  for (const lottery of LOTTERIES) {
    const history = await loadHistorySeed(lottery);
    const { training, validation } = splitHistory(history);
    const rules = lotteryRules(lottery);
    const expected = expectedNumberHits(lottery);
    const coverage = validateCoverageHistory(lottery, GAMES, training, validation);
    const production = runBacktest(lottery, training, validation, {
      gamesPerContest: GAMES,
      seed: SEED,
    });
    const uniform = simulateValidation(
      lottery,
      uniformPerformances(rules.numberUniverse),
      uniformPerformances(rules.trevoUniverse),
      validation,
      GAMES,
      TrevoStrategy.ECONOMICO,
      createSeededRandom(SEED + 3),
    );
    const drivenPerformances = analyzeBacktest(training, lottery, 200, { random: createSeededRandom(SEED) });
    const drivenTrevos = analyzeTrevoBacktest(training, lottery, 200, { random: createSeededRandom(SEED) });
    const loads = [2, 4, 8].map((games) => {
      const driven = runBacktest(lottery, training, validation, { gamesPerContest: games, seed: SEED });
      const baseline = simulateValidation(
        lottery,
        uniformPerformances(rules.numberUniverse),
        uniformPerformances(rules.trevoUniverse),
        validation,
        games,
        TrevoStrategy.ECONOMICO,
        createSeededRandom(SEED + 5),
      );
      const drivenFlags = contestPrizes(lottery, drivenPerformances, drivenTrevos, validation, games, SEED);
      const uniformFlags = contestPrizes(
        lottery,
        uniformPerformances(rules.numberUniverse),
        uniformPerformances(rules.trevoUniverse),
        validation,
        games,
        SEED,
      );
      let drivenOnly = 0;
      let uniformOnly = 0;
      for (let i = 0; i < validation.length; i++) {
        drivenOnly += Number(drivenFlags[i] && !uniformFlags[i]);
        uniformOnly += Number(uniformFlags[i] && !drivenFlags[i]);
      }
      return {
        games,
        drivenPrizeRate: driven.prizedContests / driven.validationDraws,
        uniformPrizeRate: baseline.prizedContests / validation.length,
        drivenMeanHits: driven.stats.mean,
        uniformMeanHits: mean(baseline.meanHitsPerContest),
        drivenPrizedContests: driven.prizedContests,
        uniformPrizedContests: baseline.prizedContests,
        pairedDrivenContests: drivenFlags.filter(Boolean).length,
        pairedUniformContests: uniformFlags.filter(Boolean).length,
        drivenOnly,
        uniformOnly,
        pairedPValue: pairedUpperTail(drivenOnly, uniformOnly),
      };
    });

    const stability = [0, 50, 200, 1000].map((rounds) => {
      const sets = Array.from({ length: 12 }, (_, i) =>
        topSet(analyzeBacktest(training, lottery, rounds, { random: createSeededRandom(SEED + i) })),
      );
      const overlaps = sets.slice(1).map((set, i) => jaccard(sets[i], set));
      return { rounds, meanJaccard: mean(overlaps), minJaccard: Math.min(...overlaps) };
    });

    const contestStd = production.stats.stdDeviation;
    const contestSe = contestStd / Math.sqrt(validation.length);
    const power = {
      validationContests: validation.length,
      contestStd,
      contestStandardError: contestSe,
      detectableContestMeanShiftAt80: (1.95996398454 + 0.84162123357) * contestSe,
      hypergeometricStdPerGame: hypergeometricStdDev(lottery),
      note: 'O erro-padrão usa o concurso como unidade. Jogos do mesmo concurso não entram como observações independentes.',
    };
    const uniformDispersion = Array.from({ length: 20 }, (_, i) => {
      const sim = simulateValidation(
        lottery,
        uniformPerformances(rules.numberUniverse),
        uniformPerformances(rules.trevoUniverse),
        validation,
        GAMES,
        TrevoStrategy.ECONOMICO,
        createSeededRandom(SEED + 100 + i),
      );
      return sim.prizedContests;
    });

    const fullSuggestion = suggestCoveredBatch(lottery, GAMES, history, {
      random: createSeededRandom(SEED),
    });

    lotteries.push({
      lottery,
      contests: history.length,
      lastContest: history.at(-1)?.contestNumber,
      lastDate: history.at(-1)?.date,
      training: training.length,
      validation: validation.length,
      expectedMeanHits: expected,
      coverageValidation: coverage,
      productionBacktest: {
        meanHits: production.stats.mean,
        prizeRate: production.prizeRate,
        prizedContests: production.prizedContests,
        validationDraws: production.validationDraws,
        generationStrategy: production.generationStrategy,
      },
      uniformBacktest: {
        meanHits: mean(uniform.hitsPerGame),
        prizedContests: uniform.prizedContests,
        prizeRate: uniform.prizedContests / validation.length,
      },
      suggestionDefault: heldSummary(lottery, training, validation, false),
      suggestionManual: heldSummary(lottery, training, validation, true),
      loads,
      stability,
      power,
      uniformPrizedContestsBySeed: {
        min: Math.min(...uniformDispersion),
        max: Math.max(...uniformDispersion),
        mean: mean(uniformDispersion),
        values: uniformDispersion,
      },
      productionSuggestionOnFullHistory: {
        historyEnabled: fullSuggestion.coverage.historyEnabled,
        validation: fullSuggestion.validation,
      },
    });
  }

  const report = {
    protocol: 'docs/estudos/backtest-sugestao/protocolo.md',
    protocolCommit: 'a22ff4a',
    seed: SEED,
    provenance: 'third_party_mirror',
    controls,
    lotteries,
    elapsedMs: Date.now() - started,
  };
  const out = resolve(process.cwd(), '../docs/estudos/backtest-sugestao/resultados.json');
  writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    controls,
    elapsedMs: report.elapsedMs,
    summary: lotteries.map((row) => ({
      lottery: row.lottery,
      validation: row.validation,
      historyEnabled: row.coverageValidation.historyEnabled,
      pairedP: row.coverageValidation.pairedPValue,
      logGain: row.coverageValidation.meanLogGain,
      backtestMeanHits: row.productionBacktest.meanHits,
      uniformMeanHits: row.uniformBacktest.meanHits,
      expected: row.expectedMeanHits,
      defaultPrizeRate: row.suggestionDefault.meanPrizeRate,
      manualPrizeRate: row.suggestionManual.meanPrizeRate,
      uniformHeldPrizeRate: row.suggestionDefault.uniformMeanPrizeRate,
      loads: row.loads,
      stability: row.stability,
    })),
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
