import { Draw, Lottery, NumberPerformance } from '../types/domain';
import { MIN_TRAINING_CONTESTS } from './backtestCutoff';
import { lotteryRules } from './prizeRules';
import { createSeededRandom } from './random';
import { generateForStrategy, StrategyName } from './strategyBenchmark';

/**
 * Resultado único do backtesting: os testes da Análise Avançada lidos em conjunto.
 *
 * A especificação é `docs/estudos/resultado-unico/protocolo.md`, versão 1. Os
 * valores abaixo estão registrados nela e não mudam: mudança vira versão 2.
 *
 * O trabalho é repartido entre workers por índice de histórico. Cada histórico
 * depende só do próprio índice, então a repartição não muda o resultado.
 *
 * Leituras adotadas onde o protocolo deixa margem:
 * - "Em ordem" é por data e, na mesma data, por concurso. Assim os `c` primeiros
 *   são exatamente os que têm data até o corte.
 * - Nas estratégias "mais frequentes" e "menos frequentes", a ordem das dezenas é
 *   a da contagem no treino, sem a simulação de `analyzeBacktest`. O empate vai
 *   para a menor dezena nas duas, como em `strategyBenchmark.ts`.
 * - Cada estratégia que não olha o histórico recomeça da semente do conjunto.
 * - O valor p de um histórico com desvio, no alcance, é o que ele teria no lugar
 *   do observado, junto dos 4.999 honestos.
 * - Os 200 históricos do alcance usam a semente somada a 3.000.000 e ao índice.
 */
export const UNIFIED_RESULT_PROTOCOL = {
  version: 1,
  seed: 20261231,
  /** Históricos honestos, com índice de 1 a 4.999. */
  replicates: 4_999,
  minTraining: MIN_TRAINING_CONTESTS,
  minValidation: 20,
  /** Concursos por bloco dos pesos refeitos. */
  blockSize: {
    [Lottery.MEGA_SENA]: 104,
    [Lottery.QUINA]: 104,
    [Lottery.MAIS_MILIONARIA]: 26,
  } satisfies Record<Lottery, number>,
  /** Em décimos: 40% das dezenas dividem 0,7, 30% dividem 0,2 e as demais, 0,1. */
  tiers: { topSize: 4, midSize: 3, topShare: 7, midShare: 2, lowShare: 1 },
  strategyGames: 3_000,
  /** Limite do resultado único, da direção e do valor p usado no alcance. */
  alpha: 0.05,
  /** Desvio de referência: 6 dezenas de peso 1,5, sorteadas em cada histórico. */
  deviation: { numbers: 6, weight: 1.5 },
  reach: { replicates: 200, minimum: 0.5 },
  /** Somados à semente e ao índice. O do alcance não está no protocolo. */
  seedOffsets: { honestControl: 1_000_000, deviatedControl: 2_000_000, reach: 3_000_000 },
} as const;

export type UnifiedMeasure =
  | 'frequencia'
  | 'sequencia'
  | 'intervalos'
  | 'pesos-no-corte'
  | 'estrategias'
  | 'pesos-refeitos'
  | 'trevos';

/**
 * Ordem dos valores de cada histórico. O extremo é sempre o maior módulo.
 * "Sequência", "pesos no corte" e "pesos refeitos" guardam o sinal.
 */
const MEASURES: readonly UnifiedMeasure[] = [
  'frequencia', 'sequencia', 'intervalos', 'pesos-no-corte', 'estrategias', 'pesos-refeitos', 'trevos',
];
const WEIGHTS_AT_CUTOFF = MEASURES.indexOf('pesos-no-corte');
const STRATEGIES = MEASURES.indexOf('estrategias');
const ROLLING_WEIGHTS = MEASURES.indexOf('pesos-refeitos');
const TREVOS = MEASURES.indexOf('trevos');

/** Medidas da modalidade, na ordem em que aparecem nos vetores. */
export function unifiedMeasures(lottery: Lottery): readonly UnifiedMeasure[] {
  return lotteryRules(lottery).trevoUniverse > 0 ? MEASURES : MEASURES.slice(0, -1);
}

/** Só o que é preciso para gerar e medir históricos sintéticos. Passa por `postMessage`. */
export interface UnifiedProblem {
  lottery: Lottery;
  /** `n` do protocolo. */
  contests: number;
  /** `c` do protocolo. */
  training: number;
  /** Vezes em que cada dezena saiu nos 3.000 jogos de cada estratégia que não olha o histórico. */
  fixedScores: Int32Array[];
}

export interface UnifiedPlan extends UnifiedProblem {
  cutoffDate: string;
  lastContest: number;
  /** Medidas do observado, na ordem de `unifiedMeasures`. */
  observed: Float64Array;
  /** Históricos honestos e do alcance. Só testes usam valores diferentes dos registrados. */
  replicates: number;
  reachReplicates: number;
}

export type UnifiedRefusal =
  | 'modalidade-misturada'
  /** Dezenas ou trevos fora da regra, ou concurso repetido. */
  | 'concurso-invalido'
  | 'treino-curto'
  | 'validacao-curta';

export type UnifiedPlanning =
  | { ok: true; plan: UnifiedPlan }
  | { ok: false; reason: UnifiedRefusal; training: number; validation: number };

export interface UnifiedPlanInput {
  lottery: Lottery;
  draws: readonly Draw[];
  /** `yyyy-MM-dd`. Os concursos com data até ela treinam. */
  cutoffDate: string;
}

export type UnifiedReading = 'sem-sinal' | 'desvio-nao-acompanhado' | 'sinal-no-passado';

/** Um vetor de medidas no lugar do observado. */
export interface UnifiedEvaluation {
  /** Valor p de cada medida, na ordem de `unifiedMeasures`. */
  pValues: number[];
  unified: number;
  direction: number;
  reading: UnifiedReading;
}

export interface UnifiedResult {
  protocolVersion: number;
  lottery: Lottery;
  contests: number;
  training: number;
  validation: number;
  cutoffDate: string;
  lastContest: number;
  /** Históricos honestos, sem contar o observado. */
  replicates: number;
  measures: { measure: UnifiedMeasure; value: number; pValue: number }[];
  unified: number;
  direction: number;
  reading: UnifiedReading;
  /** Fração dos históricos com desvio em que "pesos no corte" tem valor p até 0,05. */
  reach: number;
  /** Alcance abaixo de 50%. Não muda a leitura. */
  shortWindow: boolean;
}

/** Concursos em ordem, com `numbersDrawn` dezenas e `trevosDrawn` trevos seguidos por concurso. */
interface PackedHistory {
  numbers: Uint8Array;
  trevos: Uint8Array;
}

/**
 * Ordena, valida e mede o histórico observado.
 *
 * @param sizes quantidades menores, só para testes. O padrão é o registrado.
 */
export function planUnifiedResult(
  { lottery, draws, cutoffDate }: UnifiedPlanInput,
  sizes: { replicates?: number; reachReplicates?: number } = {},
): UnifiedPlanning {
  const { minTraining, minValidation, replicates, reach } = UNIFIED_RESULT_PROTOCOL;
  const training = draws.filter((draw) => draw.date <= cutoffDate).length;
  const validation = draws.length - training;
  const refuse = (reason: UnifiedRefusal): UnifiedPlanning => ({ ok: false, reason, training, validation });

  if (draws.some((draw) => draw.lottery !== lottery)) return refuse('modalidade-misturada');
  if (!areValid(lottery, draws)) return refuse('concurso-invalido');
  if (training < minTraining) return refuse('treino-curto');
  if (validation < minValidation) return refuse('validacao-curta');

  const history = [...draws].sort(
    (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.contestNumber - b.contestNumber),
  );
  const problem = unifiedProblem(lottery, history.length, training);
  const observed = new Float64Array(unifiedMeasures(lottery).length);
  createMeter(problem)(
    {
      numbers: Uint8Array.from(history.flatMap((draw) => draw.numbers)),
      trevos: Uint8Array.from(history.flatMap((draw) => draw.trevos ?? [])),
    },
    observed,
    0,
  );
  return {
    ok: true,
    plan: {
      ...problem,
      cutoffDate,
      lastContest: history[history.length - 1].contestNumber,
      observed,
      replicates: sizes.replicates ?? replicates,
      reachReplicates: sizes.reachReplicates ?? reach.replicates,
    },
  };
}

function areValid(lottery: Lottery, draws: readonly Draw[]): boolean {
  const rules = lotteryRules(lottery);
  const isPick = (values: readonly number[], size: number, universe: number): boolean =>
    values.length === size &&
    new Set(values).size === size &&
    values.every((value) => Number.isInteger(value) && value >= 1 && value <= universe);
  return (
    new Set(draws.map((draw) => draw.contestNumber)).size === draws.length &&
    draws.every(
      (draw) =>
        isPick(draw.numbers, rules.numbersDrawn, rules.numberUniverse) &&
        (rules.trevoUniverse === 0 || isPick(draw.trevos ?? [], rules.trevosDrawn, rules.trevoUniverse)),
    )
  );
}

/**
 * O problema sem histórico observado, para o roteiro de controles.
 *
 * @throws RangeError se `contests` e `training` não cumprem os mínimos do protocolo.
 */
export function unifiedProblem(lottery: Lottery, contests: number, training: number): UnifiedProblem {
  const { minTraining, minValidation } = UNIFIED_RESULT_PROTOCOL;
  if (!Number.isInteger(contests) || !Number.isInteger(training) ||
      training < minTraining || contests - training < minValidation) {
    throw new RangeError(`Tamanhos fora do protocolo (concursos: ${contests}, treino: ${training})`);
  }
  return { lottery, contests, training, fixedScores: fixedScoresOf(lottery) };
}

const FIXED_STRATEGIES: readonly StrategyName[] = [
  'gap-maximizer', 'sum-window', 'parity-balanced', 'no-consecutive',
];

/** Dependem só da modalidade. */
const fixedScoresCache = new Map<Lottery, Int32Array[]>();

function fixedScoresOf(lottery: Lottery): Int32Array[] {
  let scores = fixedScoresCache.get(lottery);
  if (scores === undefined) {
    const universe = lotteryRules(lottery).numberUniverse;
    // Estas estratégias só leem quais dezenas existem, não o desempenho delas.
    const performances = Array.from({ length: universe }, (_, index): NumberPerformance => ({
      number: index + 1, hitCount: 0, simulatedHitRate: 0, weight: 1, tier: 'mid',
    }));
    scores = FIXED_STRATEGIES.map((strategy) => {
      const counts = new Int32Array(universe);
      const random = createSeededRandom(UNIFIED_RESULT_PROTOCOL.seed);
      const games = generateForStrategy(
        strategy, lottery, performances, UNIFIED_RESULT_PROTOCOL.strategyGames, random,
      );
      for (const game of games) for (const number of game) counts[number - 1]++;
      return counts;
    });
    fixedScoresCache.set(lottery, scores);
  }
  return scores;
}

// ---------------------------------------------------------------------------
// Históricos sintéticos
// ---------------------------------------------------------------------------

/**
 * Medidas dos históricos honestos `from` a `to`, os dois incluídos, de 1 a
 * `plan.replicates`. Um bloco de `unifiedMeasures(lottery).length` valores por
 * histórico, em um buffer próprio, que pode ser transferido.
 */
export function honestMeasures(plan: UnifiedProblem, from: number, to: number): Float64Array {
  return syntheticMeasures(plan, 0, null, from, to);
}

/** O mesmo para os históricos com desvio do alcance, de 1 a `plan.reachReplicates`. */
export function reachMeasures(plan: UnifiedProblem, from: number, to: number): Float64Array {
  const { seedOffsets, deviation } = UNIFIED_RESULT_PROTOCOL;
  return syntheticMeasures(plan, seedOffsets.reach, deviation.weight, from, to);
}

/** Controle negativo: históricos honestos que não estão no grupo. */
export function honestControlMeasures(problem: UnifiedProblem, from: number, to: number): Float64Array {
  return syntheticMeasures(problem, UNIFIED_RESULT_PROTOCOL.seedOffsets.honestControl, null, from, to);
}

/** Controle positivo: históricos com o desvio de referência. */
export function deviatedControlMeasures(problem: UnifiedProblem, from: number, to: number): Float64Array {
  const { seedOffsets, deviation } = UNIFIED_RESULT_PROTOCOL;
  return syntheticMeasures(problem, seedOffsets.deviatedControl, deviation.weight, from, to);
}

function syntheticMeasures(
  problem: UnifiedProblem, seedOffset: number, weight: number | null, from: number, to: number,
): Float64Array {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) {
    throw new RangeError(`Intervalo de históricos inválido (${from} a ${to})`);
  }
  const stride = unifiedMeasures(problem.lottery).length;
  const values = new Float64Array((to - from + 1) * stride);
  const measure = createMeter(problem);
  const history = emptyHistory(problem.lottery, problem.contests);
  for (let index = from; index <= to; index++) {
    fillHistory(problem.lottery, history, UNIFIED_RESULT_PROTOCOL.seed + seedOffset + index, weight);
    measure(history, values, (index - from) * stride);
  }
  return values;
}

function emptyHistory(lottery: Lottery, contests: number): PackedHistory {
  const rules = lotteryRules(lottery);
  return {
    numbers: new Uint8Array(contests * rules.numbersDrawn),
    trevos: new Uint8Array(contests * rules.trevosDrawn),
  };
}

/**
 * Sorteia um histórico inteiro. Honesto (`weight` nulo), tem as mesmas dezenas de
 * `honestHistory` com a mesma semente. Com desvio, as 6 dezenas são sorteadas
 * antes do primeiro concurso, com o mesmo gerador, e os trevos seguem honestos.
 *
 * Repetir o sorteio quando a dezena já saiu no concurso equivale ao sorteio
 * sequencial ponderado sem reposição: a chance fica proporcional ao peso entre
 * as dezenas que restam.
 */
function fillHistory(lottery: Lottery, history: PackedHistory, seed: number, weight: number | null): void {
  const { numberUniverse, numbersDrawn, trevoUniverse, trevosDrawn } = lotteryRules(lottery);
  const random = createSeededRandom(seed);
  const urn = weight === null ? null : weightedUrn(numberUniverse, weight, random);
  /** Último concurso, contado de 1, em que a dezena ou o trevo saiu. */
  const seen = new Int32Array(numberUniverse + 1);
  const seenTrevos = new Int32Array(trevoUniverse + 1);
  const contests = history.numbers.length / numbersDrawn;
  let slot = 0;
  let trevoSlot = 0;
  for (let contest = 1; contest <= contests; contest++) {
    for (let picked = 0; picked < numbersDrawn;) {
      const number = urn === null ? 1 + random.nextInt(numberUniverse) : urn[random.nextInt(urn.length)];
      if (seen[number] === contest) continue;
      seen[number] = contest;
      history.numbers[slot++] = number;
      picked++;
    }
    for (let picked = 0; picked < trevosDrawn;) {
      const trevo = 1 + random.nextInt(trevoUniverse);
      if (seenTrevos[trevo] === contest) continue;
      seenTrevos[trevo] = contest;
      history.trevos[trevoSlot++] = trevo;
      picked++;
    }
  }
}

/** Duas fichas por dezena comum e `2 * weight` por dezena favorecida. */
function weightedUrn(universe: number, weight: number, random: ReturnType<typeof createSeededRandom>): Uint8Array {
  if (!Number.isInteger(2 * weight) || weight <= 0) {
    throw new RangeError(`O peso deve ser múltiplo positivo de 0,5 (recebido: ${weight})`);
  }
  const favored = new Set<number>();
  while (favored.size < UNIFIED_RESULT_PROTOCOL.deviation.numbers) favored.add(1 + random.nextInt(universe));
  const tokens: number[] = [];
  for (let number = 1; number <= universe; number++) {
    const count = favored.has(number) ? 2 * weight : 2;
    for (let token = 0; token < count; token++) tokens.push(number);
  }
  return Uint8Array.from(tokens);
}

/** Um histórico sintético como lista de concursos, um por dia. Para testes e conferências. */
export function syntheticDraws(
  lottery: Lottery, contests: number, seed: number, weight: number | null = null,
): Draw[] {
  const { numbersDrawn, trevosDrawn } = lotteryRules(lottery);
  const history = emptyHistory(lottery, contests);
  fillHistory(lottery, history, seed, weight);
  const pick = (values: Uint8Array, size: number, index: number): number[] =>
    Array.from(values.subarray(index * size, (index + 1) * size)).sort((a, b) => a - b);
  return Array.from({ length: contests }, (_, index) => ({
    lottery,
    contestNumber: index + 1,
    date: new Date(Date.UTC(2000, 0, 1 + index)).toISOString().slice(0, 10),
    numbers: pick(history.numbers, numbersDrawn, index),
    ...(trevosDrawn > 0 ? { trevos: pick(history.trevos, trevosDrawn, index) } : {}),
  }));
}

// ---------------------------------------------------------------------------
// Medidas
// ---------------------------------------------------------------------------

/**
 * Prepara a memória de trabalho uma vez e devolve a função que mede um histórico.
 *
 * As somas são inteiras e cada medida termina em uma divisão só, seguida de
 * operações iguais para todos. Assim, valores iguais na conta exata também são
 * iguais no computador, e os empates do valor p não dependem de arredondamento.
 */
function createMeter(
  { lottery, contests, training, fixedScores }: UnifiedProblem,
): (history: PackedHistory, output: Float64Array, offset: number) => void {
  const rules = lotteryRules(lottery);
  const universe = rules.numberUniverse;
  const drawn = rules.numbersDrawn;
  const blockSize = UNIFIED_RESULT_PROTOCOL.blockSize[lottery];
  const tierScores = tierScoresOf(universe);
  const tierSum = sumOf(tierScores);
  const tierFactor = scoreFactor(tierScores);
  const fixedSums = fixedScores.map(sumOf);
  const fixedFactors = fixedScores.map(scoreFactor);
  // "Mais frequentes" joga sempre as `hotSize` primeiras. "Menos frequentes" joga
  // sempre as `coldSize` últimas e completa o jogo com as demais, todas com a mesma
  // chance. `z` não muda com escala nem com deslocamento: basta marcar o grupo fixo.
  const hotSize = rules.numbersPerBet;
  const coldSize = Math.ceil(rules.numbersPerBet * 0.66);
  const groupFactor = (size: number): number => (universe - 1) / (size * (universe - size));

  /** Índice 0 é a dezena 1. */
  const counts = new Int32Array(universe);
  const first = new Int32Array(universe);
  const last = new Int32Array(universe);
  const trainingCounts = new Int32Array(universe);
  const pastCounts = new Int32Array(universe);
  const window = new Int32Array(universe);
  const trevoCounts = new Int32Array(rules.trevoUniverse);
  /** Dezenas da mais para a menos frequente. */
  const ranking = Int32Array.from({ length: universe }, (_, index) => index);

  /** Quase em ordem de um bloco para o outro, o que favorece a inserção. */
  const rank = (values: Int32Array): void => {
    for (let index = 1; index < universe; index++) {
      const number = ranking[index];
      const value = values[number];
      let slot = index;
      while (slot > 0) {
        const other = ranking[slot - 1];
        if (values[other] > value || (values[other] === value && other < number)) break;
        ranking[slot] = other;
        slot--;
      }
      ranking[slot] = number;
    }
  };

  /** `z(v, q)` com a pontuação por faixa: `window` contra o `ranking` atual. */
  const tierZ = (total: number, spread: number): number => {
    let sum = 0;
    for (let index = 0; index < universe; index++) sum += window[ranking[index]] * tierScores[index];
    return zOf(universe * sum - total * tierSum, spread, tierFactor);
  };
  /** `N² ·` variância de `window`, inteira. */
  const spreadOf = (values: Int32Array, total: number): number => {
    let squares = 0;
    for (let index = 0; index < universe; index++) squares += values[index] * values[index];
    return universe * squares - total * total;
  };

  /** Menor contagem, com empate pela menor dezena. */
  const coldHits = (values: Int32Array): number => {
    let hits = 0;
    let previous = -1;
    for (let picked = 0; picked < coldSize; picked++) {
      let best = Infinity;
      for (let index = 0; index < universe; index++) {
        const key = values[index] * universe + index;
        if (key > previous && key < best) best = key;
      }
      hits += window[best % universe];
      previous = best;
    }
    return hits;
  };

  return ({ numbers, trevos }, output, offset) => {
    counts.fill(0);
    pastCounts.fill(0);
    let sumTotal = 0;
    let sumSquares = 0;
    let sumProducts = 0;
    let firstSum = 0;
    let previousSum = 0;
    let rolling = 0;
    let blockStart: number = UNIFIED_RESULT_PROTOCOL.minTraining;
    let slot = 0;

    for (let contest = 0; contest < contests; contest++) {
      let sum = 0;
      for (let picked = 0; picked < drawn; picked++) {
        const number = numbers[slot++];
        sum += number;
        if (counts[number - 1]++ === 0) first[number - 1] = contest;
        last[number - 1] = contest;
      }
      if (contest === 0) firstSum = sum;
      else sumProducts += previousSum * sum;
      sumTotal += sum;
      sumSquares += sum * sum;
      previousSum = sum;

      const seen = contest + 1;
      if (seen === training) trainingCounts.set(counts);
      if (seen === UNIFIED_RESULT_PROTOCOL.minTraining) {
        pastCounts.set(counts);
      } else if (seen === blockStart + blockSize || (seen === contests && seen > blockStart)) {
        const size = seen - blockStart;
        for (let index = 0; index < universe; index++) window[index] = counts[index] - pastCounts[index];
        // `ranking` usa só `pastCounts`: os concursos anteriores ao bloco.
        rank(pastCounts);
        rolling += tierZ(size * drawn, spreadOf(window, size * drawn)) * Math.sqrt(size);
        pastCounts.set(counts);
        blockStart = seen;
      }
    }

    output[offset] = chiSquare(counts, contests, drawn);
    output[offset + 1] = serialT(contests, sumTotal, sumSquares, sumProducts, firstSum, previousSum);

    // |z| da média dos intervalos é |d| / raiz(g · N · (N − K)), com d = K · soma − N · g.
    let widest = 0;
    for (let index = 0; index < universe; index++) {
      const gaps = counts[index] - 1;
      if (gaps < 2) continue;
      const distance = drawn * (last[index] - first[index]) - universe * gaps;
      widest = Math.max(widest, (distance * distance) / gaps);
    }
    output[offset + 2] = Math.sqrt(widest / (universe * (universe - drawn)));

    for (let index = 0; index < universe; index++) window[index] = counts[index] - trainingCounts[index];
    const total = (contests - training) * drawn;
    const spread = spreadOf(window, total);
    rank(trainingCounts);
    output[offset + WEIGHTS_AT_CUTOFF] = tierZ(total, spread);

    let hot = 0;
    for (let index = 0; index < hotSize; index++) hot += window[ranking[index]];
    let strategies = Math.max(
      Math.abs(zOf(universe * hot - total * hotSize, spread, groupFactor(hotSize))),
      Math.abs(zOf(universe * coldHits(trainingCounts) - total * coldSize, spread, groupFactor(coldSize))),
    );
    for (let strategy = 0; strategy < fixedScores.length; strategy++) {
      const scores = fixedScores[strategy];
      let sum = 0;
      for (let index = 0; index < universe; index++) sum += window[index] * scores[index];
      const z = zOf(universe * sum - total * fixedSums[strategy], spread, fixedFactors[strategy]);
      strategies = Math.max(strategies, Math.abs(z));
    }
    output[offset + STRATEGIES] = strategies;
    output[offset + ROLLING_WEIGHTS] = rolling / Math.sqrt(contests - UNIFIED_RESULT_PROTOCOL.minTraining);

    if (rules.trevoUniverse > 0) {
      trevoCounts.fill(0);
      for (let index = 0; index < trevos.length; index++) trevoCounts[trevos[index] - 1]++;
      output[offset + TREVOS] = chiSquare(trevoCounts, contests, rules.trevosDrawn);
    }
  };
}

/**
 * Pontuação por posição na ordem de frequência, em inteiros proporcionais a
 * 0,7, 0,2 e 0,1 divididos pelo tamanho de cada faixa.
 */
function tierScoresOf(universe: number): Int32Array {
  const { topSize, midSize, topShare, midShare, lowShare } = UNIFIED_RESULT_PROTOCOL.tiers;
  const top = Math.ceil((topSize * universe) / 10);
  const mid = Math.ceil((midSize * universe) / 10);
  const low = universe - top - mid;
  const scores = [topShare * mid * low, midShare * top * low, lowShare * top * mid];
  const divisor = scores.reduce(greatestCommonDivisor);
  return Int32Array.from({ length: universe }, (_, index) =>
    scores[index < top ? 0 : index < top + mid ? 1 : 2] / divisor);
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

function sumOf(values: Int32Array): number {
  return values.reduce((sum, value) => sum + value, 0);
}

/** `(N − 1) / (N · Σ q² − (Σ q)²)`: a parte de `z²` que só depende da pontuação. */
function scoreFactor(scores: Int32Array): number {
  const total = sumOf(scores);
  const spread = scores.length * scores.reduce((sum, score) => sum + score * score, 0) - total * total;
  return spread === 0 ? 0 : (scores.length - 1) / spread;
}

/** `z` a partir de `N · Σ v q − Σ v · Σ q` e de `N · Σ v² − (Σ v)²`, os dois inteiros. */
function zOf(covariance: number, spread: number, factor: number): number {
  if (spread === 0) return 0;
  return Math.sign(covariance) * Math.sqrt(((covariance * covariance) / spread) * factor);
}

/** Qui-quadrado das contagens com a correção de sorteio sem reposição de `fairnessTests.ts`. */
function chiSquare(counts: Int32Array, contests: number, drawn: number): number {
  const universe = counts.length;
  const total = contests * drawn;
  let squares = 0;
  for (let index = 0; index < universe; index++) squares += counts[index] * counts[index];
  return (((universe * squares - total * total) / total) * (universe - 1)) / (universe - drawn);
}

/** Estatística t da correlação entre somas seguidas, a mesma de `serialCorrelationTest`. */
function serialT(
  contests: number, total: number, squares: number, products: number, firstSum: number, lastSum: number,
): number {
  const pairs = contests - 1;
  const left = total - lastSum;
  const right = total - firstSum;
  const leftSpread = pairs * (squares - lastSum * lastSum) - left * left;
  const rightSpread = pairs * (squares - firstSum * firstSum) - right * right;
  if (leftSpread === 0 || rightSpread === 0) return 0;
  const correlation = (pairs * products - left * right) / Math.sqrt(leftSpread * rightSpread);
  if (Math.abs(correlation) >= 1) return Math.sign(correlation) * Infinity;
  return (correlation * Math.sqrt(pairs - 2)) / Math.sqrt(1 - correlation * correlation);
}

// ---------------------------------------------------------------------------
// Resultado único
// ---------------------------------------------------------------------------

/** O grupo de históricos honestos preparado para avaliar muitos vetores. */
export interface PreparedPool {
  lottery: Lottery;
  size: number;
  /** Módulos de cada medida, em ordem crescente. */
  sorted: Float64Array[];
  /** `z` dos pesos refeitos com sinal, em ordem crescente. */
  sortedRolling: Float64Array;
  /** Módulos, um bloco por histórico. */
  magnitudes: Float64Array;
  /** Quantos do grupo são iguais ou mais extremos, contando o próprio. Mesma ordem de `magnitudes`. */
  ranks: Int32Array;
  /** Históricos em ordem crescente do menor posto. */
  byBestRank: Int32Array;
  /** `rankStarts[r]`: quantos históricos têm o menor posto abaixo de `r`. */
  rankStarts: Int32Array;
}

/**
 * Prepara os postos do grupo sem o observado.
 *
 * @throws RangeError se o tamanho não fecha ou se algum valor não foi calculado (`NaN`).
 */
export function preparePool(lottery: Lottery, pool: Float64Array): PreparedPool {
  const stride = unifiedMeasures(lottery).length;
  const size = pool.length / stride;
  if (!Number.isInteger(size) || size < 1 || pool.some(Number.isNaN)) {
    throw new RangeError(`Grupo de históricos incompleto (${pool.length} valores)`);
  }
  const magnitudes = pool.map(Math.abs);
  const column = (values: Float64Array, measure: number): Float64Array =>
    Float64Array.from({ length: size }, (_, history) => values[history * stride + measure]).sort();
  const sorted = Array.from({ length: stride }, (_, measure) => column(magnitudes, measure));

  const ranks = Int32Array.from(magnitudes, (value, index) => countAtLeast(sorted[index % stride], value));
  const best = Int32Array.from({ length: size }, (_, history) =>
    Math.min(...ranks.subarray(history * stride, (history + 1) * stride)));
  const rankStarts = new Int32Array(size + 2);
  for (const rank of best) rankStarts[rank + 1]++;
  for (let rank = 1; rank < rankStarts.length; rank++) rankStarts[rank] += rankStarts[rank - 1];

  return {
    lottery,
    size,
    sorted,
    sortedRolling: column(pool, ROLLING_WEIGHTS),
    magnitudes,
    ranks,
    byBestRank: Int32Array.from({ length: size }, (_, history) => history).sort((a, b) => best[a] - best[b]),
    rankStarts,
  };
}

/** Quantos valores de uma lista crescente são iguais ou maiores que `value`. */
function countAtLeast(sorted: Float64Array, value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] < value) low = middle + 1;
    else high = middle;
  }
  return sorted.length - low;
}

/**
 * Avalia um vetor de medidas como se fosse o observado. Ele entra no grupo e
 * muda os postos dos demais, então todos recebem o mesmo tratamento.
 *
 * O posto de um histórico do grupo sobe 1 em cada medida na qual o vetor é igual
 * ou mais extremo que ele. Quem já tinha o menor posto abaixo do menor posto `r`
 * do vetor continua dentro. Quem tinha exatamente `r` só fica se, em alguma medida
 * com posto `r`, for mais extremo que o vetor. Os demais ficam de fora.
 *
 * @throws RangeError com quantidade errada de medidas ou `NaN`.
 */
export function evaluateMeasures(pool: PreparedPool, measures: ArrayLike<number>): UnifiedEvaluation {
  const { size, sorted, sortedRolling, magnitudes, ranks, byBestRank, rankStarts } = pool;
  const stride = sorted.length;
  const values = Array.from(measures);
  if (values.length !== stride || values.some(Number.isNaN)) {
    throw new RangeError(`Medidas incompletas (${values.length} de ${stride})`);
  }
  const observedRanks = values.map((value, measure) => 1 + countAtLeast(sorted[measure], Math.abs(value)));
  const best = Math.min(...observedRanks);

  // O próprio vetor conta. `best` pode ser `size + 1`, posto que ninguém do grupo tem sem ele.
  let asExtreme = 1 + rankStarts[best];
  const end = best + 1 < rankStarts.length ? rankStarts[best + 1] : rankStarts[best];
  for (let slot = rankStarts[best]; slot < end; slot++) {
    const start = byBestRank[slot] * stride;
    for (let measure = 0; measure < stride; measure++) {
      if (ranks[start + measure] === best && magnitudes[start + measure] > Math.abs(values[measure])) {
        asExtreme++;
        break;
      }
    }
  }

  const unified = asExtreme / (size + 1);
  const direction = (1 + countAtLeast(sortedRolling, values[ROLLING_WEIGHTS])) / (size + 1);
  return {
    pValues: observedRanks.map((rank) => rank / (size + 1)),
    unified,
    direction,
    reading: unifiedReading(unified, direction),
  };
}

export function unifiedReading(unified: number, direction: number): UnifiedReading {
  const { alpha } = UNIFIED_RESULT_PROTOCOL;
  if (unified > alpha) return 'sem-sinal';
  return direction > alpha ? 'desvio-nao-acompanhado' : 'sinal-no-passado';
}

/**
 * Junta as partes calculadas pelos workers, em ordem de índice.
 *
 * @param pool medidas dos históricos honestos de 1 a `plan.replicates`.
 * @param reach medidas dos históricos com desvio de 1 a `plan.reachReplicates`.
 * @throws RangeError se faltar algum histórico.
 */
export function combineUnifiedResult(plan: UnifiedPlan, pool: Float64Array, reach: Float64Array): UnifiedResult {
  const measures = unifiedMeasures(plan.lottery);
  const stride = measures.length;
  if (pool.length !== plan.replicates * stride) {
    throw new RangeError(`Grupo incompleto (${pool.length / stride} de ${plan.replicates} históricos)`);
  }
  if (reach.length !== plan.reachReplicates * stride || reach.some(Number.isNaN)) {
    throw new RangeError(`Alcance incompleto (${reach.length / stride} de ${plan.reachReplicates} históricos)`);
  }
  const prepared = preparePool(plan.lottery, pool);
  const { pValues, unified, direction, reading } = evaluateMeasures(prepared, plan.observed);
  const reached = reachOf(prepared, reach);
  return {
    protocolVersion: UNIFIED_RESULT_PROTOCOL.version,
    lottery: plan.lottery,
    contests: plan.contests,
    training: plan.training,
    validation: plan.contests - plan.training,
    cutoffDate: plan.cutoffDate,
    lastContest: plan.lastContest,
    replicates: plan.replicates,
    measures: measures.map((measure, index) => ({
      measure, value: plan.observed[index], pValue: pValues[index],
    })),
    unified,
    direction,
    reading,
    reach: reached,
    shortWindow: reached < UNIFIED_RESULT_PROTOCOL.reach.minimum,
  };
}

/** Fração dos históricos com desvio em que "pesos no corte" tem valor p até 0,05. */
function reachOf(pool: PreparedPool, reach: Float64Array): number {
  const stride = pool.sorted.length;
  const histories = reach.length / stride;
  let detected = 0;
  for (let history = 0; history < histories; history++) {
    const value = Math.abs(reach[history * stride + WEIGHTS_AT_CUTOFF]);
    const pValue = (1 + countAtLeast(pool.sorted[WEIGHTS_AT_CUTOFF], value)) / (pool.size + 1);
    if (pValue <= UNIFIED_RESULT_PROTOCOL.alpha) detected++;
  }
  return detected / histories;
}
