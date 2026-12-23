import { describe, expect, it } from 'vitest';
import { Lottery, NextDrawInfo } from '../../types/domain';
import {
  VIRADA_REFERENCE_TICKETS,
  estimateTickets,
  isMegaDaVirada,
  megaDaViradaOutlook,
} from '../contestEconomics';

const virada: NextDrawInfo = {
  lottery: Lottery.MEGA_SENA,
  contestNumber: 3100,
  drawDate: '2027-01-01',
  estimatedPrize: 1_000_000_000,
  lastCollection: 35_925_480,
};

describe('estimateTickets', () => {
  it('na Virada usa a Virada anterior, não o concurso comum que veio antes', () => {
    expect(isMegaDaVirada(virada)).toBe(true);
    expect(estimateTickets(virada)).toEqual({ tickets: VIRADA_REFERENCE_TICKETS, basis: 'virada' });
  });

  it('em concurso comum divide a arrecadação anterior pelo preço', () => {
    expect(estimateTickets({ ...virada, drawDate: '2027-01-05', estimatedPrize: 3_500_000 }))
      .toEqual({ tickets: 5_987_580, basis: 'last-contest' });
    expect(estimateTickets({
      lottery: Lottery.QUINA, contestNumber: 7194, drawDate: '2027-01-01', estimatedPrize: 6e8, lastCollection: 8_126_586,
    })).toEqual({ tickets: 2_708_862, basis: 'last-contest' });
  });

  it('sem arrecadação não inventa número', () => {
    expect(estimateTickets({ ...virada, estimatedPrize: 1e8, lastCollection: undefined })).toBeNull();
  });
});

describe('megaDaViradaOutlook', () => {
  const quiet = [30, 31, 41, 50, 52, 60];
  const popular = [3, 5, 7, 10, 13, 29];
  const outlook = (games: number[][]) => megaDaViradaOutlook(1e9, VIRADA_REFERENCE_TICKETS, games);

  it('as faixas menores reproduzem o que o concurso 2.955 pagou', () => {
    const paid = (3_921 * 11_931.42 + 308_315 * 216.76) / 3_052_431_720;
    const { averagePrize, averageReturn } = outlook([]);
    const lowerTiers = averageReturn - averagePrize / 50_063_860;
    // A arrecadação de 2.955 destinava 43,79% a prêmios; hoje são 41,68%.
    expect(lowerTiers / 6 / 0.4168).toBeCloseTo(paid / 0.4379, 3);
  });

  it('um jogo comum receberia perto de R$ 98 milhões e perde mais da metade em média', () => {
    const { averagePrize, averageReturn, prize, expectedReturn } = outlook([]);
    expect(averagePrize / 1e6).toBeCloseTo(98.4, 1);
    expect(averageReturn).toBeCloseTo(2.18, 2);
    expect(prize).toBeNull();
    expect(expectedReturn).toBeNull();
  });

  it('dezenas pouco apostadas recebem mais, e a perda esperada continua', () => {
    const { averagePrize, betPrice, prize, expectedReturn } = outlook([quiet]);
    expect(prize!.low).toBeGreaterThan(averagePrize);
    expect(prize!.high).toBeGreaterThan(prize!.low);
    expect(expectedReturn!.high).toBeLessThan(betPrice);
  });

  it('dezenas muito apostadas recebem menos', () => {
    expect(outlook([popular]).prize!.high).toBeLessThan(outlook([]).averagePrize);
  });
});
