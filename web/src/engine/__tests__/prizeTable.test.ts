import { describe, expect, it } from 'vitest';
import { Lottery, NextDrawInfo } from '../../types/domain';
import { megaDaViradaOutlook, VIRADA_REFERENCE_TICKETS } from '../contestEconomics';
import { MAIS_MILIONARIA_FIXED_PRIZES, prizeTiers } from '../prizeRules';
import { measuredPrizeAverages, nextContestValue } from '../prizeTable';

describe.each(Object.values(Lottery))('prêmios medidos em %s', (lottery) => {
  it('não deixa nenhuma faixa de fora, e a máxima entra com zero', () => {
    const averages = measuredPrizeAverages(lottery);
    expect(averages.map(({ tier }) => tier)).toEqual(prizeTiers(lottery).map(({ key }) => key));
    expect(averages[0].averagePrize).toBe(0);
    for (const { averagePrize } of averages.slice(1)) expect(averagePrize).toBeGreaterThan(0);
  });

  it('usa o prêmio e a arrecadação do próximo concurso', () => {
    const draw: NextDrawInfo = {
      lottery, contestNumber: 1, drawDate: '2027-01-07', estimatedPrize: 1e7, lastCollection: 3e7,
    };
    const { ev, kelly, basis } = nextContestValue(lottery, draw, { bankroll: 1000 });
    expect(basis.ticketsBasis).toBe('last-contest');
    expect(basis.tickets).toBe(3e7 / basis.ticketCost);
    expect(ev.sharedPool).toBe(true);
    expect(ev.ev).toBeLessThan(0);
    expect(kelly.fraction).toBe(0);
  });

  it('sem conexão, sem prêmio nem apostas; o digitado prevalece', () => {
    expect(nextContestValue(lottery, null).basis).toMatchObject({ accumulatedPrize: 0, tickets: null });
    const typed = nextContestValue(lottery, null, { accumulatedPrize: 5, tickets: 7 }).basis;
    expect(typed).toMatchObject({ accumulatedPrize: 5, tickets: 7, ticketsBasis: null });
  });
});

it('as faixas fixas da +Milionária batem com o regulamento', () => {
  const averages = measuredPrizeAverages(Lottery.MAIS_MILIONARIA);
  for (const { tier, amount } of MAIS_MILIONARIA_FIXED_PRIZES) {
    expect(averages.find((entry) => entry.tier === tier)?.averagePrize).toBe(amount);
  }
});

it('na Virada, o valor esperado coincide com o retorno médio de megaDaViradaOutlook', () => {
  const draw: NextDrawInfo = {
    lottery: Lottery.MEGA_SENA, contestNumber: 3100, drawDate: '2027-01-01', estimatedPrize: 1e9,
  };
  const { ev, basis } = nextContestValue(Lottery.MEGA_SENA, draw);
  const outlook = megaDaViradaOutlook(1e9, VIRADA_REFERENCE_TICKETS);
  expect(basis.virada).toBe(true);
  expect(ev.ev + basis.ticketCost).toBeCloseTo(outlook.averageReturn, 10);
});
