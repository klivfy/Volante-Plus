/**
 * Execução retrospectiva do protocolo v1 de confiabilidade do lote exportado.
 * Rodar só depois do commit do protocolo.
 *
 *   npx vite-node scripts/export-reliability-study.ts
 */
import { writeFileSync } from 'node:fs';
import { Lottery } from '../src/types/domain';
import { loadHistorySeed } from '../src/data/history';
import { corroborateExportedBatch } from '../src/engine/exportCorroboration';
import { createSeededRandom } from '../src/engine/random';
import { runStrategyBenchmark } from '../src/engine/strategyBenchmark';
import { suggestCoveredBatch, validateCoverageHistory } from '../src/engine/suggestionModel';

const LOTTERIES = [Lottery.MEGA_SENA, Lottery.QUINA, Lottery.MAIS_MILIONARIA] as const;
const COUNTS = [4, 8] as const;
const SEED = 20261220;

async function main() {
  const controls = corroborateExportedBatch(Lottery.MEGA_SENA, [
    { numbers: [1, 2, 3, 4, 5, 6] },
    { numbers: [7, 8, 9, 10, 11, 12] },
  ]);
  const repeated = corroborateExportedBatch(Lottery.MEGA_SENA, [
    { numbers: [1, 2, 3, 4, 5, 6] },
    { numbers: [6, 5, 4, 3, 2, 1] },
  ]);
  if (!controls.corroborated || repeated.structure.status !== 'fail') {
    throw new Error('Controles do protocolo falharam; interpretação suspensa.');
  }

  const rows = [];
  for (const lottery of LOTTERIES) {
    const history = await loadHistorySeed(lottery);
    const cutoff = Math.floor(history.length * 0.75);
    const training = history.slice(0, cutoff);
    const lastTrainingDate = training.reduce((latest, draw) => (draw.date > latest ? draw.date : latest), '');
    const validation = history.slice(cutoff).filter((draw) => draw.date > lastTrainingDate);

    for (const count of COUNTS) {
      const suggestion = suggestCoveredBatch(lottery, count, history, {
        random: createSeededRandom(SEED),
      });
      const corroboration = corroborateExportedBatch(lottery, suggestion.batch.games);
      const paired = validateCoverageHistory(lottery, count, training, validation);
      rows.push({
        lottery,
        count,
        contests: history.length,
        lastContest: history.at(-1)?.contestNumber ?? null,
        lastDate: history.at(-1)?.date ?? null,
        delivered: suggestion.batch.games.length,
        historyEnabled: suggestion.coverage.historyEnabled,
        exactProbability: corroboration.exactProbability,
        favorableResults: corroboration.favorableResults,
        totalResults: corroboration.totalResults,
        structure: corroboration.structure.status,
        generatingFunction: corroboration.generatingFunction.status,
        generatingDifference: corroboration.generatingFunction.absoluteDifference,
        relabel: corroboration.relabel.status,
        monteCarlo: corroboration.monteCarlo.status,
        monteCarloObserved: corroboration.monteCarlo.observed,
        wilson: [corroboration.monteCarlo.wilsonLower, corroboration.monteCarlo.wilsonUpper],
        corroborated: corroboration.corroborated,
        paired: {
          contests: paired.contests,
          historicalPrizes: paired.historicalPrizes,
          uniformPrizes: paired.uniformPrizes,
          historicalOnly: paired.historicalOnly,
          uniformOnly: paired.uniformOnly,
          pairedPValue: paired.pairedPValue,
          meanLogGain: paired.meanLogGain,
          historyEnabled: paired.historyEnabled,
        },
      });
    }

    const benchmark = runStrategyBenchmark(training, validation, lottery, {
      gamesPerContest: 4,
      seed: SEED,
    });
    rows.push({
      lottery,
      benchmark: benchmark.results.map((result) => ({
        strategy: result.strategy,
        prizeRate: result.prizeRate,
        meanHits: result.meanHits,
        expectedMeanHits: result.expectedMeanHits,
        pValue: result.pValue,
      })),
      bonferroni: benchmark.bonferroni,
    });
  }

  const output = {
    protocol: 'docs/estudos/confiabilidade-exportacao/protocolo.md',
    seed: SEED,
    provenance: 'third_party_mirror',
    controls: { canonicalCorroborated: controls.corroborated, repeatedRejected: repeated.structure.status === 'fail' },
    rows,
  };
  const target = new URL('../../docs/estudos/confiabilidade-exportacao/resultados.json', import.meta.url);
  writeFileSync(target, `${JSON.stringify(output, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
