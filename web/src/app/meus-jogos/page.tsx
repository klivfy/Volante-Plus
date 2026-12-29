'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LotterySelector from '@/components/LotterySelector';
import SavedBatchCard from '@/components/SavedBatchCard';
import AppToast from '@/components/tactile-ui/AppToast';
import { I18N_PLATFORM } from '@/config/platform';
import { pageLottery, useLotteryTheme } from '@/context/LotteryThemeContext';
import { LOTTERY_LABEL_KEY } from '@/hooks/useBatchClipboard';
import { formatDateTime } from '@/lib/formatDate';
import { trackLotterySelection } from '@/services/analytics';
import { countSavedBatches, deleteSavedBatch, getSavedBatches, saveBatch } from '@/services/batches';
import { getLastContest, StoredBatch } from '@/services/db';
import { reportDbError } from '@/services/errorReporter';
import { Lottery } from '@/types/domain';

interface Loaded {
  lottery: Lottery;
  batches: StoredBatch[];
  elsewhere: number;
  lastContest: number | null;
}

function report(error: unknown, operation: string, lottery: Lottery): void {
  reportDbError(error instanceof Error ? error : new Error(String(error)), {
    table: 'savedBatches',
    operation,
    tags: { lottery: lottery.toString() },
  });
}

/** Lotes que a pessoa guardou, por modalidade. Tudo sai do banco do aparelho. */
export default function MeusJogosPage() {
  const { t } = useTranslation();
  const { lottery: themeLottery, setLottery: setThemeLottery } = useLotteryTheme();
  const [lottery, setLottery] = useState<Lottery>(pageLottery(themeLottery));
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Excluídos nesta visita: o lugar deles guarda o "Desfazer", sem prazo. */
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const notify = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getSavedBatches(lottery), countSavedBatches(), getLastContest(lottery)])
      .then(([batches, total, lastContest]) => {
        if (cancelled) return;
        setLoaded({ lottery, batches, elsewhere: total - batches.length, lastContest });
        setRemoved(new Set());
        setFailed(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setFailed(true);
        report(error, 'load', lottery);
      });
    return () => {
      cancelled = true;
    };
  }, [lottery, attempt]);

  const handleLotteryChange = (next: Lottery) => {
    setLottery(next);
    setThemeLottery(next);
    trackLotterySelection(next);
  };

  async function handleDelete(stored: StoredBatch): Promise<void> {
    try {
      await deleteSavedBatch(stored.id);
      setRemoved((now) => new Set(now).add(stored.id));
    } catch (error) {
      report(error, 'delete', lottery);
      setToast(t('batch.deleteError'));
    }
  }

  async function handleRestore(stored: StoredBatch): Promise<void> {
    try {
      await saveBatch(stored);
      setRemoved((now) => new Set([...now].filter((id) => id !== stored.id)));
    } catch (error) {
      report(error, 'restore', lottery);
      setToast(t('batch.restoreError'));
    }
  }

  const view = loaded?.lottery === lottery ? loaded : null;

  return (
    <Container component="main" maxWidth="md" sx={{ py: 3 }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            {t('batch.savedTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('batch.savedSubtitle')}
          </Typography>
        </Box>

        <LotterySelector value={lottery} onChange={handleLotteryChange} />

        {failed ? (
          <Alert
            severity="error"
            action={<Button color="inherit" onClick={() => setAttempt((n) => n + 1)}>{t('batch.retry')}</Button>}
          >
            {t('batch.loadError')}
          </Alert>
        ) : !view ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress aria-label={t('batch.savedTitle')} />
          </Box>
        ) : (
          <>
            {view.batches.length === 0 && (
              <Box>
                <Typography variant="body1">
                  {t('batch.empty', { lottery: t(LOTTERY_LABEL_KEY[lottery]) })}
                </Typography>
                <Typography variant="body2" color="text.secondary">{t('batch.emptyHelp')}</Typography>
                <Button component={NextLink} href="/" prefetch={false} variant="contained" sx={{ mt: 2 }}>
                  {t('batch.generate')}
                </Button>
              </Box>
            )}
            {view.batches.map((stored) =>
              removed.has(stored.id) ? (
                <Paper
                  key={stored.id}
                  variant="outlined"
                  role="status"
                  sx={{ p: 2, display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <Typography variant="body2">
                    {t('batch.deleted', { date: formatDateTime(stored.createdAt) })}
                  </Typography>
                  {/* Entra no lugar do botão de excluir, então recebe o foco dele. */}
                  <Button autoFocus onClick={() => void handleRestore(stored)}>{t('batch.restore')}</Button>
                </Paper>
              ) : (
                <SavedBatchCard
                  key={stored.id}
                  stored={stored}
                  drawn={stored.contest !== null && view.lastContest !== null && stored.contest <= view.lastContest}
                  onDelete={() => void handleDelete(stored)}
                  notify={notify}
                />
              ),
            )}
            {view.elsewhere > 0 && (
              <Typography variant="body2" color="text.secondary">
                {t('batch.elsewhere', { count: view.elsewhere })}
              </Typography>
            )}
            {view.batches.length > 0 && (
              <Typography variant="caption" color="text.secondary">{t('batch.priceNote')}</Typography>
            )}
            <Typography variant="caption" color="text.secondary">{t('batch.localOnly', I18N_PLATFORM)}</Typography>
          </>
        )}
      </Stack>
      <AppToast message={toast} onClose={() => setToast(null)} />
    </Container>
  );
}
