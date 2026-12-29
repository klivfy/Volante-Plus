'use client';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import Container from '@mui/material/Container';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import AppToast from '@/components/tactile-ui/AppToast';
import MorphActionButton from '@/components/tactile-ui/MorphActionButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BatchOddsPanel from '@/components/BatchOddsPanel';
import GameCard from '@/components/GameCard';
import GameCountControl from '@/components/GameCountControl';
import HistoryStatus from '@/components/HistoryStatus';
import LotterySelector from '@/components/LotterySelector';
import NextDrawCard from '@/components/NextDrawCard';
import NumberPicker from '@/components/NumberPicker';
import SegmentedControl from '@/components/SegmentedControl';
import NotificationOptIn from '@/components/NotificationOptIn';
import { trackGameGeneration, trackLotterySelection, trackBacktestDataUsage } from '@/services/analytics';
import { reportUserError, addBreadcrumb } from '@/services/errorReporter';
import { closureCost, generateClosure, offeredGuarantees } from '@/engine/closureDesigner';
import { maxDistinctGames } from '@/engine/gameGenerator';
import { BatchOdds, concreteBatchOdds, disjointBatchOdds } from '@/engine/batchOdds';
import { bayesEvidenceFromPerformances } from '@/engine/bayesEvidence';
import { guaranteeProbability } from '@/engine/betPlanning';
import { numberEvidence } from '@/engine/numberEvidence';
import { estimateTickets, isMegaDaVirada } from '@/engine/contestEconomics';
import { evaluatePayoutBatch } from '@/engine/payoutShare';
import { hasTrevos, lotteryRules } from '@/engine/prizeRules';
import { corroborateExportedBatch } from '@/engine/exportCorroboration';
import { suggestCoveredBatch } from '@/engine/suggestionModel';
import {
  ExportFraming,
  formatGameExport,
} from '@/engine/exportFraming';
import { getDraws } from '@/services/db';
import { useNextDraw } from '@/hooks/useNextDraw';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { usePerformanceCache } from '@/hooks/usePerformanceCache';
import { pageLottery, useLotteryTheme } from '@/context/LotteryThemeContext';
import { GameBatch, GameMode, GeneratedGame, Lottery, MAX_GAMES, MIN_GAMES } from '@/types/domain';

// PERF (docs/PROPOSTAS-PERF-A11Y.md, P2): os dois painéis pesam na carga
// inicial e ficam abaixo da dobra — o PayoutSharePanel só existe após gerar
// um lote e informar apostas, e o EvidencePanel fica depois da grade de
// jogos. `ssr: false` não muda o HTML (os dados só existem no cliente — o
// SSR destes painéis já renderizava vazio), só adia o JS deles.
const EvidencePanel = dynamic(() => import('@/components/EvidencePanel'), { ssr: false });
const MegaViradaPanel = dynamic(() => import('@/components/MegaViradaPanel'), { ssr: false });
const PayoutSharePanel = dynamic(() => import('@/components/PayoutSharePanel'), { ssr: false });
const coveragePercent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 5,
  maximumFractionDigits: 5,
});
const coverageCount = new Intl.NumberFormat('pt-BR');

/**
 * `idle`: performances prontas, nenhum lote gerado ainda.
 * `analyzing`: aguardando o cache/worker de performances (`usePerformanceCache`).
 * `ready`: último lote gerado está em tela.
 * `generating`: `generateGames` rodando (envolvido num tick assíncrono só para o spinner aparecer).
 * `error`: falha ao carregar performances ou ao gerar jogos.
 */
type PageStatus = 'idle' | 'analyzing' | 'ready' | 'generating' | 'error';

/** Cede um tick ao event loop antes de um cálculo síncrono, para a UI pintar o estado "Gerando" primeiro. */
function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export default function VolantePage() {
  const { t } = useTranslation();
  const { lottery: themeLottery, setLottery: setThemeLottery } = useLotteryTheme();
  // Abre na modalidade do tema global: chegar do backtesting de outra
  // modalidade ("Usar estes dados") não pode aterrissar aqui preso na
  // Mega-Sena — senão os pesos salvos daquela modalidade parecem ignorados.
  const [lottery, setLottery] = useState<Lottery>(pageLottery(themeLottery));
  const [generating, setGenerating] = useState(false);
  const [batchCount, setBatchCount] = useState<number>(MIN_GAMES);
  const [generated, setGenerated] = useState<{
    batch: GameBatch;
    coverage?: ReturnType<typeof suggestCoveredBatch>['coverage'];
  } | null>(null);
  const generatedBatch = generated?.batch ?? null;
  const [toast, setToast] = useState<string | null>(null);
  // Apostas no concurso digitadas pela pessoa. Vazio, vale a estimativa de
  // `estimateTickets`, tirada da arrecadação que a API informa. Sem nenhuma das
  // duas o rateio não é calculável e o painel não aparece.
  const [ticketsInput, setTicketsInput] = useState('');
  const [mode, setMode] = useState<GameMode>(GameMode.JOGOS_AVULSOS);
  const [pool, setPool] = useState<number[]>([]);
  const [guarantee, setGuarantee] = useState<number>(4);
  const [limitClosure, setLimitClosure] = useState(false);

  const nextDraw = useNextDraw(lottery);
  const {
    performances,
    trevoPerformances,
    source,
    cacheLastContest,
    cacheExpiresAt,
    clearManual,
    loading,
    error,
  } = usePerformanceCache(lottery);
  const evidence = useMemo(
    () => (performances.length > 0 ? numberEvidence(lottery, performances) : null),
    [lottery, performances],
  );
  const bayes = useMemo(
    () => (performances.length > 0 ? bayesEvidenceFromPerformances(lottery, performances) : null),
    [lottery, performances],
  );
  // Na +Milionária os trevos recebem exatamente o mesmo tratamento das dezenas.
  const trevoEvidence = useMemo(
    () =>
      hasTrevos(lottery) && trevoPerformances.length > 0
        ? numberEvidence(lottery, trevoPerformances, 'trevos')
        : null,
    [lottery, trevoPerformances],
  );
  const trevoBayes = useMemo(
    () =>
      hasTrevos(lottery) && trevoPerformances.length > 0
        ? bayesEvidenceFromPerformances(lottery, trevoPerformances, 'trevos')
        : null,
    [lottery, trevoPerformances],
  );
  const rules = lotteryRules(lottery);
  const guarantees = offeredGuarantees(lottery);
  const closureMode = mode === GameMode.FECHAMENTO;
  const minPool = rules.numbersPerBet + 1;

  // Sincroniza a modalidade com o tema global
  const handleLotteryChange = (newLottery: Lottery) => {
    setLottery(newLottery);
    setThemeLottery(newLottery);
    trackLotterySelection(newLottery);
  };

  // Loteria trocada: o lote gerado era para a análise anterior, não faz
  // sentido continuar em tela. Ajuste durante a renderização (não em efeito)
  // para refletir isso no mesmo commit, como em `useNextDraw`.
  const [trackedLottery, setTrackedLottery] = useState(lottery);
  if (lottery !== trackedLottery) {
    setTrackedLottery(lottery);
    setGenerated(null);
    setPool([]);
    setGuarantee(offeredGuarantees(lottery)[offeredGuarantees(lottery).length - 1] ?? 4);
  }

  const status: PageStatus = error
    ? 'error'
    : generating
      ? 'generating'
      : loading
        ? 'analyzing'
        : generatedBatch
          ? 'ready'
          : 'idle';

  const isBusy = status === 'analyzing' || status === 'generating';

  const eligibleCount = new Set(performances.flatMap(({ number }) =>
    Number.isInteger(number) && number >= 1 && number <= rules.numberUniverse ? [number] : [],
  )).size;
  const gamesAvailable = performances.length === 0
    ? batchCount
    : maxDistinctGames(lottery, eligibleCount);
  const batchLimited = !loading && performances.length > 0 && batchCount > gamesAvailable;
  const canGenerate = (status === 'idle' || status === 'ready') &&
    (closureMode ? pool.length >= minPool : gamesAvailable > 0);

  function changeBatchCount(count: number) {
    setBatchCount(count);
    setGenerated(null);
  }

  const contest = nextDraw.data?.lottery === lottery ? nextDraw.data : null;
  const ticketEstimate = contest && estimateTickets(contest);
  const tickets = Number(ticketsInput) >= 1 ? Number(ticketsInput) : ticketEstimate?.tickets;
  // Memoizado: sem isso, `evaluatePayoutBatch` recria o objeto a cada render
  // e quebraria o React.memo de <GameCard>/<PayoutSharePanel> a cada tecla
  // digitada no campo de apostas.
  const payoutAssessment = useMemo(
    () =>
      generatedBatch && tickets !== undefined
        ? evaluatePayoutBatch(generatedBatch, tickets)
        : null,
    [generatedBatch, tickets],
  );

  // A prévia mede o arranjo do gerador. Após a geração, o painel mede
  // os jogos em tela, inclusive as sobreposições de um fechamento.
  const batchOddsView = useMemo<{ odds: BatchOdds; scope: 'model' | 'batch' } | null>(() => {
    if (generatedBatch) {
      try {
        return {
          odds: concreteBatchOdds(
            generatedBatch.lottery,
            generatedBatch.games.map((game) => game.numbers),
            hasTrevos(generatedBatch.lottery)
              ? generatedBatch.games.map((game) => game.trevoDuplas ?? [])
              : undefined,
          ),
          scope: 'batch',
        };
      } catch {
        // Lote incompatível com o cálculo — omite o painel em vez de derrubar a tela.
        return null;
      }
    }
    // Fechamento antes de gerar: a chance depende do pool marcado, não há prévia.
    const previewCount = Math.min(batchCount, gamesAvailable);
    return closureMode || previewCount === 0
      ? null
      : { odds: disjointBatchOdds(lottery, previewCount), scope: 'model' };
  }, [generatedBatch, closureMode, lottery, batchCount, gamesAvailable]);

  // Lote novo: a tela e o foco vão até os jogos, que ficam abaixo da dobra.
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);
  useEffect(() => {
    const heading = resultsRef.current;
    if (!generated || !heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ behavior: reducedMotionRef.current ? 'auto' : 'smooth', block: 'start' });
  }, [generated]);

  async function handleGenerate(): Promise<void> {
    setGenerating(true);
    await yieldToUi();
    try {
      addBreadcrumb('Starting game generation', {
        lottery: lottery.toString(),
        batchCount,
      });

      trackBacktestDataUsage({
        lottery: lottery.toString(),
        dataSource: source === 'manual' ? 'manual' : source === 'auto' ? 'auto' : 'worker-computed',
      });
      const result = closureMode
        ? { batch: generateClosure(lottery, pool, guarantee, { maxGames: limitClosure ? MAX_GAMES : undefined }) }
        : suggestCoveredBatch(lottery, batchCount, await getDraws(lottery), {
          manual: source === 'manual' ? { numbers: performances, trevos: trevoPerformances } : undefined,
        });
      trackGameGeneration({
        lottery: lottery.toString(),
        batchSize: result.batch.games.length,
      });
      setGenerated(result);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : t('volante.generateError');
      reportUserError(err instanceof Error ? err : new Error(errorMsg), {
        tags: {
          feature: 'game-generation',
          lottery: lottery.toString(),
        },
      });
      setToast(errorMsg);
    } finally {
      setGenerating(false);
    }
  }

  async function handleClearManual(): Promise<void> {
    try {
      await clearManual();
      // Jogos feitos com os dados descartados saem da tela; um fechamento fica.
      setGenerated((current) => (current?.coverage?.manualPreference ? null : current));
      setToast(t('history.manualCleared'));
    } catch {
      setToast(t('history.manualClearError'));
    }
  }

  const exportFraming = useMemo((): ExportFraming | undefined => {
    if (!generatedBatch) return undefined;
    if (generatedBatch.closure) {
      return {
        mode: 'fechamento',
        guarantee: generatedBatch.closure.guarantee,
        poolSize: generatedBatch.closure.poolSize,
        gamesCount: generatedBatch.games.length,
      };
    }
    const history = generated?.coverage?.manualPreference
      ? 'manual'
      : generated?.coverage?.historyEnabled
        ? 'enabled'
        : 'disabled';
    const corroboration = corroborateExportedBatch(lottery, generatedBatch.games);
    const confirmed = corroboration.corroborated;
    return {
      mode: 'avulsos',
      anyPrizeProbability: confirmed && batchOddsView?.scope === 'batch'
        ? batchOddsView.odds.anyPrizeProbability
        : undefined,
      favorableResults: confirmed ? generated?.coverage?.favorableResults : undefined,
      totalResults: confirmed ? generated?.coverage?.totalResults : undefined,
      history,
      requestedGames: batchCount,
      deliveredGames: generatedBatch.games.length,
      corroboration: confirmed ? 'confirmed' : 'failed',
    };
  }, [generatedBatch, generated?.coverage, batchOddsView, batchCount, lottery]);

  // useCallback: handlers estáveis são a condição para o React.memo de
  // <GameCard> funcionar — sem eles, cada tecla no campo de apostas
  // re-renderizaria a grade inteira de jogos gerados.
  const handleCopy = useCallback(
    async (game: GeneratedGame): Promise<void> => {
      try {
        await navigator.clipboard.writeText(formatGameExport(lottery, game, exportFraming));
        setToast(t('volante.copiedToClipboard'));
      } catch {
        setToast(t('volante.copyError'));
      }
    },
    [exportFraming, lottery, t],
  );

  const handleShare = useCallback(
    async (game: GeneratedGame): Promise<void> => {
      const text = formatGameExport(lottery, game, exportFraming);
      if (!navigator.share) {
        await handleCopy(game);
        return;
      }
      try {
        await navigator.share({ title: t('volante.shareTitle'), text });
      } catch {
        // Usuário cancelou o compartilhamento — não é um erro a relatar.
      }
    },
    [exportFraming, handleCopy, lottery, t],
  );

  return (
    <Container component="main" maxWidth="lg" sx={{ py: 3 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
          <Box>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
              {t('volante.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('volante.subtitle')}
            </Typography>
          </Box>
          <NotificationOptIn />
        </Box>

        <LotterySelector value={lottery} onChange={handleLotteryChange} disabled={isBusy} />

        <HistoryStatus
          lottery={lottery}
          manualCache={source === 'manual'}
          manualLastContest={cacheLastContest}
          manualExpiresAt={cacheExpiresAt}
          onClearManual={handleClearManual}
        />

        <NextDrawCard nextDraw={nextDraw.data} loading={nextDraw.loading} />

        {status === 'error' && <Alert severity="error">{t('volante.performanceError')}</Alert>}

        <Card variant="outlined">
          <CardContent>
            <SegmentedControl
              value={mode}
              onChange={(next: GameMode) => {
                setMode(next);
                setGenerated(null);
              }}
              disabled={isBusy}
              ariaLabel={t('volante.modeLabel')}
              options={[
                { value: GameMode.JOGOS_AVULSOS, label: t('volante.modeAvulsos') },
                { value: GameMode.FECHAMENTO, label: t('volante.modeFechamento') },
              ]}
            />
            <Box sx={{ mb: 2 }} />
            {closureMode ? (
              <>
                <NumberPicker
                  universe={rules.numberUniverse}
                  selected={pool}
                  max={rules.maxSelection}
                  onChange={setPool}
                  disabled={isBusy}
                />
                {guarantees.length > 1 && (
                  <Box sx={{ mt: 2 }}>
                    <SegmentedControl
                      value={guarantee}
                      onChange={setGuarantee}
                      disabled={isBusy}
                      ariaLabel={t('fechamento.guaranteeLabel')}
                      options={guarantees.map((g) => ({
                        value: g,
                        label: t('fechamento.guaranteeOption', { t: g }),
                      }))}
                    />
                  </Box>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
                  {pool.length < minPool
                    ? t('fechamento.needMore', { min: minPool })
                    : t('fechamento.costNote', { price: rules.betPriceBrl })}
                </Typography>
                <FormControlLabel
                  control={<Checkbox checked={limitClosure} disabled={isBusy} onChange={(_, checked) => {
                    setLimitClosure(checked);
                    setGenerated(null);
                  }} />}
                  label={t('fechamento.limitGames', { max: MAX_GAMES })}
                />
              </>
            ) : (
              <>
                <GameCountControl value={batchCount} onChange={changeBatchCount} disabled={isBusy} />
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                  {t('volante.strategyNote')}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ display: 'block', mt: 0.5 }}
                  data-testid="data-source-indicator"
                >
                  {source === 'manual'
                    ? t('volante.dataSourceManual')
                    : t('volante.dataSourceAuto')}
                </Typography>
              </>
            )}
            {!closureMode && batchLimited && (
              <Alert severity="info" sx={{ mt: 2 }} data-testid="batch-limited">
                {t('volante.batchLimited', {
                  available: eligibleCount,
                  count: gamesAvailable,
                })}
              </Alert>
            )}
            <TextField
              label={t('payoutShare.ticketsInput')}
              helperText={ticketEstimate
                ? t(ticketEstimate.basis === 'virada'
                  ? 'payoutShare.ticketsVirada'
                  : 'payoutShare.ticketsLastContest', { tickets: coverageCount.format(ticketEstimate.tickets) })
                : t('payoutShare.ticketsInputHelp')}
              type="number"
              size="small"
              fullWidth
              value={ticketsInput}
              onChange={(event) => setTicketsInput(event.target.value)}
              disabled={isBusy}
              sx={{ mt: 2 }}
            />
            <MorphActionButton
              fullWidth
              variant="contained"
              size="large"
              onClick={handleGenerate}
              disabled={!canGenerate}
              busy={isBusy}
              idleLabel={closureMode ? t('fechamento.generate') : t('volante.generate')}
              busyLabel={status === 'analyzing' ? t('volante.analyzing') : t('volante.generating')}
              sx={{ mt: 2 }}
            />
          </CardContent>
        </Card>

        {generatedBatch && (
          <Stack component="section" spacing={2} aria-labelledby="jogos-gerados">
            <Typography
              ref={resultsRef}
              id="jogos-gerados"
              tabIndex={-1}
              variant="h6"
              component="h2"
              sx={{ fontWeight: 700, scrollMarginTop: 16, outline: 'none' }}
            >
              {t('volante.generatedGamesList')}
            </Typography>

            {generatedBatch?.closure && (
              <Alert severity="success">
                <strong>{t('fechamento.closureResult', { t: generatedBatch.closure.guarantee })}</strong>
                <br />
                {t('fechamento.contract', {
                  games: generatedBatch.games.length,
                  cost: closureCost(generatedBatch.games.length, generatedBatch.lottery).toFixed(2).replace('.', ','),
                  t: generatedBatch.closure.guarantee,
                  pool: generatedBatch.closure.poolSize,
                })}
                <br />
                {(() => {
                  const p = guaranteeProbability(
                    lottery,
                    generatedBatch.closure.poolSize,
                    generatedBatch.closure.guarantee,
                  );
                  return t('fechamento.odds', {
                    percent: (p * 100).toFixed(2).replace('.', ','),
                    oneIn: Math.round(1 / p).toLocaleString('pt-BR'),
                    t: generatedBatch.closure.guarantee,
                    pool: generatedBatch.closure.poolSize,
                  });
                })()}
                <Typography variant="body2" sx={{ mt: 1 }} data-testid="closure-no-claim">
                  {t('coverage.noClaim')}
                </Typography>
              </Alert>
            )}

            {generatedBatch && !generatedBatch.closure && generatedBatch.games.length < batchCount && (
              <Alert severity="info" data-testid="batch-truncated">
                {t('volante.batchTruncated', {
                  delivered: generatedBatch.games.length,
                  requested: batchCount,
                })}
              </Alert>
            )}

            <Grid container spacing={2} role="list" aria-label={t('volante.generatedGamesList')}>
              {generatedBatch.games.map((game, index) => (
                <Grid key={index} role="listitem" size={{ xs: 12, sm: 6, md: 4 }}>
                  <GameCard
                    lottery={lottery}
                    game={game}
                    index={index + 1}
                    onCopy={handleCopy}
                    onShare={handleShare}
                    payout={payoutAssessment?.games[index]}
                  />
                </Grid>
              ))}
            </Grid>
          </Stack>
        )}

        {contest && tickets !== undefined && isMegaDaVirada(contest) && (
          <MegaViradaPanel
            estimatedPrize={contest.estimatedPrize}
            tickets={tickets}
            batch={generatedBatch}
          />
        )}

        {payoutAssessment && <PayoutSharePanel assessment={payoutAssessment} />}

        {batchOddsView && (
          <BatchOddsPanel
            lottery={lottery}
            odds={batchOddsView.odds}
            scope={batchOddsView.scope}
            nextDraw={contest && !isMegaDaVirada(contest) ? contest : null}
            tickets={tickets}
          />
        )}

        {generated?.coverage && (
          <Alert severity="info" icon={false}>
            <Stack spacing={0.5}>
              <Typography variant="subtitle2" component="h2">{t('coverage.title')}</Typography>
              <Typography variant="body2">
                {t('coverage.count', {
                  covered: coverageCount.format(generated.coverage.favorableResults),
                  total: coverageCount.format(generated.coverage.totalResults),
                })}
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }} data-testid="coverage-no-claim">
                {t('coverage.noClaim')}
              </Typography>
            </Stack>
            <Accordion
              disableGutters
              elevation={0}
              square
              slotProps={{ heading: { component: 'h3' } }}
              sx={{ mt: 1, bgcolor: 'transparent', color: 'inherit', '&::before': { display: 'none' } }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('coverage.details')}</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 0, pt: 0 }}>
                <Stack spacing={0.5}>
                  <Typography variant="body2">
                    {t('coverage.range', {
                      minimum: coveragePercent.format(generated.coverage.minimum),
                      maximum: coveragePercent.format(generated.coverage.maximum),
                    })}
                  </Typography>
                  <Typography variant="body2">
                    {t('coverage.historyScenarios', {
                      mild: coveragePercent.format(generated.coverage.mildHistoryProbability),
                      full: coveragePercent.format(generated.coverage.fullHistoryProbability),
                    })}
                  </Typography>
                  <Typography variant="body2">
                    {t(generated.coverage.manualPreference ? 'coverage.historyManual' :
                      generated.coverage.historyEnabled ? 'coverage.historyEnabled' : 'coverage.historyDisabled')}
                  </Typography>
                </Stack>
              </AccordionDetails>
            </Accordion>
          </Alert>
        )}

        {evidence && (
          <EvidencePanel
            lottery={lottery}
            summary={evidence}
            bayes={bayes}
            expectedShare={rules.numbersDrawn / rules.numberUniverse}
          />
        )}

        {trevoEvidence && (
          <EvidencePanel
            lottery={lottery}
            summary={trevoEvidence}
            bayes={trevoBayes}
            expectedShare={rules.trevosDrawn / rules.trevoUniverse}
            space="trevos"
          />
        )}
      </Stack>

      <AppToast message={toast} onClose={() => setToast(null)} />
    </Container>
  );
}
