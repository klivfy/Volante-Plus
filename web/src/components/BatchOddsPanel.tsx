'use client';

import CalculateIcon from '@mui/icons-material/Calculate';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { BatchOdds } from '../engine/batchOdds';
import { calculateEV } from '../engine/expectedValue';
import { lotteryRules } from '../engine/prizeRules';
import { formatBrl } from '../lib/formatMoney';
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

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * O que a pessoa precisa antes de gerar: a chance de ao menos um prêmio e o
 * custo, com a ressalva ao lado. O resto da conta fica em `BatchOddsDetails`.
 * A chance vem de batchOdds.ts, que considera as sobreposições entre jogos e
 * as duplas de trevo.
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
              os valores abaixo são texto, não título (heading-order). */}
          <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
            {t('batchOdds.title')}
          </Typography>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {scope === 'model'
            ? t('batchOdds.scopeModel', { count: odds.gamesCount })
            : t('batchOdds.scopeBatch', { count: odds.gamesCount })}
        </Typography>

        <Box aria-live="polite" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 4, rowGap: 1.5, mt: 1.5 }}>
          <Box sx={{ flex: '1 1 14rem' }}>
            <Typography variant="h4" component="p" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} color="primary.main">
              {percent.format(odds.anyPrizeProbability)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('batchOdds.anyPrizeLabel')}, {t('batchOdds.oneIn', { oneIn })}
            </Typography>
          </Box>
          <Box sx={{ flex: '1 1 9rem' }}>
            <Typography variant="h4" component="p" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {formatBrl(cost)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('batchOdds.costRow', { count: odds.betsCount })}
            </Typography>
          </Box>
        </Box>

        {contest && topPrizeReturn !== null && (
          <Typography variant="body2" sx={{ mt: 1.5 }} data-testid="contest-return">
            {t('batchOdds.returnValue', {
              contest: contest.contestNumber,
              value: formatBrl(topPrizeReturn),
              cost: formatBrl(cost),
            })}{' '}
            {t('batchOdds.returnShort')}
          </Typography>
        )}

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
          {t('batchOdds.noClaim')}
        </Typography>
      </CardContent>
    </Card>
  );
}
