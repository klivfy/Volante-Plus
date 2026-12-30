'use client';

import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { coverageForBudget } from '@/engine/coverageComparison';
import { detectableEdge } from '@/engine/detectableEdge';
import { nextContestValue } from '@/engine/prizeTable';
import { UNIFIED_RESULT_PROTOCOL, UnifiedMeasure, UnifiedResult } from '@/engine/unifiedResult';
import { useNextDraw } from '@/hooks/useNextDraw';
import type { BacktestRun } from '@/lib/volanteHandoff';
import type { UnifiedOutcome } from '@/workers/unifiedResultQueue';
import { currency, decimal, formatPValue, integer, percent } from '../analise-avancada/format';
import { fourPlaces, threePlacesPercent } from './numbers';

/** Medidas do bloco de aleatoriedade e estabilidade, na ordem da tela. */
const FAIRNESS: readonly UnifiedMeasure[] = [
  'frequencia', 'sequencia', 'intervalos', 'trevos', 'pesos-refeitos',
];

/** Um bloco por teste da Análise Avançada, com uma frase e os números. */
export default function TestBlocks({ run, validationDraws, outcome }: {
  run: BacktestRun;
  validationDraws: number;
  outcome: UnifiedOutcome;
}) {
  const { t } = useTranslation();
  const result = outcome.ok ? outcome.result : null;

  return (
    <Stack spacing={1.5} component="section">
      <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
        {t('backtesting.unified.testsTitle')}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {t('backtesting.unified.pValueNote')}
      </Typography>

      <Block title={t('advanced.power.title')}>
        <Typography variant="body2">
          {t('backtesting.unified.power.summary', {
            games: run.gamesPerContest,
            contests: integer.format(validationDraws),
            edge: decimal.format(detectableEdge(run.lottery, run.gamesPerContest, validationDraws)),
          })}
        </Typography>
        {result && (
          <Typography variant="body2">
            {t('backtesting.unified.power.reach', { reach: percent.format(result.reach) })}
          </Typography>
        )}
      </Block>

      <Block title={t('advanced.fairness.title')}>
        {result ? <Fairness result={result} /> : <Unavailable />}
      </Block>
      <Block title={t('advanced.nullTest.title')}>
        {result ? <Chance result={result} /> : <Unavailable />}
      </Block>
      <Block title={t('advanced.benchmark.title')}>
        {result ? (
          <Typography variant="body2">
            {t('backtesting.unified.benchmark.summary', { value: formatPValue(pValueOf(result, 'estrategias')) })}
          </Typography>
        ) : (
          <Unavailable />
        )}
      </Block>
      <Block title={t('advanced.coverage.title')}>
        <Coverage run={run} />
      </Block>
      <Block title={t('advanced.ev.title')}>
        <ExpectedValue run={run} />
      </Block>
    </Stack>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={0.5}>
          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
            {title}
          </Typography>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}

function Unavailable() {
  const { t } = useTranslation();
  return <Typography variant="body2">{t('backtesting.unified.unavailable')}</Typography>;
}

function pValueOf(result: UnifiedResult, measure: UnifiedMeasure): number {
  return result.measures.find((entry) => entry.measure === measure)!.pValue;
}

function Fairness({ result }: { result: UnifiedResult }) {
  const { t } = useTranslation();
  const rows = FAIRNESS.flatMap((key) => result.measures.filter((entry) => entry.measure === key));
  const name = (measure: UnifiedMeasure): string =>
    t(`backtesting.unified.measure.${measure}`, {
      block: UNIFIED_RESULT_PROTOCOL.blockSize[result.lottery],
    });
  const smallest = rows.reduce((best, row) => (row.pValue < best.pValue ? row : best));

  return (
    <>
      <Typography variant="body2">
        {t('backtesting.unified.fairness.summary', {
          name: name(smallest.measure),
          value: formatPValue(smallest.pValue),
        })}
      </Typography>
      {rows.map((row) => (
        <Typography key={row.measure} variant="body2" color="text.secondary">
          {t('backtesting.unified.pValue', { name: name(row.measure), value: formatPValue(row.pValue) })}
        </Typography>
      ))}
    </>
  );
}

function Chance({ result }: { result: UnifiedResult }) {
  const { t } = useTranslation();
  const weights = result.measures.find((entry) => entry.measure === 'pesos-no-corte')!;
  const side = weights.value > 0 ? 'above' : weights.value < 0 ? 'below' : 'none';

  return (
    <>
      <Typography variant="body2">{t(`backtesting.unified.chance.${side}`)}</Typography>
      <Typography variant="body2" color="text.secondary">
        {t('backtesting.unified.pValue', {
          name: t('backtesting.unified.measure.pesos-no-corte'),
          value: formatPValue(weights.pValue),
        })}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {t('backtesting.unified.chance.direction', { value: fourPlaces.format(result.direction) })}
      </Typography>
    </>
  );
}

function Coverage({ run }: { run: BacktestRun }) {
  const { t } = useTranslation();
  const { disjoint, closure } = useMemo(
    () => coverageForBudget(run.lottery, run.gamesPerContest, run.trevoStrategy),
    [run],
  );
  const line = (key: 'disjoint' | 'closure', lot: typeof disjoint) =>
    t(`backtesting.unified.coverage.${key}`, {
      chance: threePlacesPercent.format(lot.anyPrize),
      games: lot.gamesCount,
      cost: currency.format(lot.cost),
    });
  // A comparação é no tamanho do fechamento, que pode ter menos jogos que o lote.
  const sameSize = closure?.disjointAnyPrize ?? null;
  const summary = !closure || sameSize === null
    ? 'none'
    : Math.abs(sameSize - closure.anyPrize) < 1e-12
      ? 'equal'
      : sameSize > closure.anyPrize ? 'better' : 'worse';

  return (
    <>
      <Typography variant="body2">{t(`backtesting.unified.coverage.${summary}`)}</Typography>
      <Typography variant="body2" color="text.secondary">{line('disjoint', disjoint)}</Typography>
      {closure && (
        <Typography variant="body2" color="text.secondary">{line('closure', closure)}</Typography>
      )}
      {closure && sameSize !== null && closure.gamesCount < disjoint.gamesCount && (
        <Typography variant="body2" color="text.secondary">
          {line('disjoint', { ...closure, anyPrize: sameSize })}
        </Typography>
      )}
    </>
  );
}

/** Valor esperado do lote inteiro no próximo concurso, com os prêmios médios medidos. */
function ExpectedValue({ run }: { run: BacktestRun }) {
  const { t } = useTranslation();
  const next = useNextDraw(run.lottery);
  const bets = useMemo(
    () => coverageForBudget(run.lottery, run.gamesPerContest, run.trevoStrategy).disjoint,
    [run],
  );

  if (next.loading) return <Typography variant="body2">{t('backtesting.unified.ev.loading')}</Typography>;
  if (!next.data) return <Typography variant="body2">{t('backtesting.unified.ev.offline')}</Typography>;
  if (next.data.estimatedPrize <= 0) {
    return <Typography variant="body2">{t('backtesting.unified.ev.noPrize')}</Typography>;
  }

  // Banca 1: a aposta recomendada vira a própria fração.
  const { ev, kelly, basis } = nextContestValue(run.lottery, next.data, { bankroll: 1 });
  const back = bets.betsCount * (ev.ev + basis.ticketCost);
  const balance = bets.betsCount * ev.ev;

  return (
    <>
      <Typography variant="body2">
        {t(`backtesting.unified.ev.${balance < 0 ? 'below' : ev.sharedPool ? 'above' : 'unknown'}`)}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {t('backtesting.unified.ev.numbers', {
          contest: integer.format(next.data.contestNumber),
          back: currency.format(back),
          cost: currency.format(bets.cost),
          bets: integer.format(bets.betsCount),
          balance: currency.format(balance),
        })}
        {!ev.sharedPool && ` ${t('backtesting.unified.ev.upperBound')}`}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {kelly.fraction > 0
          ? t('backtesting.unified.ev.kelly', { fraction: threePlacesPercent.format(kelly.fraction) })
          : t('backtesting.unified.ev.kellyZero')}
      </Typography>
    </>
  );
}
