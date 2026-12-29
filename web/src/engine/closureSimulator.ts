import { Lottery } from '../types/domain';
import { guaranteeProbability } from './betPlanning';
import { closureCost, offeredGuarantees } from './closureDesigner';
import { CLOSURE_TABLES } from './closureTables';
import { lotteryRules } from './prizeRules';

/**
 * Jogos típicos do fechamento da Quina, por `dezenas:garantia`. Não há tabela de
 * cobertura para jogos de 5 dezenas: o desenho sai de uma busca que depende das
 * dezenas marcadas, e o total varia. Os valores são a mediana de 60 conjuntos
 * sorteados por tamanho (medida em 29/12/2026); `closureSimulator.test.ts`
 * confere que seguem próximos do que o gerador entrega.
 */
const QUINA_TYPICAL_GAMES: Readonly<Record<string, number>> = {
  '6:3': 4, '7:3': 5, '8:3': 8, '9:3': 12, '10:3': 17, '11:3': 22, '12:3': 31, '13:3': 40, '14:3': 51, '15:3': 62,
  '6:4': 5, '7:4': 9, '8:4': 20, '9:4': 30, '10:4': 53, '11:4': 82, '12:4': 128, '13:4': 183, '14:4': 255, '15:4': 303,
};

export interface ClosureOption {
  guarantee: number;
  games: number;
  /** `false`: total típico, que muda um pouco conforme as dezenas marcadas. */
  exact: boolean;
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
      const key = `${poolSize}:${guarantee}`;
      const exact = numbersPerBet === 6;
      const games = exact ? CLOSURE_TABLES[key]?.length : QUINA_TYPICAL_GAMES[key];
      if (games === undefined) return [];
      return [{
        guarantee,
        games,
        exact,
        cost: closureCost(games, lottery),
        probability: guaranteeProbability(lottery, poolSize, guarantee),
      }];
    });
    rows.push({ poolSize, options });
  }
  return rows;
}
