import { Draw, Lottery } from '../../types/domain';
import { subsetMass } from '../batchOdds';
import { binomial } from '../hypergeometric';
import { lotteryRules } from '../prizeRules';
import weights from './networkWeights.json';
import { EVIDENCE_MAX_CONTESTS, EVIDENCE_THRESHOLD } from './preregistration';
import { EvidenceState, EvidenceStatus, validLabels } from './prospectiveEvidence';

/**
 * Contagem da rede neural das dezenas em concursos novos, conforme
 * `docs/estudos/rede-dezenas/protocolo.md`. Só leitura: nada do gerador importa este módulo.
 *
 * As redes foram treinadas uma vez, em `treinar.py`, e não mudam. Aqui elas só são avaliadas,
 * com os concursos anteriores a cada sorteio.
 */

/** Dia da publicação das redes (America/Sao_Paulo). Só contam sorteios com data posterior. */
export const NETWORK_PUBLISHED_ON = '2026-12-30';

/** Pesos por camada: 74 para 32, 64 para 16 e 16 para 1, cada uma seguida dos seus desvios. */
type Network = readonly (readonly number[])[];

export interface NetworkModel {
  /** Último concurso usado no treino. */
  lastContest: number;
  /** Redes treinadas. As que ficaram iguais ao sorteio uniforme têm nota zero e não estão em `networks`. */
  trained: number;
  /** SHA-256 das redes em `docs/estudos/rede-dezenas/redes.json`. */
  sha256: string;
  networks: readonly Network[];
}

export const NETWORK_MODELS: Partial<Record<Lottery, NetworkModel>> = {
  [Lottery.MEGA_SENA]: weights.megasena,
  [Lottery.QUINA]: weights.quina,
};

const WINDOW = 64;
const SIGNALS = 10;
const INPUTS = WINDOW + SIGNALS;
const HIDDEN = 32;
const TOP = 16;
const SCORE_LIMIT = Math.log(1.25);

/** Sinais do protocolo v2, atualizados concurso a concurso só com o que já saiu. */
class SignalTracker {
  private readonly past: Uint8Array[] = [];
  private readonly total: Float64Array;
  private readonly fast: Float64Array;
  private readonly slow: Float64Array;
  private readonly seen: Float64Array;
  private readonly followed: Float64Array[];
  private readonly followedBase: Float64Array;

  constructor(private readonly universe: number) {
    this.total = new Float64Array(universe);
    this.fast = new Float64Array(universe);
    this.slow = new Float64Array(universe);
    this.seen = new Float64Array(universe).fill(-1);
    this.followed = Array.from({ length: universe }, () => new Float64Array(universe));
    this.followedBase = new Float64Array(universe);
  }

  add(numbers: readonly number[]): void {
    const drawn = new Uint8Array(this.universe);
    for (const number of numbers) drawn[number - 1] = 1;
    const previous = this.past.at(-1);
    for (let i = 0; i < this.universe; i++) {
      this.total[i] += drawn[i];
      this.fast[i] = this.fast[i] * 0.5 ** (1 / 20) + drawn[i];
      this.slow[i] = this.slow[i] * 0.5 ** (1 / 100) + drawn[i];
      if (drawn[i]) this.seen[i] = this.past.length;
      if (previous?.[i]) {
        this.followedBase[i]++;
        for (let j = 0; j < this.universe; j++) this.followed[i][j] += drawn[j];
      }
    }
    this.past.push(drawn);
  }

  /** Entrada da rede para o próximo concurso, 74 valores por dezena. */
  inputs(): Float64Array {
    const { universe, past } = this;
    const count = past.length;
    const last = past[count - 1];
    const result = new Float64Array(universe * INPUTS);
    const recent = (i: number, window: number): number => {
      let hits = 0;
      for (let t = Math.max(0, count - window); t < count; t++) hits += past[t][i];
      return hits / Math.max(1, Math.min(count, window));
    };
    const base = last?.reduce((sum, drawn, i) => sum + drawn * this.followedBase[i], 0) ?? 0;
    const signals: ((i: number) => number)[] = [
      (i) => this.total[i] / Math.max(1, count),
      (i) => recent(i, 10),
      (i) => recent(i, 50),
      (i) => recent(i, 200),
      (i) => this.fast[i],
      (i) => this.slow[i],
      (i) => count - this.seen[i],
      (i) => last?.[i] ?? 0,
      (i) => (last?.[i - 1] ?? 0) + (last?.[i + 1] ?? 0),
      (i) => (last?.reduce((sum, drawn, from) => sum + drawn * this.followed[from][i], 0) ?? 0) / Math.max(1, base),
    ];
    signals.forEach((signal, s) => {
      const values = Array.from({ length: universe }, (_, i) => signal(i));
      const mean = values.reduce((sum, value) => sum + value, 0) / universe;
      const deviation = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / universe);
      const scale = deviation > 1e-12 ? deviation : 1;
      values.forEach((value, i) => { result[i * INPUTS + WINDOW + s] = (value - mean) / scale; });
    });
    for (let lag = 1; lag <= Math.min(WINDOW, count); lag++) {
      const drawn = past[count - lag];
      for (let i = 0; i < universe; i++) result[i * INPUTS + lag - 1] = drawn[i];
    }
    return result;
  }
}

/** Uma camada com ReLU, linha a linha. */
function layer(input: Float64Array, size: number, matrix: readonly number[], bias: readonly number[]): Float64Array {
  const out = bias.length;
  const rows = input.length / size;
  const result = new Float64Array(rows * out);
  for (let row = 0; row < rows; row++) {
    for (let o = 0; o < out; o++) {
      let sum = bias[o];
      for (let i = 0; i < size; i++) sum += input[row * size + i] * matrix[i * out + o];
      result[row * out + o] = Math.max(0, sum);
    }
  }
  return result;
}

function networkScores([w1, b1, w2, b2, w3, b3]: Network, inputs: Float64Array): number[] {
  const universe = inputs.length / INPUTS;
  const first = layer(inputs, INPUTS, w1, b1);
  const mean = new Float64Array(HIDDEN);
  first.forEach((value, i) => { mean[i % HIDDEN] += value / universe; });
  const joined = new Float64Array(universe * 2 * HIDDEN);
  for (let i = 0; i < universe; i++) {
    joined.set(first.subarray(i * HIDDEN, (i + 1) * HIDDEN), i * 2 * HIDDEN);
    joined.set(mean, i * 2 * HIDDEN + HIDDEN);
  }
  const second = layer(joined, 2 * HIDDEN, w2, b2);
  return Array.from({ length: universe }, (_, i) => {
    let score = b3[0];
    for (let h = 0; h < TOP; h++) score += second[i * TOP + h] * w3[h];
    return Math.min(SCORE_LIMIT, Math.max(-SCORE_LIMIT, score));
  });
}

/** Log da razão entre a probabilidade que a rede deu ao resultado e a do sorteio uniforme. */
function logRatio(model: NetworkModel, inputs: Float64Array, numbers: readonly number[]): number {
  const scores = new Array<number>(inputs.length / INPUTS).fill(0);
  for (const network of model.networks) {
    networkScores(network, inputs).forEach((score, i) => { scores[i] += score / model.trained; });
  }
  const mass = subsetMass(scores.map(Math.exp), numbers.length)[numbers.length];
  return numbers.reduce((sum, number) => sum + scores[number - 1], 0) +
    Math.log(binomial(scores.length, numbers.length) / mass);
}

/**
 * Evidência acumulada da rede, ou `null` na modalidade sem rede. A entrada usa o histórico
 * desde o concurso 1, então uma lacuna em qualquer ponto interrompe a contagem.
 */
export function evaluateNetwork(
  lottery: Lottery,
  draws: readonly Draw[],
  model: NetworkModel | undefined = NETWORK_MODELS[lottery],
  countsAfter = NETWORK_PUBLISHED_ON,
  /** Chamado a cada concurso contado, com o log da razão dele. */
  onCounted?: (draw: Draw, logRatio: number) => void,
): EvidenceState | null {
  if (!model) return null;
  const rules = lotteryRules(lottery);
  const ordered = draws.filter((draw) => draw.lottery === lottery)
    .sort((a, b) => a.contestNumber - b.contestNumber);
  const tracker = new SignalTracker(rules.numberUniverse);
  let contests = 0;
  let lastContest: number | null = null;
  let logEvidence = 0;
  let maxLogEvidence = 0;
  const state = (status: EvidenceStatus): EvidenceState => ({
    status, contests, lastContest, evidence: Math.exp(logEvidence), maxEvidence: Math.exp(maxLogEvidence),
  });

  for (const [index, draw] of ordered.entries()) {
    if (draw.contestNumber !== index + 1 ||
        !validLabels(draw.numbers, rules.numbersDrawn, rules.numberUniverse)) {
      return state('interrupted');
    }
    if (draw.contestNumber > model.lastContest && draw.date > countsAfter) {
      const gain = logRatio(model, tracker.inputs(), draw.numbers);
      logEvidence += gain;
      maxLogEvidence = Math.max(maxLogEvidence, logEvidence);
      contests++;
      lastContest = draw.contestNumber;
      onCounted?.(draw, gain);
      if (logEvidence >= Math.log(EVIDENCE_THRESHOLD)) return state('confirmed');
      if (contests === EVIDENCE_MAX_CONTESTS) return state('not-confirmed');
    }
    tracker.add(draw.numbers);
  }
  return ordered.length < model.lastContest ? state('interrupted') : state('counting');
}
