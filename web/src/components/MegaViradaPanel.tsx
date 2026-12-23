'use client';

import CelebrationIcon from '@mui/icons-material/Celebration';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { megaDaViradaOutlook, Range } from '../engine/contestEconomics';
import { GameBatch } from '../types/domain';

export interface MegaViradaPanelProps {
  estimatedPrize: number;
  tickets: number;
  batch: GameBatch | null;
}

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const integer = new Intl.NumberFormat('pt-BR');
const millions = (value: number): string => `R$ ${integer.format(Math.round(value / 1e6))} milhões`;

/**
 * O prêmio que sobra depois da divisão e a perda esperada ficam no mesmo painel:
 * um número sem o outro venderia a aposta.
 */
export default function MegaViradaPanel({ estimatedPrize, tickets, batch }: MegaViradaPanelProps) {
  const { t } = useTranslation();
  const outlook = megaDaViradaOutlook(estimatedPrize, tickets, batch?.games.map((game) => game.numbers));
  const { betPrice, averagePrize, averageReturn, prize, expectedReturn } = outlook;
  const text = (key: string, range: Range, format: (value: number) => string): string => {
    const low = format(range.low);
    const high = format(range.high);
    return low === high ? t(`virada.${key}Single`, { value: low }) : t(`virada.${key}`, { low, high });
  };
  const loss: Range = expectedReturn
    ? { low: betPrice - expectedReturn.high, high: betPrice - expectedReturn.low }
    : { low: betPrice - averageReturn, high: betPrice - averageReturn };

  return (
    <Card variant="outlined" data-testid="virada-panel">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CelebrationIcon fontSize="small" color="primary" />
          <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
            {t('virada.title')}
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('virada.rules')}
        </Typography>
        <Stack spacing={1} sx={{ mt: 1.5 }}>
          <Typography variant="body2">
            {t('virada.average', { value: millions(averagePrize) })}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: prize ? 600 : undefined }} data-testid="virada-prize">
            {prize ? text('games', prize, millions) : t('virada.generate')}
          </Typography>
          <Typography variant="body2" data-testid="virada-loss">
            {text('loss', loss, (value) => reais.format(value))}
          </Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
          {t('virada.note', { tickets: millions(tickets).replace('R$ ', '') })}
        </Typography>
      </CardContent>
    </Card>
  );
}
