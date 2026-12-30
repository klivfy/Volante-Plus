import { Draw, Lottery } from '../../types/domain';
import { DrawWeights, subsetMass } from '../batchOdds';
import { binomial } from '../hypergeometric';
import { lotteryRules } from '../prizeRules';
import { OFFICIALLY_CHECKED_THROUGH } from './officialCheck';
import {
  EVIDENCE_MAX_CONTESTS,
  EVIDENCE_THRESHOLD,
  FROZEN_EVIDENCE_MODELS,
  FrozenEvidenceModel,
} from './preregistration';

/**
 * Evidência acumulada dos pesos congelados, concurso a concurso.
 *
 * `E` começa em 1 e, a cada concurso contado, é multiplicada pela razão entre
 * a probabilidade que os pesos deram ao resultado e a do sorteio uniforme.
 * Sob o acaso, a chance de `E` alcançar 60 em algum momento é de no máximo
 * 1/60 (Ville), e por isso é seguro reavaliar a cada concurso. A garantia
 * depende de os pesos não mudarem durante a contagem.
 */
export type EvidenceStatus =
  /** Contagem em andamento, inclusive quando ainda não há concurso contado. */
  | 'counting'
  /** `E` alcançou o limite. A contagem para no concurso em que isso ocorreu. */
  | 'confirmed'
  /** O máximo de concursos passou sem `E` alcançar o limite. */
  | 'not-confirmed'
  /** Lacuna, repetição ou resultado inválido. Vale a contagem até o concurso anterior. */
  | 'interrupted';

export interface EvidenceState {
  status: EvidenceStatus;
  /** Concursos contados. */
  contests: number;
  /** Último concurso contado, ou `null` se nenhum. */
  lastContest: number | null;
  evidence: number;
  maxEvidence: number;
}

export function validLabels(labels: readonly number[], drawn: number, universe: number): boolean {
  return labels.length === drawn && new Set(labels).size === drawn &&
    labels.every((label) => Number.isInteger(label) && label >= 1 && label <= universe);
}

/** Log da razão entre a massa uniforme e a massa dos pesos, constante por concurso. */
function logNormalization(lottery: Lottery, weights: DrawWeights): number {
  const rules = lotteryRules(lottery);
  const space = (values: readonly number[], drawn: number): number =>
    Math.log(binomial(values.length, drawn) / subsetMass(values, drawn)[drawn]);
  return space(weights.numbers, rules.numbersDrawn) + space(weights.trevos, rules.trevosDrawn);
}

export function evaluateEvidence(
  lottery: Lottery,
  draws: readonly Draw[],
  model: FrozenEvidenceModel = FROZEN_EVIDENCE_MODELS[lottery],
  /** Chamado a cada concurso contado, com a evidência logo depois dele. */
  onCounted?: (draw: Draw, evidence: number) => void,
): EvidenceState {
  const rules = lotteryRules(lottery);
  const { numbers: numberWeights, trevos: trevoWeights } = model.weights;
  const normalization = logNormalization(lottery, model.weights);
  const threshold = Math.log(EVIDENCE_THRESHOLD);
  const candidates = draws
    .filter((draw) => draw.lottery === lottery && draw.contestNumber > model.afterContest)
    .sort((a, b) => a.contestNumber - b.contestNumber);

  let contests = 0;
  let lastContest: number | null = null;
  let logEvidence = 0;
  let maxLogEvidence = 0;
  const state = (status: EvidenceStatus): EvidenceState => ({
    status, contests, lastContest, evidence: Math.exp(logEvidence), maxEvidence: Math.exp(maxLogEvidence),
  });

  let expected = model.afterContest + 1;
  for (const draw of candidates) {
    const trevos = draw.trevos ?? [];
    if (draw.contestNumber !== expected ||
        !validLabels(draw.numbers, rules.numbersDrawn, rules.numberUniverse) ||
        !validLabels(trevos, rules.trevosDrawn, rules.trevoUniverse)) {
      return state('interrupted');
    }
    expected++;
    // Sorteado até o dia do registro: ocupa a sequência, mas não conta.
    if (model.afterDate !== null && draw.date <= model.afterDate) continue;

    logEvidence += normalization +
      draw.numbers.reduce((sum, label) => sum + Math.log(numberWeights[label - 1]), 0) +
      trevos.reduce((sum, label) => sum + Math.log(trevoWeights[label - 1]), 0);
    maxLogEvidence = Math.max(maxLogEvidence, logEvidence);
    contests++;
    lastContest = draw.contestNumber;
    onCounted?.(draw, Math.exp(logEvidence));
    if (logEvidence >= threshold) return state('confirmed');
    if (contests === EVIDENCE_MAX_CONTESTS) return state('not-confirmed');
  }
  return state('counting');
}

/**
 * Pesos que o gerador pode usar, ou `undefined` enquanto a trava estiver
 * desligada. Exige a evidência e a conferência oficial de tudo que ela contou.
 */
export function confirmedWeights(lottery: Lottery, draws: readonly Draw[]): DrawWeights | undefined {
  const { status, lastContest } = evaluateEvidence(lottery, draws);
  return status === 'confirmed' && lastContest !== null &&
    lastContest <= OFFICIALLY_CHECKED_THROUGH[lottery]
    ? FROZEN_EVIDENCE_MODELS[lottery].weights
    : undefined;
}
