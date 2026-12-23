import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Draw, Lottery } from '../../types/domain';
import { DrawWeights, subsetMass } from '../batchOdds';
import {
  EVIDENCE_MAX_CONTESTS,
  EVIDENCE_REGISTERED_ON,
  EVIDENCE_THRESHOLD,
  FROZEN_EVIDENCE_MODELS,
} from '../evidence/preregistration';
import { binomial } from '../hypergeometric';
import { lotteryRules } from '../prizeRules';
import { fittedWeights } from '../suggestionModel';

type Row = [number, string, number[], number[]?];

const rowsOf = (lottery: Lottery): Row[] =>
  JSON.parse(readFileSync(new URL(`../../data/history/${lottery}.json`, import.meta.url), 'utf8'));

const toDraw = (lottery: Lottery, [contestNumber, date, numbers, trevos]: Row): Draw =>
  ({ lottery, contestNumber, date, numbers, trevos });

/** Porte de `pesos` em `docs/estudos/previsibilidade-v2/anomalia.py`. */
function shrunkFrequency(draws: readonly number[][], universe: number, drawn: number): number[] {
  const expected = (draws.length * drawn) / universe;
  const counts = new Array<number>(universe).fill(0);
  for (const label of draws.flat()) counts[label - 1]++;
  const relative = counts.map((count) => count / expected - 1);
  const mean = relative.reduce((sum, value) => sum + value, 0) / universe;
  const variance = relative.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (universe - 1);
  const noise = (1 - drawn / universe) / expected;
  const persistent = Math.max(0, variance - noise);
  return relative.map((value) => 1 + value * (persistent / (persistent + noise)));
}

function expectSameWeights(actual: readonly number[], expected: readonly number[]): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((weight, index) => expect(weight).toBeCloseTo(expected[index], 12));
}

const LOTTERIES = [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA];

describe('pré-registro da trava por evidência', () => {
  it('mantém os limites publicados no protocolo', () => {
    expect(EVIDENCE_THRESHOLD).toBe(60);
    expect(EVIDENCE_MAX_CONTESTS).toBe(2000);
    expect(EVIDENCE_REGISTERED_ON).toBe('2026-12-22');
  });

  it.each(LOTTERIES)('%s: ajuste usa o histórico registrado e termina antes da contagem', (lottery) => {
    const model = FROZEN_EVIDENCE_MODELS[lottery];
    const prefix = rowsOf(lottery).slice(0, model.training.lastContest);
    expect(prefix.at(-1)?.[0]).toBe(model.training.lastContest);
    expect(createHash('sha256').update(JSON.stringify(prefix)).digest('hex')).toBe(model.historySha256);
    expect(model.afterContest).toBe(model.training.lastContest);
    if (model.afterDate) expect(prefix.at(-1)![1] <= model.afterDate).toBe(true);
  });

  it.each(LOTTERIES)('%s: há um peso positivo por dezena e por trevo', (lottery) => {
    const { weights } = FROZEN_EVIDENCE_MODELS[lottery];
    const rules = lotteryRules(lottery);
    expect(weights.numbers).toHaveLength(rules.numberUniverse);
    expect(weights.trevos).toHaveLength(rules.trevoUniverse);
    expect([...weights.numbers, ...weights.trevos].every((weight) => weight > 0)).toBe(true);
  });

  it.each([Lottery.MAIS_MILIONARIA, Lottery.QUINA])('%s: pesos são os da função do gerador', (lottery) => {
    const { training, weights } = FROZEN_EVIDENCE_MODELS[lottery];
    const recomputed = fittedWeights(
      lottery, rowsOf(lottery).slice(0, training.lastContest).map((row) => toDraw(lottery, row)),
    );
    expectSameWeights(weights.numbers, recomputed.numbers);
    expectSameWeights(weights.trevos, recomputed.trevos);
  });

  it('Mega-Sena: pesos e placar coincidem com confirmar.py', () => {
    const rows = rowsOf(Lottery.MEGA_SENA);
    const { training, weights, afterContest } = FROZEN_EVIDENCE_MODELS[Lottery.MEGA_SENA];
    const fit = rows.slice(training.firstContest - 1, training.lastContest).map((row) => row[2]);
    expectSameWeights(weights.numbers, shrunkFrequency(fit, 60, 6));

    // `placar.json`: concursos 3.064 a 3.099.
    const placar = JSON.parse(readFileSync(
      new URL('../../../../docs/estudos/previsibilidade-v2/placar.json', import.meta.url), 'utf8',
    ));
    const perContest = binomial(60, 6) / subsetMass((weights as DrawWeights).numbers, 6)[6];
    const evidence = rows
      .filter(([contest]) => contest > afterContest && contest <= placar.ultimo[0])
      .reduce((product, [, , numbers]) =>
        product * perContest * numbers.reduce((p, n) => p * weights.numbers[n - 1], 1), 1);
    expect(evidence).toBeCloseTo(placar.evidencia_E, 9);
  });
});
