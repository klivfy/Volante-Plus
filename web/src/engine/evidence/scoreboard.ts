import { Draw, Lottery } from '../../types/domain';
import { binomial } from '../hypergeometric';
import { lotteryRules } from '../prizeRules';
import { FROZEN_EVIDENCE_MODELS } from './preregistration';
import { evaluateEvidence, EvidenceState } from './prospectiveEvidence';

/**
 * Placar das previsões registradas, só para leitura: não decide nada. A
 * decisão continua em `confirmedWeights`.
 */
export interface SumRange {
  low: number;
  high: number;
  /** Probabilidade exata da faixa no sorteio uniforme. */
  nominal: number;
}

export interface ScoreboardRow {
  contestNumber: number;
  date: string;
  numbers: number[];
  trevos: number[];
  hits: number;
  trevoHits: number;
  sum: number;
  sumInRange: boolean;
  /** Evidência logo depois deste concurso. */
  evidence: number;
}

export interface Scoreboard {
  state: EvidenceState;
  /** Rótulos de maior peso no modelo congelado, em ordem crescente. */
  ticket: { numbers: number[]; trevos: number[] };
  /** Acertos por concurso esperados ao acaso. */
  expectedHits: number;
  expectedTrevoHits: number;
  sumRange: SumRange;
  /** Concursos contados, do mais antigo ao mais novo. */
  rows: ScoreboardRow[];
}

/** Rótulos de maior peso. Empate fica com o menor rótulo, como em `confirmar.py`. */
function heaviest(weights: readonly number[], count: number): number[] {
  return weights
    .map((weight, index) => ({ weight, label: index + 1 }))
    .sort((a, b) => b.weight - a.weight || a.label - b.label)
    .slice(0, count)
    .map(({ label }) => label)
    .sort((a, b) => a - b);
}

/** Faixa central da soma no sorteio uniforme, com pelo menos 80%, como em `avaliar.py`. */
export function uniformSumRange(universe: number, drawn: number): SumRange {
  const maxSum = (drawn * (2 * universe - drawn + 1)) / 2;
  // ways[j][s]: combinações de j rótulos com soma s.
  const ways = Array.from({ length: drawn + 1 }, () => new Array<number>(maxSum + 1).fill(0));
  ways[0][0] = 1;
  for (let label = 1; label <= universe; label++) {
    for (let j = drawn; j > 0; j--) {
      for (let sum = maxSum; sum >= label; sum--) ways[j][sum] += ways[j - 1][sum - label];
    }
  }
  const total = binomial(universe, drawn);
  const quantile = (target: number): number => {
    let cumulative = 0;
    return ways[drawn].findIndex((count) => (cumulative += count) >= target * total);
  };
  const low = quantile(0.1);
  const high = quantile(0.9);
  const covered = ways[drawn].slice(low, high + 1).reduce((sum, count) => sum + count, 0);
  return { low, high, nominal: covered / total };
}

export function buildScoreboard(lottery: Lottery, draws: readonly Draw[]): Scoreboard {
  const rules = lotteryRules(lottery);
  const { weights } = FROZEN_EVIDENCE_MODELS[lottery];
  const ticket = {
    numbers: heaviest(weights.numbers, rules.numbersDrawn),
    trevos: heaviest(weights.trevos, rules.trevosDrawn),
  };
  const sumRange = uniformSumRange(rules.numberUniverse, rules.numbersDrawn);
  const rows: ScoreboardRow[] = [];
  const state = evaluateEvidence(lottery, draws, undefined, (draw, evidence) => {
    const trevos = draw.trevos ?? [];
    const sum = draw.numbers.reduce((total, label) => total + label, 0);
    rows.push({
      contestNumber: draw.contestNumber,
      date: draw.date,
      numbers: [...draw.numbers].sort((a, b) => a - b),
      trevos: [...trevos].sort((a, b) => a - b),
      hits: draw.numbers.filter((label) => ticket.numbers.includes(label)).length,
      trevoHits: trevos.filter((label) => ticket.trevos.includes(label)).length,
      sum,
      sumInRange: sum >= sumRange.low && sum <= sumRange.high,
      evidence,
    });
  });
  return {
    state,
    ticket,
    expectedHits: rules.numbersDrawn ** 2 / rules.numberUniverse,
    expectedTrevoHits: rules.trevosDrawn ? rules.trevosDrawn ** 2 / rules.trevoUniverse : 0,
    sumRange,
    rows,
  };
}
