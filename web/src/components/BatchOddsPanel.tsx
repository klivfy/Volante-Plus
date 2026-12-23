'use client';

import CalculateIcon from '@mui/icons-material/Calculate';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { BatchOdds, concursosForNoPrize } from '../engine/batchOdds';
import { calculateEV } from '../engine/expectedValue';
import { lotteryRules, prizeTiers } from '../engine/prizeRules';
import { Lottery, NextDrawInfo } from '../types/domain';

export interface BatchOddsPanelProps {
  lottery: Lottery;
  odds: BatchOdds;
  /**
   * 'model': prévia em tempo real do lote-modelo (jogos disjuntos), antes de
   * gerar — acompanha o seletor "Quantos jogos". 'batch': o lote concreto em
   * tela, medido jogo a jogo (inclusive fechamento, com sobreposição).
   */
  scope: 'model' | 'batch';
  /** Próximo concurso com o prêmio principal estimado; ausente sem rede. */
  nextDraw?: NextDrawInfo | null;
  /** Apostas do concurso informadas pela pessoa; sem elas não há rateio. */
  tickets?: number;
}

/** Padrão das outras telas: formatador em escopo de módulo, não por render. */
const percent = (p: number): string => (p * 100).toFixed(2).replace('.', ',');
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Chance de ao menos um prêmio no lote. O cálculo exato de batchOdds.ts
 * considera as sobreposições entre jogos e as duplas de trevo.
 */
export default function BatchOddsPanel({
  lottery,
  odds,
  scope,
  nextDraw,
  tickets,
}: BatchOddsPanelProps) {
  const { t } = useTranslation();
  const oneIn = Math.round(1 / odds.anyPrizeProbability).toLocaleString('pt-BR');
  // A faixa mais baixa é a última da lista (ordenada da mais alta para a mais baixa).
  const minimumTier = prizeTiers(lottery).slice(-1)[0];
  const dedupGain = odds.anyPrizeProbabilityRepeatedDuplas
    ? (odds.anyPrizeProbability - odds.anyPrizeProbabilityRepeatedDuplas) * 100
    : null;
  const { betPriceBrl } = lotteryRules(lottery);
  const cost = odds.betsCount * betPriceBrl;
  const contest = nextDraw && nextDraw.estimatedPrize > 0 ? nextDraw : null;
  // Só a faixa principal: as menores são rateadas sobre a arrecadação, que o
  // app não conhece.
  const topPrizeReturn =
    contest && tickets !== undefined
      ? odds.betsCount *
        calculateEV(lottery, [], betPriceBrl, contest.estimatedPrize, tickets).accumulatedContribution
      : null;

  return (
    <Card variant="outlined" data-testid="batch-odds-panel">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CalculateIcon fontSize="small" color="primary" />
          {/* Título de seção real (h2) para navegação por leitor de tela;
              o valor percentual abaixo é texto, não título (heading-order). */}
          <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
            {t('batchOdds.title')}
          </Typography>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {scope === 'model'
            ? t('batchOdds.scopeModel', { games: odds.gamesCount })
            : t('batchOdds.scopeBatch', { games: odds.gamesCount })}
        </Typography>

        <Box aria-live="polite" sx={{ mt: 1 }}>
          <Typography variant="h4" component="p" sx={{ fontWeight: 700 }} color="primary.main">
            {percent(odds.anyPrizeProbability)}%
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('batchOdds.anyPrizeLabel')} · {t('batchOdds.oneIn', { oneIn })}
          </Typography>
        </Box>

        <Stack spacing={0.75} sx={{ mt: 1.5 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">
              {t('batchOdds.costRow', { count: odds.betsCount })}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {currency.format(cost)}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">
              {t('batchOdds.expectedRow')}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {odds.expectedPrizedGames.toFixed(3).replace('.', ',')}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">
              {t('batchOdds.concursosRow')}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {concursosForNoPrize(odds.noPrizeProbability, 0.5).toLocaleString('pt-BR')}
            </Typography>
          </Stack>
          {dedupGain !== null && (
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">
                {t('batchOdds.dedupGainRow')}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {t('batchOdds.dedupGainValue', {
                  gain: dedupGain.toFixed(2).replace('.', ','),
                })}
              </Typography>
            </Stack>
          )}
        </Stack>

        {contest && (
          <Box sx={{ mt: 1.5 }} data-testid="contest-return">
            <Typography variant="body2" color="text.secondary">
              {topPrizeReturn === null
                ? t('batchOdds.returnNeedsTickets', { contest: contest.contestNumber })
                : t('batchOdds.returnValue', {
                    contest: contest.contestNumber,
                    value: currency.format(topPrizeReturn),
                    cost: currency.format(cost),
                  })}
            </Typography>
            {topPrizeReturn !== null && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                {t('batchOdds.returnNote')}
              </Typography>
            )}
          </Box>
        )}

        <Divider sx={{ my: 1.5 }} />

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          {t('batchOdds.minimumNote', { label: minimumTier.label })}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {t('batchOdds.disclaimer')}
        </Typography>
      </CardContent>
    </Card>
  );
}
