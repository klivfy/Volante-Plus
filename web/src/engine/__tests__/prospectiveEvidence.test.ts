import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Draw, Lottery } from '../../types/domain';
import { FROZEN_EVIDENCE_MODELS, FrozenEvidenceModel } from '../evidence/preregistration';
import { confirmedWeights, evaluateEvidence } from '../evidence/prospectiveEvidence';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';
import { fittedWeights, suggestCoveredBatch } from '../suggestionModel';

const { checked } = vi.hoisted(() => ({
  checked: { megasena: 0, maismilionaria: 0, quina: 0 } as Record<string, number>,
}));
vi.mock('../evidence/officialCheck', () => ({ OFFICIALLY_CHECKED_THROUGH: checked }));
afterEach(() => { for (const lottery of LOTTERIES) checked[lottery] = 0; });

const LOTTERIES = [Lottery.MEGA_SENA, Lottery.MAIS_MILIONARIA, Lottery.QUINA];

/** Sorteios a partir de `first`; os 6 primeiros rótulos têm peso `bias`. */
function simulate(lottery: Lottery, first: number, count: number, seed: number, bias = 1): Draw[] {
  const rules = lotteryRules(lottery);
  const random = createSeededRandom(seed);
  const pick = (universe: number, drawn: number, weight: number): number[] => {
    const labels = new Set<number>();
    while (labels.size < drawn) {
      const label = 1 + random.nextInt(universe);
      if (label <= 6 || weight === 1 || random.nextFloat() < 1 / weight) labels.add(label);
    }
    return [...labels];
  };
  return Array.from({ length: count }, (_, index) => ({
    lottery,
    contestNumber: first + index,
    date: new Date(Date.UTC(2027, 0, 1 + index)).toISOString().slice(0, 10),
    numbers: pick(rules.numberUniverse, rules.numbersDrawn, bias),
    trevos: pick(rules.trevoUniverse, rules.trevosDrawn, 1),
  }));
}

/** Concursos que saem sempre nos rótulos de maior peso: confirmam rápido. */
function favorable(lottery: Lottery, count: number): Draw[] {
  const { afterContest, weights } = FROZEN_EVIDENCE_MODELS[lottery];
  const rules = lotteryRules(lottery);
  const top = (values: readonly number[], drawn: number): number[] =>
    values.map((weight, index) => [weight, index + 1]).sort((a, b) => b[0] - a[0])
      .slice(0, drawn).map(([, label]) => label);
  return simulate(lottery, afterContest + 1, count, 1).map((draw) => ({
    ...draw,
    numbers: top(weights.numbers, rules.numbersDrawn),
    trevos: top(weights.trevos, rules.trevosDrawn),
  }));
}

describe('evidência acumulada', () => {
  it('reproduz o placar de confirmar.py na Mega-Sena', () => {
    const rows: [number, string, number[]][] = JSON.parse(readFileSync(
      new URL('../../data/history/megasena.json', import.meta.url), 'utf8',
    ));
    const placar = JSON.parse(readFileSync(
      new URL('../../../../docs/estudos/previsibilidade-v2/placar.json', import.meta.url), 'utf8',
    ));
    const draws = rows.filter(([contest]) => contest <= placar.ultimo[0])
      .map(([contestNumber, date, numbers]) => ({ lottery: Lottery.MEGA_SENA, contestNumber, date, numbers }));
    const state = evaluateEvidence(Lottery.MEGA_SENA, draws);
    expect(state).toMatchObject({ status: 'counting', contests: 36, lastContest: 3099 });
    expect(state.evidence).toBeCloseTo(placar.evidencia_E, 9);
    expect(state.maxEvidence).toBeCloseTo(placar.maior_E, 9);
  });

  it('ignora concursos anteriores e de outra modalidade, e não conta os sorteados até o registro', () => {
    const [first, second, third] = favorable(Lottery.QUINA, 3);
    const sameDay = { ...first, date: '2026-12-22' };
    const older = { ...first, contestNumber: first.contestNumber - 1 };
    const other = simulate(Lottery.MEGA_SENA, 5000, 1, 3);
    const state = evaluateEvidence(Lottery.QUINA, [older, ...other, third, sameDay, second]);
    expect(state).toMatchObject({ status: 'counting', contests: 2, lastContest: third.contestNumber });
  });

  it.each([
    ['lacuna', (draws: Draw[]) => draws.filter((_, index) => index !== 2)],
    ['repetição', (draws: Draw[]) => [...draws.slice(0, 2), draws[1], ...draws.slice(2)]],
    ['dezena inválida', (draws: Draw[]) =>
      draws.map((draw, index) => index === 2 ? { ...draw, numbers: [1, 1, 2, 3, 4, 61] } : draw)],
  ])('%s interrompe a conta no concurso anterior', (_, damage) => {
    const draws = simulate(Lottery.MEGA_SENA, 3064, 5, 9);
    const intact = evaluateEvidence(Lottery.MEGA_SENA, draws.slice(0, 2));
    expect(evaluateEvidence(Lottery.MEGA_SENA, damage(draws))).toEqual({ ...intact, status: 'interrupted' });
  });

  it('a evidência até um concurso não depende dos seguintes', () => {
    const draws = favorable(Lottery.MEGA_SENA, 400);
    const { lastContest } = evaluateEvidence(Lottery.MEGA_SENA, draws);
    const cut = draws.findIndex((draw) => draw.contestNumber === lastContest) + 1;
    expect(cut).toBeLessThan(draws.length);
    expect(evaluateEvidence(Lottery.MEGA_SENA, draws))
      .toEqual(evaluateEvidence(Lottery.MEGA_SENA, draws.slice(0, cut)));
  });

  it('encerra sem confirmar aos 2.000 concursos', () => {
    const uniformModel: FrozenEvidenceModel = {
      ...FROZEN_EVIDENCE_MODELS[Lottery.MEGA_SENA],
      weights: { numbers: new Array<number>(60).fill(1), trevos: [] },
    };
    const state = evaluateEvidence(Lottery.MEGA_SENA, simulate(Lottery.MEGA_SENA, 3064, 2100, 4), uniformModel);
    expect(state).toMatchObject({ status: 'not-confirmed', contests: 2000, lastContest: 5063 });
    expect(state.evidence).toBeCloseTo(1, 9);
  });
});

describe('controles do protocolo', () => {
  it.each(LOTTERIES)('negativo, %s: no máximo 5 de 100 históricos uniformes confirmam', (lottery) => {
    const first = FROZEN_EVIDENCE_MODELS[lottery].afterContest + 1;
    let confirmed = 0;
    for (let run = 0; run < 100; run++) {
      const draws = simulate(lottery, first, 2000, 20261223 + run);
      if (evaluateEvidence(lottery, draws).status === 'confirmed') confirmed++;
    }
    expect(confirmed).toBeLessThanOrEqual(5);
  }, 30_000);

  it('positivo: pelo menos 80% dos históricos da Mega-Sena com peso 1,5 confirmam', () => {
    let confirmed = 0;
    for (let run = 0; run < 50; run++) {
      const history = simulate(Lottery.MEGA_SENA, 1, 3099 + 2000, 30261223 + run, 1.5);
      const state = evaluateEvidence(Lottery.MEGA_SENA, history, {
        training: { firstContest: 1, lastContest: 3099 },
        historySha256: '',
        afterContest: 3099,
        afterDate: null,
        weights: fittedWeights(Lottery.MEGA_SENA, history.slice(0, 3099)),
      });
      if (state.status === 'confirmed') confirmed++;
    }
    expect(confirmed).toBeGreaterThanOrEqual(40);
  }, 30_000);
});

describe('trava do gerador', () => {
  it.each(LOTTERIES)('%s: só liga com evidência e conferência oficial de tudo que contou', (lottery) => {
    const draws = favorable(lottery, 400);
    const { status, lastContest } = evaluateEvidence(lottery, draws);
    expect(status).toBe('confirmed');
    const enabled = () => suggestCoveredBatch(lottery, 4, draws, { random: createSeededRandom(5) })
      .coverage.historyEnabled;

    expect(enabled()).toBe(false);
    checked[lottery] = lastContest! - 1;
    expect(enabled()).toBe(false);
    checked[lottery] = lastContest!;
    expect(enabled()).toBe(true);
    expect(confirmedWeights(lottery, draws)).toBe(FROZEN_EVIDENCE_MODELS[lottery].weights);
    expect(confirmedWeights(lottery, draws.slice(0, 2))).toBeUndefined();
  });

  it('a preferência manual continua acima dos pesos históricos', () => {
    checked[Lottery.MEGA_SENA] = 9999;
    const performances = Array.from({ length: 60 }, (_, index) => ({
      number: index + 1, weight: 1, hitCount: 0, simulatedHitRate: 0, tier: 'mid' as const,
    }));
    const { coverage } = suggestCoveredBatch(Lottery.MEGA_SENA, 4, favorable(Lottery.MEGA_SENA, 400), {
      random: createSeededRandom(5), manual: { numbers: performances, trevos: [] },
    });
    expect(coverage).toMatchObject({ historyEnabled: false, manualPreference: true });
  });
});
