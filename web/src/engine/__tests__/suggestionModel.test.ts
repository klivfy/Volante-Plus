import { describe, expect, it } from 'vitest';
import { Draw, Lottery, TrevoStrategy } from '../../types/domain';
import { evaluateBatchCoverage, SINGLE_LABEL_STRESS } from '../batchOdds';
import { binomial } from '../hypergeometric';
import { createSeededRandom } from '../random';
import { suggestCoveredBatch, validateCoverageHistory } from '../suggestionModel';

const megaGames = [
  { numbers: [1, 2, 3, 4, 5, 6] },
  { numbers: [7, 8, 9, 10, 11, 12] },
];

describe('cobertura combinatória e sensibilidade', () => {
  it('conta a união dos resultados sem duplicar prêmios de lotes sobrepostos', () => {
    const disjoint = evaluateBatchCoverage(Lottery.MEGA_SENA, megaGames);
    const overlapping = evaluateBatchCoverage(Lottery.MEGA_SENA, [
      megaGames[0], { numbers: [1, 2, 3, 4, 5, 7] },
    ]);
    expect(disjoint.totalResults).toBe(50_063_860);
    expect(disjoint.coveredMass).toBe(43_580);
    expect(overlapping.coveredMass).toBe(35_570);
  });

  it('reproduz os extremos exatos ao perturbar um rótulo dentro ou fora do jogo', () => {
    const games = [megaGames[0]];
    const neutral = evaluateBatchCoverage(Lottery.MEGA_SENA, games);
    const scenarios = [0, 6].flatMap((index) => [-1, 1].map((sign) => {
      const numbers = new Array<number>(60).fill(1);
      numbers[index] += sign * SINGLE_LABEL_STRESS;
      return evaluateBatchCoverage(Lottery.MEGA_SENA, games, { numbers, trevos: [] }).probability;
    }));
    expect(neutral.minimum).toBeCloseTo(Math.min(...scenarios), 14);
    expect(neutral.maximum).toBeCloseTo(Math.max(...scenarios), 14);
    expect(neutral.minimum).toBeLessThan(neutral.probability);
    expect(neutral.maximum).toBeGreaterThan(neutral.probability);
  });

  it('aplica o peso de um trevo às quinze duplas possíveis', () => {
    const games = [{ ...megaGames[0], trevoDuplas: [[1, 2] as [number, number]] }];
    const result = evaluateBatchCoverage(Lottery.MAIS_MILIONARIA, games, {
      numbers: new Array<number>(50).fill(1),
      trevos: [1.02, 1, 1, 1, 1, 1],
    });
    const ways = (hits: number) => binomial(6, hits) * binomial(44, 6 - hits);
    const hitTrevo = (9 + 5 * 0.02) / (15 + 5 * 0.02);
    const expected = (ways(4) + ways(5) + ways(6) + hitTrevo * (ways(2) + ways(3))) /
      binomial(50, 6);
    expect(result.totalResults).toBe(238_360_500);
    expect(result.probability).toBeCloseTo(expected, 14);
  });

  it.each([
    [Lottery.MEGA_SENA, 50_063_860, 87_160],
    [Lottery.QUINA, 24_040_016, 2_770_304],
    [Lottery.MAIS_MILIONARIA, 238_360_500, 78_632_720],
  ] as const)('preserva a cobertura de quatro jogos econômicos na modalidade %s', (lottery, total, covered) => {
    const suggested = suggestCoveredBatch(lottery, 4, [], { random: createSeededRandom(12) });
    expect(suggested.coverage).toMatchObject({
      totalResults: total,
      favorableResults: covered,
      historyEnabled: false,
      manualPreference: false,
    });
    expect(suggested.batch.games).toHaveLength(4);
  });
});

describe('validação temporal pareada', () => {
  const sample = (contestNumber: number, date: string): Draw => ({
    lottery: Lottery.MAIS_MILIONARIA,
    contestNumber,
    date,
    numbers: [11, 12, 13, 19, 23, 41],
    trevos: [1, 2],
  });

  it('exclui concursos do treino, duplicatas, resultados contraditórios à data de corte e trevos inválidos', () => {
    const training = [sample(2, '2026-04-02'), sample(1, '2026-04-01')];
    const future = sample(4, '2026-04-04');
    const validation = [
      future, future, training[0], sample(3, '2026-04-02'),
      { ...sample(5, '2026-04-05'), trevos: [1, 1] },
    ];
    const report = validateCoverageHistory(
      Lottery.MAIS_MILIONARIA, 2, training, validation, TrevoStrategy.COBERTURA_TOTAL,
    );
    expect(report).toEqual(validateCoverageHistory(
      Lottery.MAIS_MILIONARIA, 2, [...training].reverse(), [future], TrevoStrategy.COBERTURA_TOTAL,
    ));
    expect(report.contests).toBe(1);
    expect(report.historyEnabled).toBe(false);
  });

  it('ativa o peso histórico quando uma distorção artificial persiste fora do treino', () => {
    const random = createSeededRandom(12_345);
    const biased: Draw[] = Array.from({ length: 600 }, (_, index) => {
      const picked = new Set<number>();
      while (picked.size < 5) picked.add(1 + random.nextInt(8));
      return {
        lottery: Lottery.QUINA,
        contestNumber: index + 1,
        date: new Date(Date.UTC(2024, 0, index + 1)).toISOString().slice(0, 10),
        numbers: [...picked],
      };
    });
    const suggested = suggestCoveredBatch(Lottery.QUINA, 4, biased, { random: createSeededRandom(7) });
    expect(suggested.validation.contests).toBe(150);
    expect(suggested.validation.historicalPrizes).toBeGreaterThan(suggested.validation.uniformPrizes);
    expect(suggested.validation.pairedPValue).toBeLessThan(0.05);
    expect(suggested.validation.meanLogGain).toBeGreaterThan(0);
    expect(suggested.coverage.historyEnabled).toBe(true);
  });
});
