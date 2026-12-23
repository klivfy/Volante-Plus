import { Lottery } from '../../types/domain';

/**
 * Último concurso até o qual todas as dezenas (e trevos) contados foram
 * conferidos com a Caixa. Zero significa que nada foi conferido ainda.
 *
 * O protocolo da trava exige esta conferência além da evidência: o histórico
 * embutido vem de terceiros. Só aumente um valor junto com o registro da
 * conferência (`docs/estudos/previsibilidade-v2/protocolo-trava.md`).
 */
export const OFFICIALLY_CHECKED_THROUGH: Readonly<Record<Lottery, number>> = {
  [Lottery.MEGA_SENA]: 0,
  [Lottery.MAIS_MILIONARIA]: 0,
  [Lottery.QUINA]: 0,
};
