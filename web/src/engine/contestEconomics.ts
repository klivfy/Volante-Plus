import { Lottery, NextDrawInfo } from '../types/domain';
import { POPULARITY_MODELS, measuredPopularity } from './measuredPopularity';
import type { PrizeAverage } from './expectedValue';
import { prizeProbabilities } from './hypergeometric';
import { crowdingFactor, uniformSelectionProbability } from './payoutShare';
import { lotteryRules } from './prizeRules';

/**
 * Quantas apostas o próximo concurso deve ter e, na Mega da Virada, quanto um
 * jogo receberia e devolveria em média. Regra espelhada em
 * `AccumulatedReturn.kt`.
 */

/**
 * Última Mega da Virada: concurso 2.955, com R$ 3.052.431.720 arrecadados e
 * aposta a R$ 6. O concurso anterior à Virada não serve de base: a Virada recebe
 * cerca de 85 vezes mais apostas.
 */
export const VIRADA_REFERENCE_CONTEST = 2955;
export const VIRADA_REFERENCE_TICKETS = 508_738_620;

/** Abaixo disso, a data de 1º de janeiro não basta para chamar o concurso de Virada. */
const VIRADA_MIN_PRIZE = 500_000_000;

/**
 * Quina e quadra da Virada, líquidas, como fração da arrecadação: 41,68% vira
 * prêmio, cada faixa fica com 5% dele e a quina paga 30% de imposto. Com os
 * 43,79% da época, a conta reproduz o que o concurso 2.955 pagou.
 */
const VIRADA_LOWER_TIERS_SHARE = 0.4168 * (0.05 * 0.7 + 0.05);

/**
 * Prêmio médio líquido da quina e da quadra na Virada. Somadas pelas chances,
 * as duas faixas devolvem `VIRADA_LOWER_TIERS_SHARE` do preço da aposta.
 */
export function viradaLowerTierAverages(): PrizeAverage[] {
  const lottery = Lottery.MEGA_SENA;
  const probabilities = prizeProbabilities(lottery);
  const tierPool = lotteryRules(lottery).betPriceBrl * 0.4168 * 0.05;
  return [
    { tier: '5', averagePrize: (tierPool * 0.7) / probabilities['5'] },
    { tier: '4', averagePrize: tierPool / probabilities['4'] },
  ];
}

export function isMegaDaVirada(draw: NextDrawInfo): boolean {
  return draw.lottery === Lottery.MEGA_SENA &&
    /^\d{4}-01-01/.test(draw.drawDate) &&
    draw.estimatedPrize >= VIRADA_MIN_PRIZE;
}

export interface TicketEstimate {
  tickets: number;
  basis: 'virada' | 'last-contest';
}

/**
 * Apostas simples esperadas no próximo concurso, ou `null` sem base para
 * estimar. Repetir a arrecadação do concurso anterior erra 19% na Mega-Sena e
 * 10% na Quina, na mediana, e mais quando o prêmio sobe muito.
 */
export function estimateTickets(draw: NextDrawInfo): TicketEstimate | null {
  if (isMegaDaVirada(draw)) return { tickets: VIRADA_REFERENCE_TICKETS, basis: 'virada' };
  if (!draw.lastCollection) return null;
  const tickets = Math.round(draw.lastCollection / lotteryRules(draw.lottery).betPriceBrl);
  return tickets >= 1 ? { tickets, basis: 'last-contest' } : null;
}

export interface Range {
  low: number;
  high: number;
}

export interface ViradaOutlook {
  betPrice: number;
  /** Prêmio médio de um jogo de popularidade média que acerte a sena. */
  averagePrize: number;
  /** Retorno médio por aposta de um jogo de popularidade média, em reais. */
  averageReturn: number;
  /** Os mesmos valores para os jogos informados; `null` sem jogos. */
  prize: Range | null;
  expectedReturn: Range | null;
}

const average = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

const rangeOf = (values: readonly number[]): Range => ({
  low: Math.min(...values),
  high: Math.max(...values),
});

/**
 * Mega da Virada com prêmio `prize` e `tickets` apostas. As faixas dos jogos vêm
 * dos dois expoentes do estudo de popularidade. As faixas menores só melhoram no
 * extremo teórico, para o outro extremo ficar conservador.
 */
export function megaDaViradaOutlook(
  prize: number,
  tickets: number,
  games: readonly (readonly number[])[] = [],
): ViradaOutlook {
  const lottery = Lottery.MEGA_SENA;
  const { betPriceBrl } = lotteryRules(lottery);
  const probability = uniformSelectionProbability(lottery);
  const lowerTiers = betPriceBrl * VIRADA_LOWER_TIERS_SHARE;
  const prizeOf = (popularity: number): number =>
    prize * crowdingFactor(Math.min(1, probability * popularity), tickets);

  const averagePrize = prizeOf(1);
  const summary = { betPrice: betPriceBrl, averagePrize, averageReturn: probability * averagePrize + lowerTiers };
  const model = POPULARITY_MODELS[lottery];
  if (!model || games.length === 0) return { ...summary, prize: null, expectedReturn: null };

  const popularity = (game: readonly number[], exponent: number): number =>
    measuredPopularity(lottery, game, exponent) ?? 1;
  const { estimated, theoretical } = model.exponents;
  const estimatedPrize = average(games.map((game) => prizeOf(popularity(game, estimated))));
  const theoreticalPrize = average(games.map((game) => prizeOf(popularity(game, theoretical))));
  const theoreticalLower = average(games.map((game) => lowerTiers / popularity(game, 1)));
  return {
    ...summary,
    prize: rangeOf([estimatedPrize, theoreticalPrize]),
    expectedReturn: rangeOf([
      probability * estimatedPrize + lowerTiers,
      probability * theoreticalPrize + theoreticalLower,
    ]),
  };
}
