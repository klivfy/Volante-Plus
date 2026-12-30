/**
 * Valor esperado do próximo concurso com os prêmios médios medidos
 * (`data/prizeAverages.json`, gerado por `scripts/prize-averages.mjs`).
 * A fonte é de terceiros e não foi conferida com a Caixa.
 */
import data from '../data/prizeAverages.json';
import { Lottery, NextDrawInfo } from '../types/domain';
import { estimateTickets, isMegaDaVirada, viradaLowerTierAverages } from './contestEconomics';
import { calculateEV, EVResult, kellySimulation, KellySimulationResult, PrizeAverage } from './expectedValue';
import { lotteryRules, prizeTiers } from './prizeRules';

const MEASURED = {
  [Lottery.MEGA_SENA]: data.lotteries.MEGA_SENA,
  [Lottery.MAIS_MILIONARIA]: data.lotteries.MAIS_MILIONARIA,
  [Lottery.QUINA]: data.lotteries.QUINA,
};

export interface PrizeAverageBase {
  source: string;
  firstContest: number;
  lastContest: number;
  contests: number;
  /** Datas em `AAAA-MM-DD`. */
  firstDate: string;
  lastDate: string;
}

export function prizeAverageBase(lottery: Lottery): PrizeAverageBase {
  const { firstContest, lastContest, contests, firstDate, lastDate } = MEASURED[lottery];
  return { source: data.source, firstContest, lastContest, contests, firstDate, lastDate };
}

/**
 * Prêmio médio de todas as faixas. A máxima entra com 0: ela vem do prêmio
 * estimado do concurso (`accumulatedPrize`).
 */
export function measuredPrizeAverages(lottery: Lottery): PrizeAverage[] {
  const averages: Record<string, { averagePrize: number }> = MEASURED[lottery].averages;
  return prizeTiers(lottery).map(({ key }, index) => {
    if (index === 0) return { tier: key, averagePrize: 0 };
    const measured = averages[key];
    if (!measured) throw new RangeError(`Sem prêmio médio medido para a faixa ${key}`);
    return { tier: key, averagePrize: measured.averagePrize };
  });
}

/** O que a pessoa digitou no lugar do valor preenchido sozinho. */
export interface NextContestOverrides {
  ticketCost?: number;
  accumulatedPrize?: number;
  /** `null`: sem número de apostas, o resultado é um teto. */
  tickets?: number | null;
  bankroll?: number;
}

export interface NextContestValue {
  ev: EVResult;
  kelly: KellySimulationResult;
  basis: {
    prizeAverages: PrizeAverage[];
    averages: PrizeAverageBase;
    ticketCost: number;
    accumulatedPrize: number;
    tickets: number | null;
    /** `null` quando as apostas foram digitadas ou não há base. */
    ticketsBasis: 'virada' | 'last-contest' | null;
    /** Na Mega da Virada, quina e quadra ficam com 5% do prêmio cada. */
    virada: boolean;
  };
}

export function nextContestValue(
  lottery: Lottery,
  nextDraw: NextDrawInfo | null,
  overrides: NextContestOverrides = {},
): NextContestValue {
  const draw = nextDraw?.lottery === lottery ? nextDraw : null;
  const virada = draw !== null && isMegaDaVirada(draw);
  const lower = virada ? viradaLowerTierAverages() : [];
  const prizeAverages = measuredPrizeAverages(lottery).map(
    (entry) => lower.find((tier) => tier.tier === entry.tier) ?? entry,
  );
  const estimate = overrides.tickets === undefined && draw ? estimateTickets(draw) : null;
  const tickets = overrides.tickets !== undefined ? overrides.tickets : (estimate?.tickets ?? null);
  const ticketCost = overrides.ticketCost ?? lotteryRules(lottery).betPriceBrl;
  const accumulatedPrize = overrides.accumulatedPrize ?? draw?.estimatedPrize ?? 0;
  const bets = tickets ?? undefined;
  return {
    ev: calculateEV(lottery, prizeAverages, ticketCost, accumulatedPrize, bets),
    kelly: kellySimulation(
      overrides.bankroll ?? 0, lottery, prizeAverages, ticketCost, accumulatedPrize, bets,
    ),
    basis: {
      prizeAverages,
      averages: prizeAverageBase(lottery),
      ticketCost,
      accumulatedPrize,
      tickets,
      ticketsBasis: estimate?.basis ?? null,
      virada,
    },
  };
}
