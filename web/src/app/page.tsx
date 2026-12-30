'use client';

import BookmarksIcon from '@mui/icons-material/Bookmarks';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import Container from '@mui/material/Container';
import FormControlLabel from '@mui/material/FormControlLabel';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import NextLink from 'next/link';
import AppToast from '@/components/tactile-ui/AppToast';
import MorphActionButton from '@/components/tactile-ui/MorphActionButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BatchOddsDetails from '@/components/BatchOddsDetails';
import BatchOddsPanel from '@/components/BatchOddsPanel';
import BatchGames from '@/components/BatchGames';
import BatchMeta from '@/components/BatchMeta';
import BatchToolbar from '@/components/BatchToolbar';
import ClosureSimulator from '@/components/ClosureSimulator';
import ClosureSummary from '@/components/ClosureSummary';
import GameCountControl from '@/components/GameCountControl';
import HistoryStatus from '@/components/HistoryStatus';
import LotterySelector from '@/components/LotterySelector';
import NextDrawCard from '@/components/NextDrawCard';
import NumberPicker from '@/components/NumberPicker';
import SectionAccordion from '@/components/SectionAccordion';
import SegmentedControl from '@/components/SegmentedControl';
import NotificationOptIn from '@/components/NotificationOptIn';
import SavedNoticesBanner from '@/components/SavedNoticesBanner';
import { trackGameGeneration, trackLotterySelection, trackBacktestDataUsage } from '@/services/analytics';
import { reportUserError, addBreadcrumb } from '@/services/errorReporter';
import { generateClosure, offeredGuarantees } from '@/engine/closureDesigner';
import { maxDistinctGames } from '@/engine/gameGenerator';
import { BatchOdds, concreteBatchOdds } from '@/engine/batchOdds';
import { bayesEvidenceFromPerformances } from '@/engine/bayesEvidence';
import { guaranteeProbability } from '@/engine/betPlanning';
import { numberEvidence } from '@/engine/numberEvidence';
import { estimateTickets, isMegaDaVirada } from '@/engine/contestEconomics';
import { evaluatePayoutBatch } from '@/engine/payoutShare';
import { hasTrevos, lotteryRules } from '@/engine/prizeRules';
import NumberOrigins from '@/components/NumberOrigins';
import { BATCH_POPULARITY, GENERATION_POPULARITY, MEASURED_ONLY, measuredCandidates } from '@/config/generation';
import { POPULARITY_MODELS } from '@/engine/measuredPopularity';
import { BatchCoverage, suggestCoveredBatch } from '@/engine/suggestionModel';
import { createStoredBatch } from '@/services/batches';
import { getDraws } from '@/services/db';
import { formatBrl } from '@/lib/formatMoney';
import { useBatchClipboard } from '@/hooks/useBatchClipboard';
import { useClosurePreview } from '@/hooks/useClosurePreview';
import { useCurrentBatch } from '@/hooks/useCurrentBatch';
import { useNextDraw } from '@/hooks/useNextDraw';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { usePerformanceCache } from '@/hooks/usePerformanceCache';
import { pageLottery, useLotteryTheme } from '@/context/LotteryThemeContext';
import { useBacktestHandoff } from '@/context/BacktestHandoffContext';
import { IS_DESKTOP } from '@/config/platform';
import { formatIsoDate } from '@/lib/formatDate';
import { chooseSettings, dismissNotice, openVolante, previewBatchOdds } from '@/lib/volanteHandoff';
import { GameBatch, GameMode, Lottery, MAX_GAMES, MIN_GAMES, TrevoStrategy } from '@/types/domain';

// PERF (docs/PROPOSTAS-PERF-A11Y.md, P2): estes painéis só aparecem depois de
// gerar, na Virada ou com "Entenda a conta" aberto. `ssr: false` não muda o
// HTML (os dados só existem no cliente), só adia o JS deles.
const EvidencePanel = dynamic(() => import('@/components/EvidencePanel'), { ssr: false });
const MegaViradaPanel = dynamic(() => import('@/components/MegaViradaPanel'), { ssr: false });
const PayoutSharePanel = dynamic(() => import('@/components/PayoutSharePanel'), { ssr: false });
const coveragePercent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 5,
  maximumFractionDigits: 5,
});
const integer = new Intl.NumberFormat('pt-BR');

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
  // No Windows, um backtest terminado ajusta modalidade, quantidade e trevos.
  const { state: handoff, update: updateHandoff } = useBacktestHandoff();
  const [lottery, setLottery] = useState<Lottery>(pageLottery(handoff.pending?.lottery ?? themeLottery));
  const [generating, setGenerating] = useState(false);
  const opened = openVolante(handoff, lottery);
  useEffect(() => {
    if (!IS_DESKTOP || opened === handoff) return;
    if (handoff.pending) setThemeLottery(handoff.pending.lottery);
    updateHandoff(opened);
  }, [opened, handoff, setThemeLottery, updateHandoff]);
  const [siteBatchCount, setSiteBatchCount] = useState<number>(MIN_GAMES);
  const batchCount = IS_DESKTOP ? opened.batchCount : siteBatchCount;
  const trevoStrategy = IS_DESKTOP ? opened.trevoStrategy : TrevoStrategy.ECONOMICO;
  const setBatchCount = (count: number) => {
    if (IS_DESKTOP) updateHandoff((state) => chooseSettings(openVolante(state, lottery), { batchCount: count }));
    else setSiteBatchCount(count);
  };
  const { current: generated, previous: replaced, show: showBatch, undo } = useCurrentBatch(lottery);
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
  const lotteryName = t(lottery === Lottery.MEGA_SENA
    ? 'lottery.megaSena'
    : lottery === Lottery.QUINA ? 'lottery.quina' : 'lottery.maisMilionaria');
  const guarantees = offeredGuarantees(lottery);
  const closureMode = mode === GameMode.FECHAMENTO;
  const minPool = rules.numbersPerBet + 1;

  // Sincroniza a modalidade com o tema global
  const handleLotteryChange = (newLottery: Lottery) => {
    setLottery(newLottery);
    setThemeLottery(newLottery);
    if (IS_DESKTOP) updateHandoff((state) => dismissNotice(openVolante(state, lottery)));
    trackLotterySelection(newLottery);
  };

  // Loteria trocada: as dezenas marcadas são de outro volante. Ajuste durante a
  // renderização (não em efeito), como em `useNextDraw`.
  const [trackedLottery, setTrackedLottery] = useState(lottery);
  if (lottery !== trackedLottery) {
    setTrackedLottery(lottery);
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
  const poolReady = pool.length >= minPool;
  const closurePreview = useClosurePreview(lottery, pool, guarantee, closureMode && poolReady);
  const overLimit = limitClosure && closurePreview.status === 'ready' && closurePreview.games > MAX_GAMES;
  // O fechamento só é gerado depois de a pessoa poder ver quanto custa.
  const canGenerate = (status === 'idle' || status === 'ready') &&
    (closureMode
      ? poolReady && closurePreview.status !== 'calculating' && !overLimit
      : gamesAvailable > 0);

  const contest = nextDraw.data?.lottery === lottery ? nextDraw.data : null;
  const ticketEstimate = contest && estimateTickets(contest);
  const tickets = Number(ticketsInput) >= 1 ? Number(ticketsInput) : ticketEstimate?.tickets;
  // O lote continua em tela depois do sorteio dele. As contas de rateio e de
  // retorno usam as apostas do próximo concurso, então não valem para ele.
  const alreadyDrawn = Boolean(generated?.contest && contest && generated.contest < contest.contestNumber);
  // Na Virada, o retorno sai do painel dela, que conta a descida do prêmio.
  const returnContest = contest && !alreadyDrawn && !isMegaDaVirada(contest) ? contest : null;
  const payoutMeasured = !MEASURED_ONLY || POPULARITY_MODELS[lottery] !== undefined;
  // Memoizado: sem isso, `evaluatePayoutBatch` recria o objeto a cada render
  // e quebraria o React.memo de <GameCard>/<PayoutSharePanel> a cada tecla
  // digitada no campo de apostas.
  const payoutAssessment = useMemo(
    () =>
      generatedBatch && tickets !== undefined && !alreadyDrawn && payoutMeasured
        ? evaluatePayoutBatch(generatedBatch, tickets)
        : null,
    [generatedBatch, tickets, alreadyDrawn, payoutMeasured],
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
      : { odds: previewBatchOdds(lottery, previewCount, trevoStrategy), scope: 'model' };
  }, [generatedBatch, closureMode, lottery, batchCount, gamesAvailable, trevoStrategy]);

  // Lote novo: a tela e o foco vão até os jogos, que ficam abaixo da dobra.
  // Só ao gerar: um lote restaurado não rouba o foco de quem abriu a tela.
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const revealRef = useRef(false);
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);
  useEffect(() => {
    const heading = resultsRef.current;
    if (!generated || !heading || !revealRef.current) return;
    revealRef.current = false;
    heading.focus({ preventScroll: true });
    // No computador os jogos já saem ao lado do botão: rolar esconderia a chance e o custo.
    const { top } = heading.getBoundingClientRect();
    if (top >= 0 && top < window.innerHeight / 2) return;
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
      const result: { batch: GameBatch; coverage?: BatchCoverage } = closureMode
        ? { batch: generateClosure(lottery, pool, guarantee, {
          maxGames: limitClosure ? MAX_GAMES : undefined,
          popularity: GENERATION_POPULARITY,
        }) }
        : suggestCoveredBatch(lottery, batchCount, await getDraws(lottery), {
          manual: source === 'manual' ? { numbers: performances, trevos: trevoPerformances } : undefined,
          popularity: BATCH_POPULARITY,
          measuredCandidates: measuredCandidates(batchCount),
          trevoStrategy,
        });
      trackGameGeneration({
        lottery: lottery.toString(),
        batchSize: result.batch.games.length,
      });
      revealRef.current = true;
      showBatch(createStoredBatch(result.batch, {
        coverage: result.coverage,
        requestedGames: closureMode ? result.batch.games.length : batchCount,
        contest: contest?.contestNumber ?? null,
      }));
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
      setToast(t('history.manualCleared'));
    } catch {
      setToast(t('history.manualClearError'));
    }
  }

  const { copyGame, shareGame, copyBatch, shareBatch } = useBatchClipboard(generated, setToast);

  return (
    <Container component="main" maxWidth="lg" sx={{ py: 3 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
          {/* Sem espaço para o texto ao lado, os botões descem para a linha seguinte. */}
          <Box sx={{ flex: '1 1 12rem' }}>
            <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
              {t('volante.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('volante.subtitle')}
            </Typography>
          </Box>
          <Stack spacing={1} sx={{ alignItems: 'flex-end' }}>
            <Button component={NextLink} href="/meus-jogos" prefetch={false} variant="outlined" startIcon={<BookmarksIcon />}>
              {t('batch.savedTitle')}
            </Button>
            <NotificationOptIn />
          </Stack>
        </Box>

        <SavedNoticesBanner />

        {/*
          Escolhas à esquerda, jogos e contas à direita. As colunas dependem da
          largura e do tamanho do texto: sem espaço (celular ou texto ampliado),
          a segunda desce, na mesma ordem.
        */}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 3 }}>
          <Stack spacing={3} sx={{ flex: '1 1 min(100%, 20rem)', minWidth: 0 }}>
            {IS_DESKTOP && !closureMode && opened.notice && (
              <Alert
                severity="info"
                variant="outlined"
                role="status"
                data-testid="backtest-handoff"
                onClose={() => updateHandoff((state) => dismissNotice(openVolante(state, lottery)))}
                closeText={t('volante.dismissBacktestNotice')}
              >
                {t(hasTrevos(lottery) ? 'volante.fromBacktestTrevos' : 'volante.fromBacktest', {
                  lottery: lotteryName,
                  count: opened.notice.gamesPerContest,
                  trevos: t(opened.notice.trevoStrategy === TrevoStrategy.COBERTURA_TOTAL
                    ? 'backtesting.trevoFull'
                    : 'backtesting.trevoEconomic'),
                  date: formatIsoDate(opened.notice.cutoffDate),
                })}
              </Alert>
            )}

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

            {/* `overflow: visible`: o padrão do cartão prenderia o resumo fixo do fechamento. */}
            <Card variant="outlined" sx={{ overflow: 'visible' }}>
              <CardContent>
                <SegmentedControl
                  value={mode}
                  onChange={setMode}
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
                    <ClosureSimulator lottery={lottery} poolSize={pool.length} />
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
                    <FormControlLabel
                      control={<Checkbox checked={limitClosure} disabled={isBusy} onChange={(_, checked) => setLimitClosure(checked)} />}
                      label={t('fechamento.limitGames', { max: MAX_GAMES })}
                    />
                  </>
                ) : (
                  <>
                    <GameCountControl value={batchCount} onChange={setBatchCount} disabled={isBusy} />
                    {IS_DESKTOP && hasTrevos(lottery) && (
                      <Box sx={{ mt: 2 }}>
                        <SegmentedControl
                          ariaLabel={t('backtesting.trevoMode')}
                          value={trevoStrategy}
                          options={[
                            { value: TrevoStrategy.ECONOMICO, label: t('backtesting.trevoEconomic') },
                            { value: TrevoStrategy.COBERTURA_TOTAL, label: t('backtesting.trevoFull') },
                          ]}
                          onChange={(next) => updateHandoff((state) =>
                            chooseSettings(openVolante(state, lottery), { trevoStrategy: next }))}
                          disabled={isBusy}
                        />
                      </Box>
                    )}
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
                {closureMode && (
                  <ClosureSummary
                    lottery={lottery}
                    poolSize={pool.length}
                    preview={closurePreview}
                    missing={Math.max(0, minPool - pool.length)}
                    minPool={minPool}
                    overLimit={overLimit}
                    betPrice={rules.betPriceBrl}
                  />
                )}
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

          </Stack>

          <Stack spacing={3} sx={{ flex: '4 1 min(100%, 26rem)', minWidth: 0 }}>
            {batchOddsView && (
              <BatchOddsPanel
                lottery={lottery}
                odds={batchOddsView.odds}
                scope={batchOddsView.scope}
                nextDraw={returnContest}
                tickets={tickets}
              />
            )}

            {generated && generatedBatch && (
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
                <BatchMeta stored={generated} drawn={alreadyDrawn} />
                <BatchToolbar
                  stored={generated}
                  onCopy={() => void copyBatch()}
                  onShare={() => void shareBatch()}
                  onUndo={replaced ? undo : undefined}
                  notify={setToast}
                />

                {generatedBatch?.closure && (
                  <Alert severity="success">
                    <strong>{t('fechamento.closureResult', { t: generatedBatch.closure.guarantee })}</strong>
                    <br />
                    {t('fechamento.contract', {
                      games: generatedBatch.games.length,
                      cost: formatBrl(generatedBatch.closure.cost),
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

                {generatedBatch && !generatedBatch.closure && generatedBatch.games.length < generated.requestedGames && (
                  <Alert severity="info" data-testid="batch-truncated">
                    {t('volante.batchTruncated', {
                      delivered: generatedBatch.games.length,
                      requested: generated.requestedGames,
                    })}
                  </Alert>
                )}

                <BatchGames
                  key={generated.id}
                  batch={generatedBatch}
                  label={t('volante.generatedGamesList')}
                  onCopy={copyGame}
                  onShare={shareGame}
                  payouts={payoutAssessment?.games}
                />
              </Stack>
            )}

            {contest && tickets !== undefined && isMegaDaVirada(contest) && (
              <MegaViradaPanel
                estimatedPrize={contest.estimatedPrize}
                tickets={tickets}
                batch={alreadyDrawn ? null : generatedBatch}
              />
            )}

            <Stack component="section" spacing={1} aria-labelledby="entenda-a-conta">
              <Typography id="entenda-a-conta" variant="h6" component="h2" sx={{ fontWeight: 700 }}>
                {t('understand.title')}
              </Typography>

              {batchOddsView && (
                <SectionAccordion headingLevel="h3" title={t('understand.odds')} subtitle={t('understand.oddsHint')}>
                  <BatchOddsDetails
                    lottery={lottery}
                    odds={batchOddsView.odds}
                    showsReturn={returnContest !== null && tickets !== undefined}
                  />
                </SectionAccordion>
              )}

              <SectionAccordion headingLevel="h3" title={t('understand.choice')} subtitle={t('understand.choiceHint')}>
                <Stack spacing={1}>
                  <Typography variant="body2">
                    {t(payoutMeasured ? 'volante.strategyNote' : 'volante.strategyNoteUnmeasured')}
                  </Typography>
                  {MEASURED_ONLY && <NumberOrigins lottery={lottery} historyConfirmed={generated?.coverage?.historyEnabled} />}
                  <Typography variant="body2" data-testid="data-source-indicator">
                    {t(source === 'manual' ? 'volante.dataSourceManual' : 'volante.dataSourceAuto')}
                  </Typography>
                  {generated?.coverage && (
                    <>
                      <Typography variant="subtitle2" component="h4" sx={{ pt: 1 }}>{t('coverage.title')}</Typography>
                      <Typography variant="body2">
                        {t('coverage.count', {
                          covered: integer.format(generated.coverage.favorableResults),
                          total: integer.format(generated.coverage.totalResults),
                        })}
                      </Typography>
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
                      <Typography variant="body2" data-testid="coverage-no-claim">{t('coverage.noClaim')}</Typography>
                    </>
                  )}
                </Stack>
              </SectionAccordion>

              <SectionAccordion headingLevel="h3" title={t('payoutShare.title')} subtitle={t('understand.payoutHint')}>
                <Stack spacing={2}>
                  {!payoutMeasured && <Typography variant="body2">{t('origins.payoutUnmeasured')}</Typography>}
                  {payoutAssessment && <PayoutSharePanel assessment={payoutAssessment} />}
                  <TextField
                    label={t('payoutShare.ticketsInput')}
                    helperText={ticketEstimate
                      ? t(ticketEstimate.basis === 'virada'
                        ? 'payoutShare.ticketsVirada'
                        : 'payoutShare.ticketsLastContest', { tickets: integer.format(ticketEstimate.tickets) })
                      : t('payoutShare.ticketsInputHelp')}
                    type="number"
                    size="small"
                    fullWidth
                    value={ticketsInput}
                    onChange={(event) => setTicketsInput(event.target.value)}
                    disabled={isBusy}
                  />
                </Stack>
              </SectionAccordion>

              {evidence && (
                <SectionAccordion headingLevel="h3" title={t('understand.history')} subtitle={t('understand.historyHint')}>
                  <Stack spacing={3}>
                    <EvidencePanel
                      lottery={lottery}
                      summary={evidence}
                      bayes={bayes}
                      expectedShare={rules.numbersDrawn / rules.numberUniverse}
                    />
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
                </SectionAccordion>
              )}
            </Stack>
          </Stack>
        </Box>
      </Stack>

      <AppToast message={toast} onClose={() => setToast(null)} />
    </Container>
  );
}
