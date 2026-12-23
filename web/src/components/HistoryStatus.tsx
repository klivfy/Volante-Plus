'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { useHistorySummary } from '@/hooks/useHistorySummary';
import { historyFreshnessNotices } from '@/engine/historyFreshness';
import { Lottery } from '@/types/domain';

export interface HistoryStatusProps {
  lottery: Lottery;
  manualCache?: boolean;
  manualLastContest?: number;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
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
    reachable: summary.reachable,
    manualCache,
    manualLastContest,
    today,
  });

  const range = {
    first: summary.firstContest,
    last: summary.lastContest,
    count: summary.count.toLocaleString('pt-BR'),
    date: formatDate(summary.lastDate),
  };

  const status =
    summary.missing.length > 0 ? (
      <Alert severity="warning">
        {t('history.gaps', { ...range, missing: summary.missing.length })}
      </Alert>
    ) : summary.reachable === false ? (
      <Typography variant="caption" color="text.secondary" component="p">
        {t('history.offline', range)}
      </Typography>
    ) : (
      <Typography variant="caption" color="text.secondary" component="p">
        {summary.upToDate ? t('history.upToDate', range) : t('history.checking', range)}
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
          {t(notice.messageKey, {
            ...range,
            cacheContest: manualLastContest ?? '—',
          })}
        </Alert>
      ))}
    </>
  );
}
