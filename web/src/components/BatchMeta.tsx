'use client';

import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/formatDate';
import { StoredBatch } from '@/services/db';

/** De onde o lote veio: modo, momento da geração e concurso em aberto na ocasião. */
export default function BatchMeta({ stored, drawn }: { stored: StoredBatch; drawn: boolean }) {
  const { t } = useTranslation();
  return (
    <Typography variant="body2" color="text.secondary" data-testid="batch-meta">
      {t(stored.batch.closure ? 'batch.closureAt' : 'batch.gamesAt', { date: formatDateTime(stored.createdAt) })}
      {stored.contest !== null && ` ${t(drawn ? 'batch.contestDrawn' : 'batch.contestOpen', { contest: stored.contest })}`}
    </Typography>
  );
}
