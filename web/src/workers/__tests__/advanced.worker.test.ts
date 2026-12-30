import { describe, expect, it } from 'vitest';
import { analyzeBacktest } from '../../engine/backtestAnalyzer';
import { monteCarloBankroll } from '../../engine/bankrollSimulation';
import { honestHistory } from '../../engine/calibration/honestHistory';
import { frequencyFairnessTest, serialCorrelationTest } from '../../engine/fairnessTests';
import { runReplicates } from '../../engine/integerKernel';
import { planNullTest } from '../../engine/nullTest';
import { lotteryRules } from '../../engine/prizeRules';
import { createSeededRandom } from '../../engine/random';
import { runStrategyBenchmark } from '../../engine/strategyBenchmark';
import { multiCutWalkForward, stabilityAnalysis } from '../../engine/walkForwardMulti';
import { Draw, Lottery } from '../../types/domain';
import { computeAdvanced, fairnessInParts, partsFor } from '../advanced.worker';

const SEED = 20261223;

/** 150 concursos quinzenais, quase seis anos, sorteados com semente fixa. */
function history(lottery: Lottery): Draw[] {
  const rules = lotteryRules(lottery);
  const random = createSeededRandom(7);
  const pick = (universe: number, size: number): number[] => {
    const numbers = new Set<number>();
    while (numbers.size < size) numbers.add(random.nextInt(universe) + 1);
    return [...numbers].sort((a, b) => a - b);
  };
  return Array.from({ length: 150 }, (_, index) => ({
    lottery,
    contestNumber: index + 1,
    date: new Date(Date.UTC(2021, 0, 2 + index * 14)).toISOString().slice(0, 10),
    numbers: pick(rules.numberUniverse, rules.numbersPerBet),
    ...(rules.trevoUniverse > 0 ? { trevos: pick(rules.trevoUniverse, 2) } : {}),
  }));
}

describe.each(Object.values(Lottery))('computeAdvanced em %s', (lottery) => {
  const draws = history(lottery);

  it('fairness: mesmos resultados das funções do motor com a mesma semente', () => {
    const result = computeAdvanced<'fairness'>({ kind: 'fairness', lottery, draws, seed: SEED });

    expect(result.frequency).toEqual(frequencyFairnessTest(draws, lottery));
    expect(result.serial).toEqual(serialCorrelationTest(draws, lottery));
    expect(result.gaps).toHaveLength(5);
    expect(result.stability).toEqual(
      stabilityAnalysis(multiCutWalkForward(draws, lottery, { seed: SEED }, { stepMonths: 6, minValidation: 15 })),
    );
    expect(result.stability.totalCuts).toBeGreaterThan(0);
  });

  it('benchmark: valida nos 10% finais por data, mesmo com o histórico fora de ordem', () => {
    const input = { kind: 'benchmark', lottery, gamesPerContest: 2, seed: SEED } as const;
    const expected = runStrategyBenchmark(draws.slice(0, 135), draws.slice(135), lottery, {
      gamesPerContest: 2,
      simulationRounds: 50,
      seed: SEED,
    });

    expect(computeAdvanced<'benchmark'>({ ...input, draws })).toEqual(expected);
    expect(computeAdvanced<'benchmark'>({ ...input, draws: [...draws].reverse() })).toEqual(expected);
  });

  it('banca: simula os 20 concursos mais recentes com o treino anterior', () => {
    const prizeTable = { faixa: 100 };
    const expected = monteCarloBankroll(
      { initialBankroll: 1000, ticketCost: 6, gamesPerWeek: 2, weeks: 20, strategy: 'tier-weighted' },
      draws.slice(-20),
      lottery,
      analyzeBacktest(draws.slice(0, -20), lottery, 50, { random: createSeededRandom(SEED) }),
      prizeTable,
      100,
      SEED,
    );

    expect(
      computeAdvanced<'bankroll'>({
        kind: 'bankroll', lottery, draws, gamesPerContest: 2, initialBankroll: 1000, ticketCost: 6, prizeTable, seed: SEED,
      }),
    ).toEqual(expected);
  });
});

describe('fairness dividido entre workers', () => {
  const request = { kind: 'fairness', lottery: Lottery.QUINA, draws: history(Lottery.QUINA), seed: SEED } as const;
  const whole = computeAdvanced<'fairness'>(request);

  it('dá o mesmo resultado que o cálculo inteiro, com as partes fora de ordem', async () => {
    const seen: number[] = [];
    const result = await fairnessInParts(request, 3, async (part) => {
      await new Promise((resolve) => setTimeout(resolve, (3 - part.part!.index) * 5));
      seen.push(part.part!.index);
      return computeAdvanced<'walkForward'>(part);
    });
    expect(seen).toEqual([2, 1, 0]);
    expect(result).toEqual(whole);
  });

  it('refaz tudo sem dividir quando uma parte falha', async () => {
    const result = await fairnessInParts(request, 3, async (part) => {
      if (part.part!.index === 1) throw new Error('worker não abriu');
      return computeAdvanced<'walkForward'>(part);
    });
    expect(result).toEqual(whole);
  });

  it('divide só históricos longos e deixa um núcleo livre', () => {
    expect(partsFor(417, 8)).toBe(1);
    expect(partsFor(3099, 8)).toBe(7);
    expect(partsFor(3099, 32)).toBe(8);
    expect(partsFor(3099, 1)).toBe(1);
  });
});

it('nullTestPart devolve os totais das repetições pedidas', () => {
  const { problem } = planNullTest(Lottery.QUINA, honestHistory(Lottery.QUINA, 400, SEED));
  expect(computeAdvanced<'nullTestPart'>({ kind: 'nullTestPart', problem, first: 3, count: 2 })).toEqual(
    runReplicates(problem, 0, 5).slice(15),
  );
});
