'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import GameCountControl from '@/components/GameCountControl';
import { useAdvancedWorker } from '@/hooks/useAdvancedWorker';
import { getDraws } from '@/services/db';
import { Lottery, MIN_GAMES } from '@/types/domain';
import { currency, MIN_HISTORY, percent } from './format';

/** Simulação de banca das duas seções de valor esperado. */
export default function BankrollSimulation({
  lottery,
  ticketCost,
  bankroll,
  ev,
  prizeTable,
  assumptions,
}: {
  lottery: Lottery;
  ticketCost: number;
  bankroll: number;
  /** Valor esperado líquido de uma aposta. */
  ev: number;
  prizeTable: Record<string, number>;
  assumptions: string;
}) {
  const { t } = useTranslation();
  const [gamesPerContest, setGamesPerContest] = useState(MIN_GAMES);
  const simulationKey = JSON.stringify([lottery, ticketCost, bankroll, prizeTable, gamesPerContest]);
  const simulation = useAdvancedWorker('bankroll', simulationKey);

  const simulate = (): void =>
    simulation.run(async () => {
      const draws = await getDraws(lottery);
      if (draws.length < MIN_HISTORY) throw new Error(t('advanced.benchmark.notEnoughData'));
      return { lottery, draws, gamesPerContest, initialBankroll: bankroll, ticketCost, prizeTable };
    });

  return (
    <>
      <GameCountControl
        label={t('backtesting.gamesPerContest')}
        value={gamesPerContest}
        onChange={setGamesPerContest}
        disabled={simulation.loading}
      />
      <Typography variant="body2">
        {t('advanced.ev.lotValue', {
          cost: currency.format(ticketCost * gamesPerContest),
          ev: currency.format(ev * gamesPerContest),
        })}
      </Typography>
      <Button
        variant="outlined"
        onClick={simulate}
        disabled={simulation.loading || ticketCost <= 0 || bankroll <= 0}
      >
        {simulation.loading ? t('advanced.running') : t('advanced.ev.simulateBankroll')}
      </Button>
      <Typography variant="caption" color="text.secondary">
        {assumptions}
      </Typography>
      {simulation.error && <Alert severity="error">{simulation.error}</Alert>}
      {simulation.result && (
        <Alert severity="info">
          {t('advanced.ev.bankrollResult', {
            balance: currency.format(simulation.result.medianFinalBankroll),
            profit: percent.format(simulation.result.probProfit),
            insufficient: percent.format(simulation.result.bankruptcyRate),
          })}
        </Alert>
      )}
    </>
  );
}
