'use client';

import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { batchCost } from '@/engine/closureDesigner';
import { hasTrevos } from '@/engine/prizeRules';
import { useBatchClipboard } from '@/hooks/useBatchClipboard';
import { formatDateTime } from '@/lib/formatDate';
import { formatBrl } from '@/lib/formatMoney';
import { StoredBatch } from '@/services/db';
import BatchMeta from './BatchMeta';

const COLLAPSED_GAMES = 10;
const pad = (value: number): string => String(value).padStart(2, '0');

export interface SavedBatchCardProps {
  stored: StoredBatch;
  drawn: boolean;
  onDelete: () => void;
  notify: (message: string) => void;
}

/** Lote guardado: jogos em linhas compactas, para conferir ou passar para o volante. */
export default function SavedBatchCard({ stored, drawn, onDelete, notify }: SavedBatchCardProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const { copyBatch } = useBatchClipboard(stored, notify);
  const { batch } = stored;
  const collapsible = batch.games.length > COLLAPSED_GAMES;
  const games = collapsible && !expanded ? batch.games.slice(0, COLLAPSED_GAMES) : batch.games;
  const date = formatDateTime(stored.createdAt);

  return (
    <Card variant="outlined" component="article" aria-labelledby={`lote-${stored.id}`}>
      <CardContent>
        <Typography id={`lote-${stored.id}`} variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          {t('batch.lotTitle', { count: batch.games.length, cost: formatBrl(batchCost(batch)) })}
        </Typography>
        <BatchMeta stored={stored} drawn={drawn} />
        {batch.closure && (
          <Typography variant="body2" color="text.secondary">
            {t('fechamento.closureResult', { t: batch.closure.guarantee })}.{' '}
            {batch.sourcePool && t('batch.pool', { numbers: batch.sourcePool.map(pad).join(' ') })}
          </Typography>
        )}
        <Box component="ol" sx={{ listStyle: 'none', m: 0, mt: 2, p: 0, display: 'grid', gap: 1 }}>
          {games.map((game, index) => (
            <Box component="li" key={index} sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, alignItems: 'baseline' }}>
              <Typography component="span" variant="body2" color="text.secondary" sx={{ minWidth: '4em' }}>
                {t('volante.gameLabel', { number: pad(index + 1) })}
              </Typography>
              <Typography
                component="span"
                sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', wordSpacing: '0.35em' }}
              >
                {game.numbers.map(pad).join(' ')}
              </Typography>
              {hasTrevos(batch.lottery) && game.trevoDuplas && game.trevoDuplas.length > 0 && (
                <Typography component="span" variant="body2">
                  {t('volante.trevosLabel', { numbers: game.trevoDuplas.map((pair) => pair.join('-')).join(', ') })}
                </Typography>
              )}
            </Box>
          ))}
        </Box>
        {collapsible && (
          <Button aria-expanded={expanded} onClick={() => setExpanded((open) => !open)} sx={{ mt: 1, px: 1, ml: -1 }}>
            {expanded
              ? t('batch.showLess', { count: COLLAPSED_GAMES })
              : t('batch.showAll', { count: batch.games.length })}
          </Button>
        )}
      </CardContent>
      <CardActions sx={{ px: 1, pb: 1, flexWrap: 'wrap', '& .MuiButton-root': { px: 1, whiteSpace: 'nowrap' } }}>
        <Button startIcon={<ContentCopyIcon />} aria-label={t('batch.copyLabel', { date })} onClick={() => void copyBatch()}>
          {t('batch.copy')}
        </Button>
        <Button color="error" startIcon={<DeleteOutlineIcon />} aria-label={t('batch.deleteLabel', { date })} onClick={onDelete}>
          {t('batch.delete')}
        </Button>
      </CardActions>
    </Card>
  );
}
