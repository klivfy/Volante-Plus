'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { useHistorySummary } from '@/hooks/useHistorySummary';
import { historyFreshnessNotices } from '@/engine/historyFreshness';
import { formatDateTime, formatIsoDate } from '@/lib/formatDate';
import { Lottery } from '@/types/domain';

export interface HistoryStatusProps {
  lottery: Lottery;
  manualCache?: boolean;
  manualLastContest?: number;
  /** Validade dos dados do backtesting (ISO). */
  manualExpiresAt?: string;
  /** Volta ao gerador padrão antes de a validade acabar. */
  onClearManual?: () => void;
}

/**
 * Mostra o que a análise está usando: de qual concurso a qual, até que data, e
 * se está completo e em dia. É o contrato de "histórico desde o 1º concurso e
 * sempre no último" tornado visível — e mostra quando NÃO está cumprindo
 * (lacunas, sem conseguir consultar a fonte).
 */
export default function HistoryStatus({
  lottery,
  manualCache = false,
  manualLastContest,
  manualExpiresAt,
  onClearManual,
}: HistoryStatusProps) {
  const { t } = useTranslation();
  const summary = useHistorySummary(lottery);
  // Reserva as duas linhas do texto enquanto o histórico é lido.
  if (!summary || summary.lastContest === null) return <Box sx={{ minHeight: 32 }} />;

  const today = new Date().toLocaleDateString('en-CA');
  const freshness = historyFreshnessNotices({
    lottery,
    lastContest: summary.lastContest,
    lastDate: summary.lastDate,
    confirmation: summary.confirmation,
    manualCache,
    today,
  });

  const range = {
    first: summary.firstContest,
    last: summary.lastContest,
    count: summary.count.toLocaleString('pt-BR'),
    date: summary.lastDate ? formatIsoDate(summary.lastDate) : '—',
  };

  const status =
    summary.missing.length > 0 ? (
      <Alert severity="warning">
        {t('history.gaps', { ...range, count: summary.missing.length })}
      </Alert>
    ) : summary.confirmation === 'offline' ? (
      <Typography variant="caption" color="text.secondary" component="p">
        {t('history.offline', range)}
      </Typography>
    ) : (
      <Typography variant="caption" color="text.secondary" component="p">
        {summary.confirmation === 'up-to-date' ? t('history.upToDate', range) : t('history.checking', range)}
      </Typography>
    );

  return (
    <>
      {status}
      {freshness.map((notice) => (
        <Alert
          key={notice.kind}
          severity={notice.kind === 'manual-cache' ? 'info' : 'warning'}
          data-testid={`history-${notice.kind}`}
        >
          {notice.kind === 'manual-cache' ? (
            <>
              {manualLastContest === undefined
                ? t('history.manualCacheUnknown')
                : t('history.manualCache', { contest: manualLastContest })}{' '}
              {manualExpiresAt && t('history.manualExpires', { date: formatDateTime(manualExpiresAt) })}
              {onClearManual && (
                <Box sx={{ mt: 1 }}>
                  <Button color="inherit" variant="outlined" onClick={onClearManual} sx={{ minHeight: 44 }}>
                    {t('history.manualClear')}
                  </Button>
                </Box>
              )}
            </>
          ) : (
            t(notice.messageKey, range)
          )}
        </Alert>
      ))}
    </>
  );
}
