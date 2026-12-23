import { analyzeBacktest } from '../engine/backtestAnalyzer';
import { MonteCarloBankrollResult, monteCarloBankroll } from '../engine/bankrollSimulation';
import { frequencyFairnessTest, gapTest, serialCorrelationTest } from '../engine/fairnessTests';
import { createSeededRandom } from '../engine/random';
import { BenchmarkResult, runStrategyBenchmark } from '../engine/strategyBenchmark';
import { multiCutWalkForward, StabilityAnalysis, stabilityAnalysis } from '../engine/walkForwardMulti';
import { Draw, Lottery } from '../types/domain';

/**
 * Web Worker dos cálculos pesados da Análise Avançada.
 *
 * WHY separado de `backtest.worker.ts`: aquele é carregado na tela inicial.
 * Juntar aqui o walk-forward, as oito estratégias e a simulação de banca
 * aumentaria o que a tela inicial baixa sem que ela use nada disso.
 */

/** Concursos finais usados na validação do benchmark e da simulação de banca. */
export const RECENT_CONTESTS = 20;

interface RequestBase {
  lottery: Lottery;
  draws: Draw[];
  /** Semente opcional, para resultado reproduzível. A tela não a usa. */
  seed?: number;
}

export type AdvancedRequest =
  | (RequestBase & { kind: 'fairness' })
  | (RequestBase & { kind: 'benchmark'; gamesPerContest: number })
  | (RequestBase & {
      kind: 'bankroll';
      gamesPerContest: number;
      initialBankroll: number;
      ticketCost: number;
      prizeTable: Record<string, number>;
    });

export interface FairnessResult {
  frequency: ReturnType<typeof frequencyFairnessTest>;
  serial: ReturnType<typeof serialCorrelationTest>;
  /** Os 5 maiores desvios de intervalo. */
  gaps: ReturnType<typeof gapTest>;
  stability: StabilityAnalysis;
}

export interface AdvancedResults {
  fairness: FairnessResult;
  benchmark: BenchmarkResult;
  bankroll: MonteCarloBankrollResult;
}

export type AdvancedKind = keyof AdvancedResults;

export type AdvancedResponse =
  | { ok: true; value: AdvancedResults[AdvancedKind] }
  | { ok: false; message: string };

/** Núcleo puro do worker, testável sem `self`. */
export function computeAdvanced<K extends AdvancedKind>(
  request: Extract<AdvancedRequest, { kind: K }>,
): AdvancedResults[K];
export function computeAdvanced(request: AdvancedRequest): AdvancedResults[AdvancedKind] {
  const { lottery, draws, seed } = request;
  switch (request.kind) {
    case 'fairness':
      return {
        frequency: frequencyFairnessTest(draws, lottery),
        serial: serialCorrelationTest(draws, lottery),
        gaps: gapTest(draws, lottery)
          .sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore))
          .slice(0, 5),
        stability: stabilityAnalysis(
          multiCutWalkForward(draws, lottery, { seed }, { stepMonths: 6, minValidation: 15 }),
        ),
      };
    case 'benchmark': {
      const history = [...draws].sort((a, b) => a.date.localeCompare(b.date));
      const validationSize = Math.min(RECENT_CONTESTS, Math.floor(history.length * 0.1));
      return runStrategyBenchmark(
        history.slice(0, history.length - validationSize),
        history.slice(history.length - validationSize),
        lottery,
        { gamesPerContest: request.gamesPerContest, simulationRounds: 50, seed },
      );
    }
    case 'bankroll': {
      const history = [...draws].sort((a, b) => a.contestNumber - b.contestNumber);
      const validation = history.slice(-RECENT_CONTESTS);
      const performances = analyzeBacktest(
        history.slice(0, -RECENT_CONTESTS),
        lottery,
        50,
        seed === undefined ? {} : { random: createSeededRandom(seed) },
      );
      return monteCarloBankroll(
        {
          initialBankroll: request.initialBankroll,
          ticketCost: request.ticketCost,
          gamesPerWeek: request.gamesPerContest,
          weeks: validation.length,
          strategy: 'tier-weighted',
        },
        validation,
        lottery,
        performances,
        request.prizeTable,
        100,
        seed,
      );
    }
  }
}

// Só registra o listener dentro de um worker de verdade; o teste importa o módulo no Node.
if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (event: MessageEvent<AdvancedRequest>) => {
    let response: AdvancedResponse;
    try {
      response = { ok: true, value: computeAdvanced(event.data) };
    } catch (error) {
      response = { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
    self.postMessage(response);
  };
}
