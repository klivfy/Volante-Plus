import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Draw, GameBatch, Lottery } from '../../types/domain';
import { runBacktest } from '../backtestEngine';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';
import { validateCoverageHistory } from '../suggestionModel';
import { multiCutWalkForward } from '../walkForwardMulti';

/**
 * Nenhum jogo pode depender do concurso que vai avaliá-lo, nem dos seguintes.
 *
 * Método: trocar as dezenas do primeiro concurso avaliado e de todos os
 * posteriores e exigir pesos e jogos idênticos. Cada módulo tem também o
 * controle inverso: com o concurso avaliado dentro do treino, a mesma troca
 * precisa aparecer. Sem ele, o teste passaria mesmo se não enxergasse nada.
 */
const { batches } = vi.hoisted(() => ({ batches: [] as GameBatch[] }));

vi.mock('../gameGenerator', async (importOriginal) => {
  const original = await importOriginal<typeof import('../gameGenerator')>();
  return {
    ...original,
    generateGames: (...args: Parameters<typeof original.generateGames>) => {
      const batch = original.generateGames(...args);
      batches.push(batch);
      return batch;
    },
    // O backtesting gera por aqui. Sem gravar também estes lotes, os testes não os veriam.
    createBatchGenerator: (...args: Parameters<typeof original.createBatchGenerator>) => {
      const next = original.createBatchGenerator(...args);
      return () => {
        const batch = next();
        batches.push(batch);
        return batch;
      };
    },
  };
});

const TOTAL = 240;
const FIRST_EVALUATED = 180;
const LOTTERIES = [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA];

function history(lottery: Lottery): Draw[] {
  const rules = lotteryRules(lottery);
  const random = createSeededRandom(20261222);
  const pick = (universe: number, drawn: number): number[] => {
    const labels = new Set<number>();
    while (labels.size < drawn) labels.add(1 + random.nextInt(universe));
    return [...labels].sort((a, b) => a - b);
  };
  return Array.from({ length: TOTAL }, (_, index) => ({
    lottery,
    contestNumber: index + 1,
    date: new Date(Date.UTC(2024, 0, index + 1)).toISOString().slice(0, 10),
    numbers: pick(rules.numberUniverse, rules.numbersDrawn),
    trevos: pick(rules.trevoUniverse, rules.trevosDrawn),
  }));
}

/**
 * Troca o resultado a partir da posição `from` sempre pelos maiores rótulos.
 * A trava do gerador tem os próprios testes em `prospectiveEvidence.test.ts`.
 */
function tamper(draws: readonly Draw[], from: number): Draw[] {
  const { numberUniverse, trevoUniverse } = lotteryRules(draws[0].lottery);
  return draws.map((draw, index) => index < from ? draw : {
    ...draw,
    numbers: draw.numbers.map((_, position) => numberUniverse - position),
    trevos: draw.trevos?.map((_, position) => trevoUniverse - position),
  });
}

/** Resultado da função e todos os jogos que ela gerou, em ordem. */
function record<T>(run: () => T): { result: T; games: GameBatch['games'][] } {
  batches.length = 0;
  const result = run();
  return { result, games: batches.map((batch) => batch.games) };
}

beforeEach(() => { batches.length = 0; });

describe.each(LOTTERIES)('uso do próprio concurso avaliado: %s', (lottery) => {
  const original = history(lottery);
  const changed = tamper(original, FIRST_EVALUATED);

  it('validateCoverageHistory: os lotes comparados ignoram os concursos de validação', () => {
    const run = (draws: Draw[], cutoff: number) => record(() =>
      validateCoverageHistory(lottery, 4, draws.slice(0, cutoff), draws.slice(cutoff)));
    const before = run(original, FIRST_EVALUATED);
    const after = run(changed, FIRST_EVALUATED);
    expect(after.result.meanLogGain).not.toBe(before.result.meanLogGain);
    expect(after.games).toEqual(before.games);
    // Os pesos vêm só do treino: trocar o concurso seguinte não muda o que o
    // anterior vale, mas trocar um concurso do treino muda.
    const firstOnly = (draws: Draw[], cutoff: number) => validateCoverageHistory(
      lottery, 4, draws.slice(0, cutoff), [original[FIRST_EVALUATED]]).meanLogGain;
    expect(firstOnly(changed, FIRST_EVALUATED)).toBe(firstOnly(original, FIRST_EVALUATED));
    expect(firstOnly(tamper(original, FIRST_EVALUATED - 1), FIRST_EVALUATED))
      .not.toBe(firstOnly(original, FIRST_EVALUATED));
  });

  it('backtestEngine: desempenho e jogos ignoram os concursos de validação', () => {
    const run = (draws: Draw[], cutoff: number) => record(() =>
      runBacktest(lottery, draws.slice(0, cutoff), draws.slice(FIRST_EVALUATED), {
        gamesPerContest: 2, simulationRounds: 5, seed: 11,
      }));
    const before = run(original, FIRST_EVALUATED);
    const after = run(changed, FIRST_EVALUATED);
    expect(before.games.length).toBeGreaterThanOrEqual(TOTAL - FIRST_EVALUATED);
    expect(after.result.hitDistribution).not.toEqual(before.result.hitDistribution);
    expect(after.games).toEqual(before.games);
    expect(after.result.performances).toEqual(before.result.performances);
    expect(after.result.trevoPerformances).toEqual(before.result.trevoPerformances);

    expect(run(changed, FIRST_EVALUATED + 1).result.performances)
      .not.toEqual(run(original, FIRST_EVALUATED + 1).result.performances);
  });

  it('walkForwardMulti: os jogos de um corte ignoram os concursos posteriores a ele', () => {
    // Passo longo: um único corte, na data do concurso 181 (índice 180).
    const run = (draws: Draw[]) => record(() =>
      multiCutWalkForward(draws, lottery, { gamesPerContest: 2, simulationRounds: 5, seed: 13 }, {
        firstCutoffYears: 0.5, stepMonths: 12,
      }));
    const before = run(original);
    expect(before.result).toHaveLength(1);
    const evaluated = original.findIndex((draw) => draw.date > before.result[0].cutoff);
    expect(before.result[0].trainingDraws).toBe(evaluated);

    const after = run(tamper(original, evaluated));
    expect(after.result[0].meanHits).not.toBe(before.result[0].meanHits);
    expect(after.games).toEqual(before.games);

    expect(run(tamper(original, evaluated - 1)).games).not.toEqual(before.games);
  });
});
