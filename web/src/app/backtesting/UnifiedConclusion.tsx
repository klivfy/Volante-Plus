'use client';

import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { UNIFIED_RESULT_PROTOCOL } from '@/engine/unifiedResult';
import type { UnifiedOutcome } from '@/workers/unifiedResultQueue';
import { integer, percent } from '../analise-avancada/format';
import { fourPlaces } from './numbers';

/**
 * Conclusão única, no topo do resultado. É um diagnóstico: nenhuma leitura usa
 * cor de sucesso nem sugere vantagem.
 */
export default function UnifiedConclusion({ outcome }: { outcome: UnifiedOutcome }) {
  const { t } = useTranslation();

  return (
    <Card variant="outlined" role="status" data-testid="unified-conclusion">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
            {t('backtesting.unified.conclusionTitle')}
          </Typography>
          {outcome.ok ? (
            <>
              <Typography variant="body1" sx={{ fontWeight: 600 }}>
                {t(`backtesting.unified.reading.${outcome.result.reading}`)}
              </Typography>
              <Typography variant="body1">
                {t('backtesting.unified.value', { value: fourPlaces.format(outcome.result.unified) })}
              </Typography>
              <Typography variant="body2">
                {t('backtesting.unified.meaning', { share: percent.format(outcome.result.unified) })}
              </Typography>
              {outcome.result.reading !== 'sem-sinal' && (
                <Typography variant="body2">
                  {t('backtesting.unified.direction', { value: fourPlaces.format(outcome.result.direction) })}
                </Typography>
              )}
              {outcome.result.shortWindow && (
                <Typography variant="body2">
                  {t('backtesting.unified.shortWindow', { reach: percent.format(outcome.result.reach) })}
                </Typography>
              )}
            </>
          ) : (
            <Typography variant="body1">
              {t(`backtesting.unified.refusal.${outcome.reason}`, {
                training: integer.format(outcome.training),
                validation: integer.format(outcome.validation),
                total: integer.format(outcome.training + outcome.validation),
                minTraining: UNIFIED_RESULT_PROTOCOL.minTraining,
                minValidation: UNIFIED_RESULT_PROTOCOL.minValidation,
              })}
            </Typography>
          )}
          <Typography variant="body2" color="text.secondary">
            {t('backtesting.unified.weights')} {t('backtesting.unified.manyDates')}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
