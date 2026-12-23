import { Draw, Lottery } from '../../types/domain';
import { OFFICIALLY_CHECKED_THROUGH } from '../evidence/officialCheck';
import {
  EVIDENCE_MAX_CONTESTS,
  EVIDENCE_THRESHOLD,
  FROZEN_EVIDENCE_MODELS,
} from '../evidence/preregistration';
import { evaluateEvidence } from '../evidence/prospectiveEvidence';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';
import { GOLDEN_LOTTERIES, goldenLotteryKey } from './goldenFixture';

/**
 * Fixture dourada da trava do gerador: critério, pesos congelados e evidência
 * de sequências sintéticas. O lado Kotlin compara o critério e os pesos por
 * igualdade, e a evidência com a tolerância relativa das demais fixtures.
 */
export const GOLDEN_EVIDENCE_SCHEMA = 'volante-plus/golden-evidence@1';

/** 12 algarismos: o último bit de `Math.log` pode variar entre versões do Node. */
const round = (value: number): number => Number(value.toPrecision(12));

function sampleDraw(count: number, universe: number, random: ReturnType<typeof createSeededRandom>): number[] {
  const labels = Array.from({ length: universe }, (_, i) => i + 1);
  return Array.from({ length: count }, () =>
    labels.splice(random.nextInt(labels.length), 1)[0]).sort((a, b) => a - b);
}

function heaviest(weights: readonly number[], count: number): number[] {
  return weights.map((weight, i) => ({ weight, label: i + 1 }))
    .sort((a, b) => b.weight - a.weight || a.label - b.label)
    .slice(0, count).map(({ label }) => label).sort((a, b) => a - b);
}

export function buildGoldenEvidence() {
  return {
    schema: GOLDEN_EVIDENCE_SCHEMA,
    threshold: EVIDENCE_THRESHOLD,
    maxContests: EVIDENCE_MAX_CONTESTS,
    lotteries: GOLDEN_LOTTERIES.map((lottery: Lottery) => {
      const model = FROZEN_EVIDENCE_MODELS[lottery];
      const rules = lotteryRules(lottery);
      const random = createSeededRandom(20261223);
      const draw = (offset: number, date: string, favorable = false): Draw => ({
        lottery,
        contestNumber: model.afterContest + offset,
        date,
        numbers: favorable
          ? heaviest(model.weights.numbers, rules.numbersDrawn)
          : sampleDraw(rules.numbersDrawn, rules.numberUniverse, random),
        trevos: favorable
          ? heaviest(model.weights.trevos, rules.trevosDrawn)
          : sampleDraw(rules.trevosDrawn, rules.trevoUniverse, random),
      });
      const range = (count: number, build: (i: number) => Draw) =>
        Array.from({ length: count }, (_, i) => build(i + 1));
      const scenarios: Array<[string, Draw[]]> = [
        ['aleatorio', range(12, (i) => draw(i, '2027-01-02'))],
        ['favoravel', range(60, (i) => draw(i, '2027-01-02', true))],
        ['lacuna', [1, 2, 4].map((i) => draw(i, '2027-01-02'))],
        ['data-do-registro', range(3, (i) => draw(i, i === 1 ? '2026-12-22' : '2026-12-23'))],
      ];
      return {
        lottery: goldenLotteryKey(lottery),
        afterContest: model.afterContest,
        afterDate: model.afterDate,
        checkedThrough: OFFICIALLY_CHECKED_THROUGH[lottery],
        weights: model.weights,
        scenarios: scenarios.map(([name, draws]) => {
          const state = evaluateEvidence(lottery, draws);
          return {
            name,
            draws: draws.map(({ contestNumber, date, numbers, trevos }) =>
              ({ contestNumber, date, numbers, trevos })),
            expected: {
              ...state,
              evidence: round(state.evidence),
              maxEvidence: round(state.maxEvidence),
            },
          };
        }),
      };
    }),
  };
}

/** Uma linha por modalidade: a fixture é grande e quem a lê é o teste. */
export function serializeGoldenEvidence(): string {
  const { lotteries, ...header } = buildGoldenEvidence();
  const head = JSON.stringify(header).slice(0, -1);
  return `${head},"lotteries":[\n${lotteries.map((entry) => JSON.stringify(entry)).join(',\n')}\n]}\n`;
}
