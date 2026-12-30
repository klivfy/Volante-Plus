'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { Lottery } from '@/types/domain';
import { calculateEV, kellySimulation, PrizeAverage } from '@/engine/expectedValue';
import { prizeProbabilities } from '@/engine/hypergeometric';
import { MAIS_MILIONARIA_FIXED_PRIZES, lotteryRules } from '@/engine/prizeRules';
import BankrollSimulation, { useBankrollSimulation } from './BankrollSimulation';
import { currency, decimal, percent } from './format';
import SectionAccordion from '@/components/SectionAccordion';

/** Valor esperado e Kelly Criterion, com entrada manual de prêmios médios. */
export default function ExpectedValueSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  // Preço oficial da modalidade como default: R$ 6,00 (Mega-Sena e
  // +Milionária) ou R$ 3,00 (Quina) — não um valor que não bata com nenhuma.
  const [ticketCost, setTicketCost] = useState(String(lotteryRules(lottery).betPriceBrl));
  const [accumulated, setAccumulated] = useState('0');
  const [bankroll, setBankroll] = useState('1000');
  // Apostas do concurso. Sem esse número o acumulado entra como se fosse pago
  // por inteiro a quem acertar, o que é um teto, não uma estimativa — a faixa
  // máxima é rateada entre todos os acertadores.
  const [tickets, setTickets] = useState('');
  // Troca de modalidade: o preço da aposta é dado oficial de cada uma, o valor
  // digitado para a anterior não faz sentido continuar em tela. Ajuste durante
  // a renderização (mesmo padrão de page.tsx), não em efeito.
  const [trackedLottery, setTrackedLottery] = useState(lottery);
  if (lottery !== trackedLottery) {
    setTrackedLottery(lottery);
    setTicketCost(String(lotteryRules(lottery).betPriceBrl));
  }

  // Faixas de referência (máxima, intermediária, mais baixa) e prêmios médios
  // ilustrativos por modalidade — dado externo ao engine (não vem de nenhum
  // histórico), só uma estimativa razoável para ilustrar o cálculo. Na
  // +Milionária, as faixas 7–10 têm prêmio FIXO em regulamento (não são
  // estimativa): omiti-las deixava de fora ~R$ 0,78 do EV por aposta.
  const REFERENCE_TIERS: Record<Lottery, { top: string; mid: string; low: string; midPrize: number; lowPrize: number }> = {
    [Lottery.MEGA_SENA]: { top: '6', mid: '5', low: '4', midPrize: 50000, lowPrize: 1000 },
    [Lottery.MAIS_MILIONARIA]: { top: '6+2', mid: '5+0', low: '4+0', midPrize: 30000, lowPrize: 800 },
    [Lottery.QUINA]: { top: '5', mid: '4', low: '3', midPrize: 7000, lowPrize: 150 },
  };
  const ref = REFERENCE_TIERS[lottery];
  const topTierKey = ref.top;
  const midTierKey = ref.mid;
  const lowTierKey = ref.low;
  const prizeAverages: PrizeAverage[] = [
    { tier: topTierKey, averagePrize: 0 }, // a faixa máxima só entra via `accumulatedPrize`
    { tier: midTierKey, averagePrize: ref.midPrize },
    { tier: lowTierKey, averagePrize: ref.lowPrize },
    ...MAIS_MILIONARIA_FIXED_PRIZES.map(({ tier, amount }) => ({ tier, averagePrize: amount })),
  ];

  const cost = Number(ticketCost) || 0;
  const acc = Number(accumulated) || 0;
  const bank = Number(bankroll) || 0;
  const bets = Number(tickets) >= 1 ? Number(tickets) : undefined;

  const ev = calculateEV(lottery, prizeAverages, cost, acc, bets);
  const kelly = kellySimulation(bank, lottery, prizeAverages, cost, acc, bets);
  const prizeTable = Object.fromEntries(prizeAverages.map(({ tier, averagePrize }) => [tier, averagePrize]));
  prizeTable[topTierKey] = ev.accumulatedContribution / prizeProbabilities(lottery)[topTierKey];
  const bankrollState = useBankrollSimulation({ lottery, ticketCost: cost, bankroll: bank, prizeTable });

  return (
    <SectionAccordion title={t('advanced.ev.title')} subtitle={t('advanced.ev.subtitle')}>
      <Stack spacing={2}>
        <Stack direction="row" spacing={2}>
          <TextField
            label={t('advanced.ev.ticketCost')}
            type="number"
            value={ticketCost}
            onChange={(event) => setTicketCost(event.target.value)}
            fullWidth
          />
          <TextField
            label={t('advanced.ev.accumulated')}
            type="number"
            value={accumulated}
            onChange={(event) => setAccumulated(event.target.value)}
            fullWidth
          />
        </Stack>
        <Stack direction="row" spacing={2}>
          <TextField
            label={t('advanced.ev.bankroll')}
            type="number"
            value={bankroll}
            onChange={(event) => setBankroll(event.target.value)}
            fullWidth
          />
          <TextField
            label={t('advanced.ev.tickets')}
            type="number"
            value={tickets}
            onChange={(event) => setTickets(event.target.value)}
            helperText={t('advanced.ev.ticketsHelp')}
            fullWidth
          />
        </Stack>

        <Alert severity={ev.ev > 0 ? 'success' : 'info'}>
          {t('advanced.ev.result', {
            ev: currency.format(ev.ev),
            percent: decimal.format(ev.evPercent),
          })}
        </Alert>

        {acc > 0 && !ev.sharedPool && (
          <Typography variant="body2">{t('advanced.ev.upperBound')}</Typography>
        )}

        {Number.isFinite(ev.breakEvenAccumulated) && (
          <Typography variant="body2" color="text.secondary">
            {t('advanced.ev.breakEven', { value: currency.format(ev.breakEvenAccumulated) })}
          </Typography>
        )}

        <Typography variant="body2" color="text.secondary">
          {t('advanced.ev.kelly', {
            fraction: percent.format(kelly.fraction),
            bet: currency.format(kelly.recommendedBet),
          })}
        </Typography>

        <Typography variant="caption" color="text.secondary">
          {t('advanced.ev.footnote')}
        </Typography>

        <BankrollSimulation
          state={bankrollState}
          ev={ev.ev}
          assumptions={t('advanced.ev.bankrollAssumptions')}
        />
      </Stack>
    </SectionAccordion>
  );
}
