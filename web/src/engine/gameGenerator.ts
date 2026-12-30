import {
  GameBatch,
  GeneratedGame,
  Lottery,
  MAX_GAMES,
  MIN_GAMES,
  NumberPerformance,
  TrevoStrategy,
} from '../types/domain';
import { tierCuts } from './backtestAnalyzer';
import { popularityScore } from './measuredPopularity';
import { hasTrevos, lotteryRules } from './prizeRules';
import { defaultRandom, RandomSource } from './random';
import { optimalTrevoPairs } from './trevoCoverage';

/**
 * Gerador de lotes de jogos simples (6 dezenas na Mega-Sena e +Milionária, 5 na Quina).
 *
 * Fonte única de dados: a lista de `NumberPerformance` produzida pelo
 * `analyzeBacktest` — do cache `auto` ou do cache `manual` gravado pelo
 * backtesting (botão "Usar estes dados para gerar jogos"; ver
 * `usePerformanceCache`). Todo lote é `STRATEGY_LABEL`.
 *
 * O lote maximiza a chance de algum prêmio com dezenas disjuntas e, na
 * +Milionária econômica, com o arranjo ótimo de duplas de trevo.
 * Os pesos do backtest orientam a escolha dos números em cada arranjo.
 * No padrão, a estimativa de popularidade desempata os candidatos.
 *
 * WHY (tiers recalculados aqui): o tier gravado em cada `NumberPerformance` é
 * relativo ao universo inteiro da loteria. No modo Fechamento o universo
 * encolhe para as dezenas marcadas no volante, então as fatias 40/30/30
 * precisam ser recalculadas sobre o conjunto elegível — caso contrário um
 * fechamento só com dezenas "frias" ficaria sem tier top algum.
 */

/** Rótulo do lote gerado a partir do desempenho do backtest. */
export const STRATEGY_LABEL = 'Backtest-Driven';

/**
 * - `BACKTEST_TIERS` (padrão): sorteio por tiers ponderados pelo desempenho
 *   do backtest + desempate de popularidade entre `PAYOUT_CANDIDATES`
 *   candidatas — a mesma lógica do `GameGenerator.kt`. É o caminho que faz o
 *   botão "Usar estes dados para gerar jogos" refletir de fato os dados na
 *   geração das combinações.
 * - `FREQUENCY_TIERS`: só os tiers, sem desempate de popularidade. Mantido
 *   para o backtest e o benchmark, que medem o método por frequência pura.
 */
export type GenerationStrategy = 'BACKTEST_TIERS' | 'FREQUENCY_TIERS';

/**
 * Candidatas avaliadas por jogo no desempate de popularidade (`BACKTEST_TIERS`).
 *
 * WHY 12 e não o mínimo global: escolher sempre a combinação menos popular
 * faria todo usuário do app jogar o mesmo bilhete — e o app, ele mesmo,
 * viraria a fonte de popularidade. Com 12 candidatas sorteadas pelos tiers o
 * jogo escolhido continua aleatório, mas cai entre as menos disputadas.
 * Mesmo valor de `GameGenerator.kt#PAYOUT_CANDIDATES`.
 */
export const PAYOUT_CANDIDATES = 12;

/**
 * Espalhamento de pesos abaixo do qual o ranking é considerado sem
 * informação e o sorteio degenera em tier único (uniforme). Mesmo valor de
 * `GameGenerator.kt#UNINFORMATIVE_WEIGHT_SPREAD`.
 */
export const UNINFORMATIVE_WEIGHT_SPREAD = 1e-9;

/** Proporção-alvo de vagas por tier (o low fica com o restante, 10%). */
export const TOP_TIER_SHARE = 0.7;
export const MID_TIER_SHARE = 0.2;

const TOP_TIER_INDEX = 0;
const MID_TIER_INDEX = 1;
const LOW_TIER_INDEX = 2;

export interface GenerateOptions {
  /** Desempenho dos trevos 1..6; vazio ou incompleto cai no fallback uniforme. */
  trevoPerformances?: NumberPerformance[];
  /** Cobertura de trevos; padrão `ECONOMICO` (1 dupla por jogo). */
  trevoStrategy?: TrevoStrategy;
  /** Modo Fechamento: restringe o sorteio às dezenas marcadas no volante. */
  pool?: Iterable<number>;
  /** Injetável para lotes reproduzíveis e testes determinísticos. */
  random?: RandomSource;
  /** Estratégia de sorteio; padrão `BACKTEST_TIERS`. */
  strategy?: GenerationStrategy;
}

/**
 * Quantos jogos cabem num lote sem repetir nenhuma dezena entre eles.
 *
 * A deduplicação absoluta trata as dezenas elegíveis como um bolo que não se
 * repõe: 8 jogos de Mega-Sena exigem 48 dezenas distintas. Com um fechamento
 * de 15 dezenas, por exemplo, só há espaço para 2 jogos.
 */
export function maxDistinctGames(lottery: Lottery, eligibleCount: number): number {
  return Math.floor(eligibleCount / lotteryRules(lottery).numbersPerBet);
}

/**
 * Gera um lote de `count` jogos a partir do desempenho medido das dezenas.
 *
 * O lote pode sair menor que `count`: ver `maxDistinctGames`.
 *
 * @param count quantidade de jogos, em `MIN_GAMES`..`MAX_GAMES`.
 * @param performances desempenho das dezenas; obrigatório e não vazio.
 * @throws RangeError quando `count` está fora dos limites, o desempenho está
 *   vazio/insuficiente ou o fechamento contém dezenas inválidas.
 */
export function generateGames(
  lottery: Lottery,
  count: number,
  performances: NumberPerformance[],
  options: GenerateOptions = {},
): GameBatch {
  return createBatchGenerator(lottery, count, performances, options)();
}

/**
 * Prepara a geração uma vez e devolve uma função que sorteia um lote por
 * chamada. É o mesmo gerador de `generateGames`, para quem precisa de milhares
 * de lotes com as mesmas entradas (validação do backtesting): validar as
 * entradas e fatiar os tiers a cada lote não muda o resultado.
 *
 * @throws RangeError nas mesmas condições de `generateGames`.
 */
export function createBatchGenerator(
  lottery: Lottery,
  count: number,
  performances: NumberPerformance[],
  options: GenerateOptions = {},
): () => GameBatch {
  const rules = lotteryRules(lottery);
  const random = options.random ?? defaultRandom;
  const trevoStrategy = options.trevoStrategy ?? TrevoStrategy.ECONOMICO;

  if (!Number.isInteger(count) || count < MIN_GAMES || count > MAX_GAMES) {
    throw new RangeError(
      `Quantidade de jogos deve estar em ${MIN_GAMES}..${MAX_GAMES} (recebido: ${count})`,
    );
  }
  if (performances.length === 0) {
    throw new RangeError('Geração exige o desempenho das dezenas (lista vazia)');
  }

  const inUniverse = (number: number): boolean =>
    Number.isInteger(number) && number >= 1 && number <= rules.numberUniverse;

  const pool = options.pool === undefined ? null : [...options.pool];
  if (pool !== null) {
    if (new Set(pool).size !== pool.length) {
      throw new RangeError('Dezenas repetidas no fechamento');
    }
    const invalid = pool.find((number) => !inUniverse(number));
    if (invalid !== undefined) {
      throw new RangeError(
        `Dezena ${invalid} do fechamento fora do intervalo 1..${rules.numberUniverse}`,
      );
    }
  }
  const poolSet = pool === null ? null : new Set(pool);

  const eligibleByNumber = new Map<number, NumberPerformance>();
  for (const performance of performances) {
    const { number } = performance;
    if (inUniverse(number) && (poolSet === null || poolSet.has(number))) {
      eligibleByNumber.set(number, performance);
    }
  }
  const eligible = [...eligibleByNumber.values()];
  if (eligible.length < rules.numbersPerBet) {
    throw new RangeError(
      `Desempenho insuficiente para formar um jogo (dezenas elegíveis: ${eligible.length})`,
    );
  }

  const strategy = options.strategy ?? 'BACKTEST_TIERS';
  const effectiveCount = Math.min(count, maxDistinctGames(lottery, eligible.length));
  const context: BuildContext = {
    gameSize: rules.numbersPerBet,
    numberTiers: tiersOf(eligible),
    lottery,
    random,
  };
  const trevoTiers =
    hasTrevos(lottery) && trevoStrategy !== TrevoStrategy.COBERTURA_TOTAL
      ? buildTrevoTiers(lottery, options.trevoPerformances ?? [])
      : null;

  return () => {
    /** 1 na posição de cada dezena já usada no lote. */
    const taken = new Uint8Array(rules.numberUniverse + 1);
    const games: GeneratedGame[] = [];

    for (let index = 0; index < effectiveCount; index++) {
      const numbers =
        strategy === 'BACKTEST_TIERS'
          ? leastPopularCandidate(taken, context)
          : pickNumbers(context, taken);
      for (const number of numbers) taken[number] = 1;
      games.push({ numbers });
    }

    if (trevoTiers !== null) {
      const trevos: number[] = [];
      const takenTrevos = new Uint8Array(rules.trevoUniverse + 1);
      while (trevos.length < rules.trevoUniverse) {
        const trevo = pickFromTiers(trevoTiers, takenTrevos, random);
        if (trevo === null) throw new Error('Universo de trevos incompleto');
        takenTrevos[trevo] = 1;
        trevos.push(trevo);
      }
      optimalTrevoPairs(effectiveCount, trevos).forEach((pair, index) => {
        games[index].trevoDuplas = [pair];
      });
    } else if (hasTrevos(lottery)) {
      for (const game of games) game.trevoDuplas = allTrevoPairs(lottery);
    }

    return {
      lottery,
      games,
      strategyLabel: STRATEGY_LABEL,
      performancesSnapshot: eligible,
      ...(pool === null ? {} : { sourcePool: [...pool].sort((a, b) => a - b) }),
    };
  };
}

/** Desempate por rateio entre jogos com a mesma cobertura do lote. */
function leastPopularCandidate(taken: Uint8Array, context: BuildContext): number[] {
  let best: number[] = [];
  let bestPenalty = Infinity;
  for (let i = 0; i < PAYOUT_CANDIDATES; i++) {
    const candidate = pickNumbers(context, taken);
    const penalty = popularityScore(context.lottery, candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = candidate;
    }
  }
  return best;
}

/** Dezenas de um tier e seus pesos, na mesma ordem do ranking. */
export interface Tier {
  numbers: readonly number[];
  weights: Float64Array;
}

interface BuildContext {
  gameSize: number;
  numberTiers: Tier[];
  lottery: Lottery;
  random: RandomSource;
}

/** Um jogo em ordem crescente. `taken` volta como entrou: quem aceita o jogo é que o marca. */
function pickNumbers(context: BuildContext, taken: Uint8Array): number[] {
  const picked: number[] = [];
  while (picked.length < context.gameSize) {
    const number = pickFromTiers(context.numberTiers, taken, context.random);
    if (number === null) throw new Error('Dezenas elegíveis esgotadas');
    taken[number] = 1;
    let slot = picked.length;
    while (slot > 0 && picked[slot - 1] > number) {
      picked[slot] = picked[slot - 1];
      slot--;
    }
    picked[slot] = number;
  }
  for (const number of picked) taken[number] = 0;
  return picked;
}

/**
 * Sorteia o tier pela proporção-alvo e depois a dezena, ponderada pelo peso.
 * Se o tier sorteado já se esgotou, percorre os demais em ordem circular —
 * nunca devolve um jogo incompleto enquanto houver dezena disponível.
 */
function pickFromTiers(
  tiers: readonly Tier[],
  taken: Uint8Array,
  random: RandomSource,
): number | null {
  const roll = random.nextFloat();
  const start =
    roll < TOP_TIER_SHARE
      ? TOP_TIER_INDEX
      : roll < TOP_TIER_SHARE + MID_TIER_SHARE
        ? MID_TIER_INDEX
        : LOW_TIER_INDEX;

  for (let offset = 0; offset < tiers.length; offset++) {
    const number = weightedPick(tiers[(start + offset) % tiers.length], taken, random);
    if (number !== null) return number;
  }
  return null;
}

/**
 * Roleta proporcional ao peso entre as dezenas livres do tier; pesos todos
 * nulos degeneram em uniforme. `null` quando o tier não tem dezena livre.
 *
 * WHY (laços sem listas intermediárias): é o ponto mais quente do backtesting,
 * chamado milhões de vezes. A soma dos pesos percorre as livres em ordem, e não
 * por subtração: a ordem das contas faz parte da paridade com o Kotlin.
 */
function weightedPick(
  { numbers, weights }: Tier,
  taken: Uint8Array,
  random: RandomSource,
): number | null {
  let total = 0;
  let free = 0;
  for (let i = 0; i < numbers.length; i++) {
    if (taken[numbers[i]] === 0) {
      total += weights[i];
      free++;
    }
  }
  if (free === 0) return null;

  const uniform = total <= 0;
  let threshold = uniform ? random.nextInt(free) : random.nextFloat() * total;
  let last: number | null = null;
  for (let i = 0; i < numbers.length; i++) {
    if (taken[numbers[i]] !== 0) continue;
    last = numbers[i];
    if (uniform) {
      if (threshold-- === 0) return last;
    } else {
      threshold -= weights[i];
      if (threshold <= 0) return last;
    }
  }
  return last;
}

/**
 * Fatia o ranking em top/mid/low pelos percentis 40/30/30.
 *
 * WHY (empate total vira tier único — porta do `GameGenerator.kt`): quando
 * todas as dezenas têm o mesmo peso — o caso documentado de histórico vazio,
 * em que o analisador declara devolver "sorteio puro" — o ranking é decidido
 * inteiramente pelo desempate por número. Fatiar esse ranking criava três
 * tiers arbitrários (1..24, 25..42, 43..60) e o sorteio de tier dava 70% das
 * vagas às 24 primeiras dezenas: um viés forte, inventado a partir de zero
 * informação, e ainda por cima concentrado na faixa de aniversário, a mais
 * disputada de todas. Sem informação que ordene as dezenas, o único sorteio
 * defensável é o uniforme, e é o que um tier único produz.
 */
export function tiersOf(performances: NumberPerformance[]): Tier[] {
  const weights = performances.map((performance) => performance.weight);
  const spread = Math.max(...weights) - Math.min(...weights);
  if (spread <= UNINFORMATIVE_WEIGHT_SPREAD) {
    return [tierOf(performances)];
  }

  const ranked = [...performances].sort(
    (a, b) => b.weight - a.weight || a.number - b.number,
  );
  const [topCut, midCut] = tierCuts(ranked.length);
  return [
    tierOf(ranked.slice(0, topCut)),
    tierOf(ranked.slice(topCut, midCut)),
    tierOf(ranked.slice(midCut)),
  ];
}

function tierOf(performances: readonly NumberPerformance[]): Tier {
  return {
    numbers: performances.map((performance) => performance.number),
    weights: Float64Array.from(performances, (performance) => Math.max(0, performance.weight)),
  };
}

/**
 * Tiers dos trevos 1..6. WHY: quando o backtest não produziu desempenho de
 * trevos (ou produziu incompleto), o fallback é peso igual para todos — melhor
 * um sorteio uniforme honesto que um ranking sobre dados parciais.
 */
function buildTrevoTiers(
  lottery: Lottery,
  trevoPerformances: NumberPerformance[],
): Tier[] {
  const universe = trevoUniverse(lottery);
  const covered = trevoPerformances.filter((performance) =>
    universe.includes(performance.number),
  );
  const complete =
    new Set(covered.map((performance) => performance.number)).size === universe.length;

  const source = complete
    ? covered
    : universe.map<NumberPerformance>((number) => ({
        number,
        hitCount: 0,
        simulatedHitRate: 0,
        weight: 1,
        tier: 'mid',
      }));

  return tiersOf(source);
}

/** As C(6,2) = 15 duplas possíveis de trevos (Cobertura total). */
export function allTrevoPairs(lottery: Lottery): [number, number][] {
  const universe = trevoUniverse(lottery);
  const pairs: [number, number][] = [];
  for (let i = 0; i < universe.length; i++) {
    for (let j = i + 1; j < universe.length; j++) {
      pairs.push([universe[i], universe[j]]);
    }
  }
  return pairs;
}

function trevoUniverse(lottery: Lottery): number[] {
  const { trevoUniverse: size } = lotteryRules(lottery);
  return Array.from({ length: size }, (_, index) => index + 1);
}
