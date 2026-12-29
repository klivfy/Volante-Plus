'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { closureCost } from '@/engine/closureDesigner';
import { ClosurePreview } from '@/hooks/useClosurePreview';
import { formatBrl } from '@/lib/formatMoney';
import { Lottery, MAX_GAMES } from '@/types/domain';

export interface ClosureSummaryProps {
  lottery: Lottery;
  preview: ClosurePreview;
  /** Dezenas que faltam para o mínimo; 0 quando já dá para montar. */
  missing: number;
  minPool: number;
  overLimit: boolean;
  betPrice: number;
}

/** Quantos jogos o fechamento terá e quanto custa, antes de gerar. */
export default function ClosureSummary({ lottery, preview, missing, minPool, overLimit, betPrice }: ClosureSummaryProps) {
  const { t } = useTranslation();
  return (
    // Altura reservada para o botão não pular a cada dezena marcada.
    <Box role="status" data-testid="closure-summary" sx={{ mt: 2, minHeight: 72 }}>
      {missing > 0 ? (
        <Typography variant="body2">
          {t('fechamento.needMore', { min: minPool })} {t('fechamento.missing', { count: missing })}
        </Typography>
      ) : preview.status === 'ready' ? (
        <>
          <Typography variant="h6" component="p" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {t('fechamento.preview', { count: preview.games, cost: formatBrl(closureCost(preview.games, lottery)) })}
          </Typography>
          <Typography variant="body2" color={overLimit ? 'error' : 'text.secondary'}>
            {overLimit
              ? t('fechamento.overLimit', { max: MAX_GAMES })
              : t('fechamento.costNote', { price: formatBrl(betPrice) })}
          </Typography>
        </>
      ) : (
        <Typography variant="body2">
          {t(preview.status === 'failed' ? 'fechamento.previewError' : 'fechamento.calculating')}
        </Typography>
      )}
    </Box>
  );
}
