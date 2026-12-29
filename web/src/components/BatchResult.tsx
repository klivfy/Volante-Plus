'use client';

import EmojiEventsIcon from '@mui/icons-material/EmojiEventsOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { BatchCheck } from '@/engine/batchCheck';
import { formatIsoDate } from '@/lib/formatDate';
import { Draw } from '@/types/domain';
import HitNumbers from './HitNumbers';

/** Resultado oficial do concurso do lote e o que os jogos acertaram. */
export default function BatchResult({ draw, check }: { draw: Draw; check: BatchCheck }) {
  const { t } = useTranslation();
  const sorted = [...draw.numbers].sort((a, b) => a - b);
  const trevos = [...(draw.trevos ?? [])].sort((a, b) => a - b);
  const prized = check.prizedBets > 0;
  return (
    <Box component="section" aria-label={t('check.title', { contest: draw.contestNumber })} data-testid="batch-result" sx={{ mt: 2 }}>
      <Typography variant="body2" color="text.secondary">
        {t('check.result', { contest: draw.contestNumber, date: formatIsoDate(draw.date) })}{' '}
        <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>
          <HitNumbers labels={sorted} hits={[]} />
        </Box>
        {trevos.length > 0 && ` · ${t('volante.trevosLabel', { numbers: trevos.join('-') })}`}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mt: 0.5 }}>
        {prized && <EmojiEventsIcon color="primary" sx={{ mt: 0.25 }} />}
        <Box>
          <Typography variant="subtitle1" component="p" sx={{ fontWeight: 700 }}>
            {prized
              ? check.tierCounts
                .map(({ tier, count }) => t('check.tier', { count, tier: tier.label }))
                .join('; ')
              : t('check.none', { hits: t('check.hits', { count: check.bestHits }) })}
          </Typography>
          {prized && <Typography variant="body2" color="text.secondary">{t('check.confirm')}</Typography>}
        </Box>
      </Box>
    </Box>
  );
}
