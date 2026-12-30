import { Lottery } from '../types/domain';
import { guaranteeProbability } from './betPlanning';
import { closureCost, closureTable, offeredGuarantees } from './closureDesigner';
import { lotteryRules } from './prizeRules';

export interface ClosureOption {
  guarantee: number;
  games: number;
  cost: number;
  /** Chance, por concurso, de o sorteio trazer dezenas suficientes para a garantia valer. */
  probability: number;
}

export interface ClosureOptionsRow {
  poolSize: number;
  options: ClosureOption[];
}

/** Cada quantidade de dezenas que a loteria aceita, com jogos, custo e chance de cada garantia. */
export function compareClosures(lottery: Lottery): ClosureOptionsRow[] {
  const { numbersPerBet, maxSelection } = lotteryRules(lottery);
  const guarantees = offeredGuarantees(lottery);
  const rows: ClosureOptionsRow[] = [];
  for (let poolSize = numbersPerBet + 1; poolSize <= maxSelection; poolSize++) {
    const options = guarantees.flatMap((guarantee): ClosureOption[] => {
      const games = closureTable(poolSize, numbersPerBet, guarantee)?.length;
      if (games === undefined) return [];
      return [{
        guarantee,
        games,
        cost: closureCost(games, lottery),
        probability: guaranteeProbability(lottery, poolSize, guarantee),
      }];
    });
    rows.push({ poolSize, options });
  }
  return rows;
}
