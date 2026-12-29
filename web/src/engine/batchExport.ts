import { GameBatch } from '../types/domain';
import { concreteBatchOdds } from './batchOdds';
import { corroborateExportedBatch } from './exportCorroboration';
import { ExportFraming, formatExportFooter } from './exportFraming';
import { hasTrevos } from './prizeRules';
import type { BatchCoverage } from './suggestionModel';

/** Chance de algum prêmio dos jogos do lote, ou `undefined` se o cálculo não se aplica. */
function anyPrizeProbability(batch: GameBatch): number | undefined {
  try {
    return concreteBatchOdds(
      batch.lottery,
      batch.games.map((game) => game.numbers),
      hasTrevos(batch.lottery) ? batch.games.map((game) => game.trevoDuplas ?? []) : undefined,
    ).anyPrizeProbability;
  } catch {
    return undefined;
  }
}

/** O que o texto copiado declara sobre o lote: contrato do fechamento ou cobertura conferida. */
export function batchFraming({ batch, coverage, requestedGames }: {
  batch: GameBatch;
  coverage?: BatchCoverage;
  requestedGames: number;
}): ExportFraming {
  if (batch.closure) {
    return {
      mode: 'fechamento',
      guarantee: batch.closure.guarantee,
      poolSize: batch.closure.poolSize,
      gamesCount: batch.games.length,
    };
  }
  const confirmed = corroborateExportedBatch(batch.lottery, batch.games).corroborated;
  return {
    mode: 'avulsos',
    anyPrizeProbability: confirmed ? anyPrizeProbability(batch) : undefined,
    favorableResults: confirmed ? coverage?.favorableResults : undefined,
    totalResults: confirmed ? coverage?.totalResults : undefined,
    history: coverage?.manualPreference ? 'manual' : coverage?.historyEnabled ? 'enabled' : 'disabled',
    requestedGames,
    deliveredGames: batch.games.length,
    corroboration: confirmed ? 'confirmed' : 'failed',
  };
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** Lote inteiro para a área de transferência: um jogo por linha e o rodapé uma vez só. */
export function formatBatchExport(title: string, batch: GameBatch, framing: ExportFraming): string {
  const lines = batch.games.map((game, index) => {
    const trevos = hasTrevos(batch.lottery) && game.trevoDuplas?.length
      ? ` | Trevos ${game.trevoDuplas.map((pair) => pair.join('-')).join(', ')}`
      : '';
    return `Jogo ${pad(index + 1)}: ${game.numbers.map(pad).join(' ')}${trevos}`;
  });
  return `${title}\n\n${lines.join('\n')}\n\n${formatExportFooter(framing)}`;
}
