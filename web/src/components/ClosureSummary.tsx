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
  /** Dezenas marcadas. */
  poolSize: number;
  preview: ClosurePreview;
  /** Dezenas que faltam para o mínimo; 0 quando já dá para montar. */
  missing: number;
  minPool: number;
  overLimit: boolean;
  betPrice: number;
}

/**
 * Quantas dezenas, quantos jogos e quanto custa, antes de gerar. Fica preso ao
 * pé da tela enquanto o volante rola; em janela muito baixa (ou com zoom) solta,
 * para não tomar o espaço das dezenas. O respiro do foco está em `globals.css`.
 */
export default function ClosureSummary({ lottery, poolSize, preview, missing, minPool, overLimit, betPrice }: ClosureSummaryProps) {
  const { t } = useTranslation();
  return (
    <>
      {/* Altura reservada para o botão não pular a cada dezena marcada. */}
      <Box
        role="status"
        data-testid="closure-summary"
        sx={{
          mt: 2,
          py: 1,
          minHeight: 72,
          '@media (min-height: 480px)': {
            position: 'sticky',
            bottom: 'var(--nav-bottom)',
            zIndex: 1,
            bgcolor: 'background.paper',
            borderTop: 1,
            borderColor: 'divider',
          },
        }}
      >
        <Typography variant="body2" color="text.secondary">
          {t('fechamento.poolCount', { count: poolSize })}
        </Typography>
        {missing > 0 ? (
          <Typography variant="body2">
            {t('fechamento.needMore', { min: minPool })} {t('fechamento.missing', { count: missing })}
          </Typography>
        ) : preview.status === 'ready' ? (
          <>
            <Typography variant="h6" component="p" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {t('fechamento.preview', { count: preview.games, cost: formatBrl(closureCost(preview.games, lottery)) })}
            </Typography>
            {overLimit && (
              <Typography variant="body2" color="error">
                {t('fechamento.overLimit', { max: MAX_GAMES })}
              </Typography>
            )}
          </>
        ) : (
          <Typography variant="body2">
            {t(preview.status === 'failed' ? 'fechamento.previewError' : 'fechamento.calculating')}
          </Typography>
        )}
      </Box>
      {/* Fora do resumo fixo, para ele ocupar pouco da tela. */}
      {missing === 0 && preview.status === 'ready' && !overLimit && (
        <Typography variant="body2" color="text.secondary">
          {t('fechamento.costNote', { price: formatBrl(betPrice) })}
        </Typography>
      )}
    </>
  );
}
