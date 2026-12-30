'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import SectionAccordion from '@/components/SectionAccordion';
import { NULL_TEST, supportsNullTest } from '@/engine/nullTest';
import { useAdvancedWorker } from '@/hooks/useAdvancedWorker';
import { getDraws } from '@/services/db';
import { Lottery } from '@/types/domain';
import type { AdvancedResults } from '@/workers/advanced.worker';
import type { NullTestProgress } from '@/workers/nullTestQueue';
import { formatPValue, integer, meanHits, smallestPValue } from './format';

const day = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });

const VERDICT_KEYS = {
  'consistente-com-o-acaso': 'advanced.nullTest.consistent',
  'acima-do-nulo': 'advanced.nullTest.above',
  'abaixo-do-nulo': 'advanced.nullTest.below',
} as const;

/**
 * Teste contra o acaso: só no programa do Windows. Textos e regras de exibição
 * na seção 12 de `docs/calculo-gpu.md`.
 */
export default function NullTestSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  const { loading, progress, result, error, run } = useAdvancedWorker('nullTest', lottery);

  return (
    <SectionAccordion title={t('advanced.nullTest.title')} subtitle={t('advanced.nullTest.subtitle')}>
      <Stack spacing={2}>
        {supportsNullTest(lottery) ? (
          <Button
            variant="outlined"
            onClick={() => run(async () => ({ lottery, draws: await getDraws(lottery) }))}
            disabled={loading}
            startIcon={loading ? <CircularProgress size={16} aria-hidden /> : undefined}
          >
            {loading ? t('advanced.running') : t('advanced.nullTest.run')}
          </Button>
        ) : (
          <Typography variant="body2">{t('advanced.nullTest.unsupported')}</Typography>
        )}

        {loading && <Progress progress={progress} />}
        {error && <Alert severity="error">{error}</Alert>}
        {result && <Result result={result} />}

        <Typography variant="caption" color="text.secondary">
          {t('advanced.nullTest.footnote')}
        </Typography>
      </Stack>
    </SectionAccordion>
  );
}

/** Sem região viva no texto do andamento: o leitor de tela não anuncia cada atualização. */
function Progress({ progress }: { progress: NullTestProgress | null }) {
  const { t } = useTranslation();
  const text = progress
    ? t('advanced.nullTest.progress', {
        completed: integer.format(progress.completed),
        target: integer.format(progress.target),
      })
    : t('advanced.nullTest.preparing');

  return (
    <Stack spacing={1}>
      <LinearProgress
        variant={progress ? 'determinate' : 'indeterminate'}
        value={progress ? (100 * progress.completed) / progress.target : undefined}
        aria-label={t('advanced.nullTest.progressLabel')}
        aria-valuetext={text}
      />
      <Typography variant="body2">
        {text}
        {progress?.gpu && ` · ${t('advanced.nullTest.usingGpu')}`}
      </Typography>
      <Typography variant="body2" color="text.secondary" role="status">
        {t('advanced.nullTest.runningHint')}
      </Typography>
    </Stack>
  );
}

function Result({ result }: { result: AdvancedResults['nullTest'] }) {
  const { t } = useTranslation();
  const replicates = integer.format(result.replicates);
  const smallest = smallestPValue(result.pValue, result.replicates);
  const execution = executionNote(result);

  return (
    <>
      <Alert severity="info">{t(VERDICT_KEYS[result.verdict])}</Alert>

      <Stack spacing={1}>
        <Typography variant="body2">
          {t('advanced.nullTest.observed', { value: meanHits.format(result.observedMeanHits) })}
        </Typography>
        <Typography variant="body2">
          {t('advanced.nullTest.permuted', {
            mean: meanHits.format(result.nullMeanHits.mean),
            deviation: meanHits.format(result.nullMeanHits.stdDeviation),
          })}
        </Typography>
        <Typography variant="body2">
          {smallest === null
            ? t('advanced.nullTest.pValue', {
                value: formatPValue(result.pValue),
                lower: formatPValue(result.pValueInterval.lower),
                upper: formatPValue(result.pValueInterval.upper),
                replicates,
              })
            : t('advanced.nullTest.pValueSmallest', { value: smallest, replicates })}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t('advanced.nullTest.contests', {
            training: integer.format(result.trainingDraws),
            cutoff: day.format(new Date(result.cutoffDate)),
            validation: integer.format(result.validationDraws),
            last: result.lastContest,
            games: result.gamesPerContest,
          })}
        </Typography>
        {execution.length > 0 && (
          <Typography variant="body2" color="text.secondary">
            {execution.map((key) => t(key, { replicates })).join(' ')}
          </Typography>
        )}
      </Stack>
    </>
  );
}

/** O que dizer sobre quem calculou. Vazio quando a placa de vídeo foi até o fim. */
function executionNote({ execution, replicates }: AdvancedResults['nullTest']): string[] {
  const { gpuAvailable, gpuReplicates, gpuStopped } = execution;
  if (gpuAvailable && gpuStopped === null) return [];
  if (gpuReplicates > 0) return ['advanced.nullTest.gpuStopped'];
  return [
    'advanced.nullTest.cpuOnly',
    ...(replicates <= NULL_TEST.reducedReplicates ? ['advanced.nullTest.widerMargin'] : []),
  ];
}
