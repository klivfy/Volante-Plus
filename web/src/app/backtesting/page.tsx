'use client';

import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MorphActionButton from '@/components/tactile-ui/MorphActionButton';
import { nudgeInvalid } from '@/lib/nudge';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import GameCountControl from '@/components/GameCountControl';
import LotterySelector from '@/components/LotterySelector';
import SegmentedControl from '@/components/SegmentedControl';
import { useBacktestWorker } from '@/hooks/useBacktestWorker';
import { useUnifiedResult } from '@/hooks/useUnifiedResult';
import { pageLottery, useLotteryTheme } from '@/context/LotteryThemeContext';
import { useBacktestHandoff } from '@/context/BacktestHandoffContext';
import { previewBatchOdds, recordBacktest } from '@/lib/volanteHandoff';
import { trackLotterySelection } from '@/services/analytics';
import { reportDbError } from '@/services/errorReporter';
import { getDrawsAfter, getDrawsUpTo, savePerformances } from '@/services/db';
import { BACKTEST_REPORT_SEED } from '@/engine/backtestEngine';
import {
  CUTOFF_SHORTCUT_MONTHS,
  CutoffShortcut,
  cutoffBounds,
  cutoffMonthsAgo,
  cutoffShortcuts,
  MIN_TRAINING_CONTESTS,
  todayUtcIso,
  validateCutoffDate,
} from '@/engine/backtestCutoff';
import { BacktestReport, Lottery, MIN_GAMES, TrevoStrategy } from '@/types/domain';
import { MEASURED_ONLY } from '@/config/generation';
import { I18N_PLATFORM, IS_DESKTOP } from '@/config/platform';
import { formatIsoDate } from '@/lib/formatDate';
import ScrollTableContainer from '@/components/ScrollTableContainer';
import type { Execution } from './execution';
import { onePlace } from './numbers';
import TestBlocks from './TestBlocks';
import UnifiedConclusion from './UnifiedConclusion';
import UnifiedProgress from './UnifiedProgress';

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

const decimalFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const evidenceFormatter = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 4 });

const LOTTERY_NAME_KEY: Record<Lottery, string> = {
  [Lottery.MEGA_SENA]: 'lottery.megaSena',
  [Lottery.MAIS_MILIONARIA]: 'lottery.maisMilionaria',
  [Lottery.QUINA]: 'lottery.quina',
};

interface TrendProps {
  observed: number;
  expected: number;
}

/**
 * A diferença entre observado e esperado costuma caber dentro do ruído
 * amostral — o ícone marca a direção, não uma "vantagem" real do método.
 */
function Trend({ observed, expected }: TrendProps) {
  if (Math.abs(observed - expected) < 1e-9) {
    return null;
  }
  return observed > expected ? (
    <TrendingUpIcon fontSize="small" color="action" sx={{ verticalAlign: 'middle', ml: 0.5 }} />
  ) : (
    <TrendingDownIcon fontSize="small" color="action" sx={{ verticalAlign: 'middle', ml: 0.5 }} />
  );
}

function formatHitDistribution(distribution: Record<number, number>): string {
  return Object.entries(distribution)
    .map(([hits, count]) => [Number(hits), count] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([hits, count]) => `${hits}×${count}`)
    .join(' · ');
}

function rangePosition({ stats, chanceRange }: BacktestReport): 'inside' | 'above' | 'below' {
  if (stats.mean > chanceRange.high) return 'above';
  if (stats.mean < chanceRange.low) return 'below';
  return 'inside';
}

export default function BacktestingPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { lottery: themeLottery, setLottery: setThemeLottery } = useLotteryTheme();
  // Mesmo contrato da home: abre na modalidade do tema global, não na
  // Mega-Sena fixa — a experiência do backtest é por modalidade.
  const [lottery, setLottery] = useState<Lottery>(pageLottery(themeLottery));
  const [cutoffDate, setCutoffDate] = useState('');
  const [gamesPerContest, setGamesPerContest] = useState(MIN_GAMES);
  const [trevoStrategy, setTrevoStrategy] = useState(TrevoStrategy.ECONOMICO);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  // Erro da data fica no próprio campo; os demais, no aviso abaixo do formulário.
  const [cutoffError, setCutoffError] = useState<string | null>(null);
  const cutoffRef = useRef<HTMLInputElement>(null);
  const reducedMotion = useReducedMotion();

  const { report, reportLottery, loading: workerLoading, error: workerError, run } =
    useBacktestWorker();

  // Só no Windows: o resultado único roda junto com o relatório.
  const unified = useUnifiedResult(lottery);
  const [execution, setExecution] = useState<Execution | null>(null);
  const freshReport =
    execution !== null && report !== null && report !== execution.previousReport &&
    reportLottery === execution.run.lottery;
  const succeeded = freshReport && unified.outcome !== null;

  // Passagem para o Volante: quando os dois terminam, com os valores da execução.
  const { update: updateHandoff } = useBacktestHandoff();
  const handedRef = useRef<Execution | null>(null);
  useEffect(() => {
    if (!IS_DESKTOP || !succeeded || !execution || handedRef.current === execution) return;
    handedRef.current = execution;
    updateHandoff((state) => recordBacktest(state, execution.run));
  }, [succeeded, execution, updateHandoff]);

  // Sincroniza a modalidade com o tema global
  const handleLotteryChange = (newLottery: Lottery) => {
    setLottery(newLottery);
    setThemeLottery(newLottery);
    trackLotterySelection(newLottery);
  };

  // O relatório vive no worker e não pode ser "resetado" daqui; ao trocar de
  // loteria marcamos o relatório atual como obsoleto (ajuste durante a
  // renderização, não em efeito — mesma abordagem de `useNextDraw`), até que um
  // novo backtest seja disparado para a loteria selecionada.
  const [trackedLottery, setTrackedLottery] = useState(lottery);
  const [reportStale, setReportStale] = useState(true);
  if (lottery !== trackedLottery) {
    setTrackedLottery(lottery);
    setReportStale(true);
    setExecution(null);
    setLocalError(null);
    setCutoffError(null);
  }

  // Limites do seletor de data por modalidade: do primeiro sorteio oficial
  // (concurso 1) até o dia atual — datas anteriores ao primeiro sorteio não
  // ocorreram e datas futuras só produziriam janela de validação vazia.
  const cutoffLimits = cutoffBounds(lottery, todayUtcIso());
  const running = submitting || workerLoading || unified.loading;
  const shortcuts: CutoffShortcut[] = IS_DESKTOP
    ? cutoffShortcuts(lottery, cutoffLimits.max)
    : CUTOFF_SHORTCUT_MONTHS.map((months) => ({
        id: `${months}`,
        date: cutoffMonthsAgo(lottery, cutoffLimits.max, months),
        availableFrom: null,
      }));
  const unavailableShortcuts = shortcuts.filter((shortcut) => shortcut.availableFrom !== null);
  const errorMessage = localError ?? workerError;
  // Cinto e suspensório: `reportStale` cobre a troca de modalidade e o gate do
  // worker cobre respostas de pedidos antigos; conferir a modalidade ecoada no
  // relatório fecha o contrato por completo — nunca exibir um relatório de
  // outra modalidade (ou de um pedido obsoleto) como se fosse o atual.
  // No Windows, o relatório da execução anterior some enquanto a nova calcula.
  const showReport =
    report !== null && !reportStale && (reportLottery === null || reportLottery === lottery) &&
    (!IS_DESKTOP || freshReport);

  async function handleRun(): Promise<void> {
    setLocalError(null);
    setCutoffError(null);
    const cutoffCheck = validateCutoffDate(cutoffDate, lottery, cutoffLimits.max);
    if (!cutoffCheck.ok) {
      const { reason } = cutoffCheck;
      if (reason === 'before-first-draw') {
        setCutoffError(t('backtesting.cutoffBeforeFirstDraw', { date: formatIsoDate(cutoffLimits.min) }));
      } else if (reason === 'future') {
        setCutoffError(t('backtesting.cutoffFuture', { date: formatIsoDate(cutoffLimits.max) }));
      } else {
        setCutoffError(t('backtesting.invalidCutoff'));
      }
      nudgeInvalid(cutoffRef.current, reducedMotion);
      return;
    }

    setSubmitting(true);
    try {
      const [training, validation] = await Promise.all([
        getDrawsUpTo(lottery, cutoffDate),
        getDrawsAfter(lottery, cutoffDate),
      ]);

      if (training.length === 0) {
        setCutoffError(t('backtesting.noTrainingDraws', { date: formatIsoDate(cutoffDate) }));
        return;
      }

      if (validation.length === 0) {
        setCutoffError(t('backtesting.noValidationDraws', { date: formatIsoDate(cutoffDate) }));
        return;
      }

      setReportStale(false);
      if (IS_DESKTOP) {
        setExecution({
          run: { lottery, gamesPerContest, trevoStrategy, cutoffDate },
          validationDraws: validation.length,
          previousReport: report,
        });
        unified.run({ lottery, draws: [...training, ...validation], cutoffDate });
      }
      // Cálculo pesado (Monte Carlo + geração contra cada concurso de
      // validação) fora da thread principal — a UI segue responsiva.
      run({
        kind: 'backtest',
        lottery,
        trainingDraws: training,
        validationDraws: validation,
        gamesPerContest,
        seed: BACKTEST_REPORT_SEED,
        trevoStrategy: lottery === Lottery.MAIS_MILIONARIA ? trevoStrategy : undefined,
      });
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : t('backtesting.runError'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUseForGeneration(): Promise<void> {
    if (!report || reportStale) return;
    // Cache `manual`: tem prioridade sobre a análise automática e expira
    // sozinho após `MANUAL_CACHE_TTL_MS` (ver `savePerformances`).
    try {
      await savePerformances(lottery, report.performances, report.trevoPerformances, {
        source: 'manual',
        force: true,
        lastContest: report.lastTrainingContest ?? undefined,
      });
    } catch (error) {
      // Sem isto, uma falha do IndexedDB virava unhandled rejection SEM
      // feedback: o botão parecia morto e o usuário concluía — incorretamente —
      // que "o backtest não reflete na geração". Erro visível + telemetria.
      reportDbError(error instanceof Error ? error : new Error(String(error)), {
        table: `performances_${lottery}`,
        operation: 'save-manual',
        tags: { lottery: lottery.toString(), source: 'manual' },
      });
      setLocalError(t('backtesting.useForGenerationError'));
      return;
    }
    // A modalidade do backtest precisa chegar na home: o cache manual é
    // gravado POR modalidade e a home lê o da modalidade selecionada. Sem
    // propagar o tema, a home abria na Mega-Sena fixa e os pesos salvos
    // desta modalidade pareciam ignorados na geração.
    setThemeLottery(lottery);
    router.push('/');
  }

  return (
    <Container component="main" maxWidth="md" sx={{ py: 3 }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            {t('backtesting.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('backtesting.subtitle', I18N_PLATFORM)}
          </Typography>
        </Box>

        <LotterySelector value={lottery} onChange={handleLotteryChange} disabled={running} />

        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <TextField
                label={t('backtesting.cutoffDate')}
                type="date"
                value={cutoffDate}
                inputRef={cutoffRef}
                error={cutoffError !== null}
                onChange={(event) => {
                  setCutoffDate(event.target.value);
                  setCutoffError(null);
                }}
                slotProps={{
                  inputLabel: { shrink: true },
                  formHelperText: { role: cutoffError ? 'alert' : undefined },
                  htmlInput: { min: cutoffLimits.min, max: cutoffLimits.max },
                }}
                helperText={cutoffError ?? t('backtesting.cutoffHelper', {
                  min: formatIsoDate(cutoffLimits.min),
                  max: formatIsoDate(cutoffLimits.max),
                })}
                disabled={running}
                fullWidth
              />
              <Box role="group" aria-label={t('backtesting.shortcutsLabel')} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {shortcuts.map(({ id, date, availableFrom }) => {
                  const selected = availableFrom === null && cutoffDate === date;
                  return (
                    <Button
                      key={id}
                      variant={selected ? 'contained' : 'outlined'}
                      aria-pressed={selected}
                      aria-describedby={availableFrom ? `atalho-indisponivel-${id}` : undefined}
                      disabled={running || availableFrom !== null}
                      onClick={() => {
                        setCutoffDate(date);
                        setCutoffError(null);
                      }}
                      sx={{ minHeight: 44 }}
                    >
                      {t(`backtesting.shortcut.${id}`)}
                    </Button>
                  );
                })}
              </Box>
              {unavailableShortcuts.map(({ id, availableFrom }) => (
                <Typography key={id} id={`atalho-indisponivel-${id}`} variant="body2" color="text.secondary">
                  {t('backtesting.shortcutUnavailable', {
                    shortcut: t(`backtesting.shortcut.${id}`),
                    lottery: t(LOTTERY_NAME_KEY[lottery]),
                    date: formatIsoDate(availableFrom!),
                    minimum: MIN_TRAINING_CONTESTS,
                  })}
                </Typography>
              ))}

              <GameCountControl
                label={t('backtesting.gamesPerContest')}
                value={gamesPerContest}
                onChange={setGamesPerContest}
                disabled={running}
              />
              {lottery === Lottery.MAIS_MILIONARIA && (
                <SegmentedControl
                  ariaLabel={t('backtesting.trevoMode')}
                  value={trevoStrategy}
                  options={[
                    { value: TrevoStrategy.ECONOMICO, label: t('backtesting.trevoEconomic') },
                    { value: TrevoStrategy.COBERTURA_TOTAL, label: t('backtesting.trevoFull') },
                  ]}
                  onChange={setTrevoStrategy}
                  disabled={running}
                />
              )}

              <MorphActionButton
                fullWidth
                variant="contained"
                size="large"
                onClick={handleRun}
                disabled={running}
                busy={running}
                idleLabel={t('backtesting.run')}
                busyLabel={t('backtesting.running')}
              />
              {IS_DESKTOP && running && (
                <UnifiedProgress progress={unified.progress} testing={submitting || unified.loading} />
              )}
            </Stack>
          </CardContent>
        </Card>

        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        {IS_DESKTOP && unified.error && (
          <Alert severity="error">{t('backtesting.unified.failed', { message: unified.error })}</Alert>
        )}

        {IS_DESKTOP && execution && unified.outcome && (
          <>
            <UnifiedConclusion outcome={unified.outcome} />
            {succeeded && (
              <Button component={NextLink} href="/" prefetch={false} variant="outlined" size="large">
                {t('backtesting.generateWithBacktest')}
              </Button>
            )}
            <TestBlocks
              run={execution.run}
              validationDraws={execution.validationDraws}
              outcome={unified.outcome}
            />
          </>
        )}

        {showReport && report && (
          <>
            <Box role={IS_DESKTOP ? undefined : 'status'} data-testid="backtest-conclusion">
              <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
                {t(IS_DESKTOP ? 'backtesting.unified.reportTitle' : 'backtesting.resultTitle')}
              </Typography>
              {IS_DESKTOP && (
                <Typography variant="body2" sx={{ mb: 0.5 }}>
                  {t('backtesting.unified.reportNote')}
                </Typography>
              )}
              <Typography variant="body1">
                {t('backtesting.conclusion', {
                  mean: decimalFormatter.format(report.stats.mean),
                  expected: decimalFormatter.format(report.expectedMeanHits),
                })}
              </Typography>
              <Typography variant="body1" sx={{ mt: 0.5 }} data-testid="backtest-chance-range">
                {t(`backtesting.range.${rangePosition(report)}`, {
                  low: decimalFormatter.format(report.chanceRange.low),
                  high: decimalFormatter.format(report.chanceRange.high),
                })}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {t('backtesting.footnote')}
              </Typography>
            </Box>
            <ScrollTableContainer label={t('backtesting.resultTitle')} component={Card} variant="outlined">
              <Table size="small">
                <TableBody>
                  <TableRow>
                    <TableCell>{t('backtesting.meanHits')}</TableCell>
                    <TableCell align="right">
                      {decimalFormatter.format(report.stats.mean)}
                      <Trend observed={report.stats.mean} expected={report.expectedMeanHits} />
                      <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                        {t('backtesting.expected', {
                          value: decimalFormatter.format(report.expectedMeanHits),
                        })}
                      </Typography>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>{t('backtesting.prizedContests')}</TableCell>
                    <TableCell align="right">
                      {t('backtesting.prizedContestsValue', {
                        count: report.prizedContests,
                        total: report.validationDraws,
                        rate: percentFormatter.format(report.prizedContests / report.validationDraws),
                      })}
                      {IS_DESKTOP && execution && (
                        <Typography variant="body2" color="text.secondary">
                          {t('backtesting.unified.volanteExpected', {
                            value: onePlace.format(
                              report.validationDraws *
                                previewBatchOdds(
                                  execution.run.lottery,
                                  execution.run.gamesPerContest,
                                  execution.run.trevoStrategy,
                                ).anyPrizeProbability,
                            ),
                          })}
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>{t('backtesting.prizeRate')}</TableCell>
                    <TableCell align="right">
                      {t('backtesting.prizeRateValue', {
                        rate: percentFormatter.format(report.prizeRate),
                        count: report.prizeCount,
                      })}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </ScrollTableContainer>

            <Accordion
              variant="outlined"
              disableGutters
              slotProps={{ heading: { component: 'h3' }, transition: { unmountOnExit: true } }}
              sx={{ '&.MuiAccordion-root': { borderRadius: '12px' }, '&::before': { display: 'none' } }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography sx={{ fontWeight: 600 }}>{t('backtesting.details')}</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2}>
                  <ScrollTableContainer label={t('backtesting.details')} component={Card} variant="outlined">
                    <Table size="small">
                      <TableBody>
                        <TableRow>
                          <TableCell>{t('backtesting.generationStrategy')}</TableCell>
                          <TableCell align="right" data-testid="backtest-generation-strategy">
                            {report.generationStrategy === 'BACKTEST_TIERS'
                              ? t('backtesting.generationStrategyProduction')
                              : t('backtesting.generationStrategyFrequency')}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>{t('backtesting.contests')}</TableCell>
                          <TableCell align="right">
                            {t('backtesting.contestsValue', {
                              training: report.trainingDraws,
                              validation: report.validationDraws,
                            })}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>{t('backtesting.gamesBets')}</TableCell>
                          <TableCell align="right">
                            {t('backtesting.gamesBetsValue', {
                              games: report.totalGames,
                              bets: report.totalBets,
                            })}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>{t('backtesting.hitDistribution')}</TableCell>
                          <TableCell align="right">{formatHitDistribution(report.hitDistribution)}</TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>{t('backtesting.variance')}</TableCell>
                          <TableCell align="right">{decimalFormatter.format(report.stats.variance)}</TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>{t('backtesting.stdDeviation')}</TableCell>
                          <TableCell align="right">{decimalFormatter.format(report.stats.stdDeviation)}</TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </ScrollTableContainer>

                  <ScrollTableContainer label={t('coverage.validationTitle')} component={Card} variant="outlined">
                    <Table size="small" aria-label={t('coverage.validationTitle')}>
                      <TableBody>
                        <TableRow>
                          <TableCell component="th" scope="row">{t('coverage.validationTitle')}</TableCell>
                          <TableCell align="right">
                            {t('coverage.validationContests', { count: report.coverageValidation.contests })}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell component="th" scope="row">{t('coverage.validationComparison')}</TableCell>
                          <TableCell align="right">
                            {t('coverage.validationComparisonValue', {
                              historical: report.coverageValidation.historicalPrizes,
                              uniform: report.coverageValidation.uniformPrizes,
                            })}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell component="th" scope="row">{t('coverage.validationEvidence')}</TableCell>
                          <TableCell align="right">
                            {t('coverage.validationEvidenceValue', {
                              p: evidenceFormatter.format(report.coverageValidation.pairedPValue),
                              gain: evidenceFormatter.format(report.coverageValidation.meanLogGain),
                            })}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </ScrollTableContainer>
                  <Typography variant="caption" color="text.secondary">
                    {t('coverage.validationNote', I18N_PLATFORM)}
                  </Typography>
                </Stack>
              </AccordionDetails>
            </Accordion>

            {!MEASURED_ONLY && (
              <Button variant="outlined" size="large" disabled={running} onClick={handleUseForGeneration}>
                {t('backtesting.useForGeneration')}
              </Button>
            )}
          </>
        )}
      </Stack>
    </Container>
  );
}
