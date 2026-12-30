'use client';

import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import type { UnifiedProgress as Progress } from '@/workers/unifiedResultQueue';
import { integer } from '../analise-avancada/format';

/**
 * Andamento único do backtest no programa do Windows. Sem região viva: o leitor
 * de tela não anuncia cada atualização.
 */
export default function UnifiedProgress({ progress, testing }: { progress: Progress | null; testing: boolean }) {
  const { t } = useTranslation();
  const counting = testing && progress !== null;
  const text = counting
    ? t('backtesting.unified.progress', {
        completed: integer.format(progress.completed),
        total: integer.format(progress.total),
      })
    : t(testing ? 'backtesting.unified.preparing' : 'backtesting.unified.finishing');

  return (
    <Stack spacing={1}>
      <LinearProgress
        variant={counting ? 'determinate' : 'indeterminate'}
        value={counting ? (100 * progress.completed) / progress.total : undefined}
        aria-label={t('backtesting.unified.progressLabel')}
        aria-valuetext={text}
      />
      <Typography variant="body2">{text}</Typography>
    </Stack>
  );
}
