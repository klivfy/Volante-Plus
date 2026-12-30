'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import SectionAccordion from '@/components/SectionAccordion';
import { prizeProbabilities } from '@/engine/hypergeometric';
import { lotteryRules, prizeTiers } from '@/engine/prizeRules';
import { nextContestValue } from '@/engine/prizeTable';
import { useNextDraw } from '@/hooks/useNextDraw';
import { Lottery } from '@/types/domain';
import BankrollSimulation, { useBankrollSimulation } from './BankrollSimulation';
import { currency, decimal, integer, percent } from './format';

const day = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
const formatDay = (iso: string): string => day.format(new Date(iso));

/**
 * Valor esperado do próximo concurso com os prêmios médios medidos. Só no
 * programa do Windows.
 */
export default function NextContestValueSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  const next = useNextDraw(lottery);
  // Só o que a pessoa digitou fica em estado. O resto vem da busca, que assim
  // nunca sobrescreve um campo editado.
  const [typed, setTyped] = useState<{ cost?: string; prize?: string; tickets?: string }>({});
  const [bankroll, setBankroll] = useState('1000');
  const [trackedLottery, setTrackedLottery] = useState(lottery);
  if (lottery !== trackedLottery) {
    setTrackedLottery(lottery);
    setTyped({});
  }

  const bank = Number(bankroll) || 0;
  const { ev, kelly, basis } = nextContestValue(lottery, next.data, {
    bankroll: bank,
    ...(typed.cost === undefined ? {} : { ticketCost: Number(typed.cost) || 0 }),
    ...(typed.prize === undefined ? {} : { accumulatedPrize: Number(typed.prize) || 0 }),
    ...(typed.tickets === undefined
      ? {}
      : { tickets: Number(typed.tickets) >= 1 ? Number(typed.tickets) : null }),
  });

  const topTier = prizeTiers(lottery)[0].key;
  const prizeTable = Object.fromEntries(
    basis.prizeAverages.map(({ tier, averagePrize }) => [tier, averagePrize]),
  );
  prizeTable[topTier] = ev.accumulatedContribution / prizeProbabilities(lottery)[topTier];
  const bankrollState = useBankrollSimulation({
    lottery, ticketCost: basis.ticketCost, bankroll: bank, prizeTable,
  });

  const drawInfo = next.data && {
    contest: integer.format(next.data.contestNumber),
    date: next.data.drawDate.slice(0, 10).split('-').reverse().join('/'),
  };
  const prizeHelp =
    typed.prize !== undefined
      ? t('advanced.evNext.typed')
      : drawInfo && next.data!.estimatedPrize > 0
        ? t('advanced.evNext.prizeFrom', drawInfo)
        : t('advanced.evNext.noBase');
  const ticketsHelp =
    typed.tickets !== undefined
      ? t('advanced.evNext.typed')
      : basis.ticketsBasis === 'virada'
        ? t('advanced.evNext.ticketsVirada')
        : basis.ticketsBasis === 'last-contest'
          ? t('advanced.evNext.ticketsLastContest')
          : t('advanced.evNext.noBase');

  return (
    <SectionAccordion title={t('advanced.ev.title')} subtitle={t('advanced.evNext.subtitle')}>
      <Stack spacing={2}>
        {next.loading && <Typography variant="body2">{t('advanced.evNext.loading')}</Typography>}
        {next.error && <Alert severity="warning">{t('advanced.evNext.offline')}</Alert>}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label={t('advanced.evNext.prize')}
            type="number"
            value={typed.prize ?? (basis.accumulatedPrize || '')}
            onChange={(event) => setTyped((old) => ({ ...old, prize: event.target.value }))}
            helperText={prizeHelp}
            fullWidth
          />
          <TextField
            label={t('advanced.evNext.tickets')}
            type="number"
            value={typed.tickets ?? basis.tickets ?? ''}
            onChange={(event) => setTyped((old) => ({ ...old, tickets: event.target.value }))}
            helperText={ticketsHelp}
            fullWidth
          />
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label={t('advanced.ev.ticketCost')}
            type="number"
            value={typed.cost ?? String(lotteryRules(lottery).betPriceBrl)}
            onChange={(event) => setTyped((old) => ({ ...old, cost: event.target.value }))}
            fullWidth
          />
          <TextField
            label={t('advanced.ev.bankroll')}
            type="number"
            value={bankroll}
            onChange={(event) => setBankroll(event.target.value)}
            fullWidth
          />
        </Stack>

        <Alert severity="info">
          {t('advanced.ev.result', {
            ev: currency.format(ev.ev),
            percent: decimal.format(ev.evPercent),
          })}
        </Alert>
        {basis.accumulatedPrize > 0 && !ev.sharedPool && (
          <Typography variant="body2">{t('advanced.evNext.upperBound')}</Typography>
        )}
        {basis.accumulatedPrize <= 0 && (
          <Typography variant="body2">{t('advanced.evNext.withoutPrize')}</Typography>
        )}
        <Typography variant="body2">
          {ev.ev < 0
            ? t('advanced.evNext.kellyNegative')
            : t('advanced.evNext.kelly', {
                fraction: percent.format(kelly.fraction),
                bet: currency.format(kelly.recommendedBet),
              })}
        </Typography>

        <Typography variant="caption" color="text.secondary">
          {t('advanced.evNext.averagesBase', {
            contests: integer.format(basis.averages.contests),
            first: integer.format(basis.averages.firstContest),
            last: integer.format(basis.averages.lastContest),
            firstDate: formatDay(basis.averages.firstDate),
            lastDate: formatDay(basis.averages.lastDate),
          })}
        </Typography>
        {basis.virada && (
          <Typography variant="caption" color="text.secondary">
            {t('advanced.evNext.virada')}
          </Typography>
        )}
        <Typography variant="caption" color="text.secondary">
          {t('advanced.ev.footnote')}
        </Typography>

        <BankrollSimulation
          state={bankrollState}
          ev={ev.ev}
          assumptions={t('advanced.evNext.bankrollAssumptions')}
        />
      </Stack>
    </SectionAccordion>
  );
}
