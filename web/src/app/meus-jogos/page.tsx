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
import SavedAlertsControl from '@/components/SavedAlertsControl';
import SavedBatchCard from '@/components/SavedBatchCard';
import SpendingSection from '@/components/SpendingSection';
import AppToast from '@/components/tactile-ui/AppToast';
import { I18N_PLATFORM } from '@/config/platform';
import { pageLottery, useLotteryTheme } from '@/context/LotteryThemeContext';
import { LOTTERY_LABEL_KEY } from '@/hooks/useBatchClipboard';
import { formatDateTime } from '@/lib/formatDate';
import { trackLotterySelection } from '@/services/analytics';
import type { RegisteredBet } from '@/engine/spending';
import {
  contestToCheck,
  countSavedBatches,
  deleteSavedBatch,
  getRegisteredBets,
  getResults,
  getSavedBatches,
  markResultsSeen,
  saveBatch,
  updateSavedBatch,
} from '@/services/batches';
import { BatchBet, getLastContest, StoredBatch } from '@/services/db';
import { reportDbError } from '@/services/errorReporter';
import { getSpendingLimit, setSpendingLimit } from '@/services/spendingLimit';
import { HISTORY_UPDATED_EVENT } from '@/services/syncService';
import { Draw, Lottery } from '@/types/domain';

interface Loaded {
  lottery: Lottery;
  batches: StoredBatch[];
  elsewhere: number;
  lastContest: number | null;
  /** Resultados já salvos dos concursos destes lotes. */
  results: ReadonlyMap<number, Draw>;
}

interface Spending {
  bets: RegisteredBet[];
  limit: number | null;
}

/** Resultados dos lotes. Quem abre a tela já os vê, então os avisos deles se encerram. */
async function loadResults(lottery: Lottery, batches: StoredBatch[]): Promise<Pick<Loaded, 'lastContest' | 'results'>> {
  const contests = batches.map(contestToCheck).filter((contest) => contest !== null);
  const results = await getResults(lottery, contests);
  const lastContest = await getLastContest(lottery);
  await markResultsSeen(batches.filter((stored) => results.has(contestToCheck(stored) ?? 0)));
  return { lastContest, results };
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
  const [spending, setSpending] = useState<Spending | null>(null);

  const loadSpending = useCallback(async () => {
    const [bets, limit] = await Promise.all([getRegisteredBets(), getSpendingLimit()]);
    setSpending({ bets, limit });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [batches, total] = await Promise.all([getSavedBatches(lottery), countSavedBatches(), loadSpending()]);
      return { lottery, batches, elsewhere: total - batches.length, ...(await loadResults(lottery, batches)) };
    })()
      .then((next) => {
        if (cancelled) return;
        setLoaded(next);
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
  }, [lottery, attempt, loadSpending]);

  // Concurso novo com a tela aberta: refaz só a conferência. Os lotes e o "Desfazer" ficam como estão.
  const shown = loaded?.batches;
  useEffect(() => {
    if (!shown) return;
    const refresh = (): void => {
      loadResults(lottery, shown)
        .then((next) => setLoaded((now) => (now?.batches === shown ? { ...now, ...next } : now)))
        .catch((error) => report(error, 'results', lottery));
    };
    window.addEventListener(HISTORY_UPDATED_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_UPDATED_EVENT, refresh);
  }, [lottery, shown]);

  const handleLotteryChange = (next: Lottery) => {
    setLottery(next);
    setThemeLottery(next);
    trackLotterySelection(next);
  };

  async function handleDelete(stored: StoredBatch): Promise<void> {
    try {
      await deleteSavedBatch(stored.id);
      setRemoved((now) => new Set(now).add(stored.id));
      if (stored.bet) await loadSpending();
    } catch (error) {
      report(error, 'delete', lottery);
      setToast(t('batch.deleteError'));
    }
  }

  async function handleRestore(stored: StoredBatch): Promise<void> {
    try {
      await saveBatch(stored);
      if (loaded?.results.has(contestToCheck(stored) ?? 0)) await markResultsSeen([stored]);
      setRemoved((now) => new Set([...now].filter((id) => id !== stored.id)));
      if (stored.bet) await loadSpending();
    } catch (error) {
      report(error, 'restore', lottery);
      setToast(t('batch.restoreError'));
    }
  }

  async function handleBetChange(stored: StoredBatch, bet: BatchBet | undefined): Promise<boolean> {
    try {
      await updateSavedBatch(stored.id, { bet });
      const batches = (loaded?.batches ?? []).map((each) => (each.id === stored.id ? { ...each, bet } : each));
      // O concurso apostado pode ser outro: a conferência acompanha.
      const results = await loadResults(lottery, batches);
      setLoaded((now) => (now?.lottery === lottery ? { ...now, batches, ...results } : now));
      await loadSpending();
      setToast(t(bet ? 'bet.saved' : 'bet.removed'));
      return true;
    } catch (error) {
      report(error, 'bet', lottery);
      setToast(t('bet.saveError'));
      return false;
    }
  }

  async function handleLimitChange(limit: number | null): Promise<boolean> {
    try {
      await setSpendingLimit(limit);
      setSpending((now) => now && { ...now, limit });
      setToast(t(limit === null ? 'spending.limitRemoved' : 'spending.limitSaved'));
      return true;
    } catch (error) {
      report(error, 'limit', lottery);
      setToast(t('bet.saveError'));
      return false;
    }
  }

  const view = loaded?.lottery === lottery ? loaded : null;

  return (
    <Container component="main" maxWidth="md" sx={{ py: 3 }}>
      <Stack spacing={3}>
        <Box className="no-print">
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            {t('batch.savedTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('batch.savedSubtitle')}
          </Typography>
        </Box>

        <Box className="no-print"><LotterySelector value={lottery} onChange={handleLotteryChange} /></Box>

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
            {view.batches.map((stored) => {
              const contest = contestToCheck(stored);
              const draw = contest === null ? null : view.results.get(contest) ?? null;
              return removed.has(stored.id) ? (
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
                  draw={draw}
                  resultMissing={!draw && contest !== null && view.lastContest !== null && contest <= view.lastContest}
                  onBetChange={(bet) => handleBetChange(stored, bet)}
                  onDelete={() => void handleDelete(stored)}
                  notify={notify}
                />
              );
            })}
            {spending && (view.batches.length > 0 || spending.bets.length > 0 || spending.limit !== null) && (
              <SpendingSection bets={spending.bets} limit={spending.limit} onLimitChange={handleLimitChange} />
            )}
            {view.batches.length > 0 && <SavedAlertsControl notify={notify} />}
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
