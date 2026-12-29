'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { getDraws } from '@/services/db';
import { Lottery } from '@/types/domain';
import { useAdvancedWorker } from '@/hooks/useAdvancedWorker';
import ScrollTableContainer from '@/components/ScrollTableContainer';
import { decimal, percent } from './format';
import SectionAccordion from '@/components/SectionAccordion';
import RunningHint from './RunningHint';

/** Testes de aleatoriedade do próprio sorteio + walk-forward multi-corte. */
export default function FairnessSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  const { loading, result, error, run } = useAdvancedWorker('fairness', lottery);

  return (
    <SectionAccordion title={t('advanced.fairness.title')} subtitle={t('advanced.fairness.subtitle')}>
      <Stack spacing={2}>
        <Button
          variant="outlined"
          onClick={() => run(async () => ({ lottery, draws: await getDraws(lottery) }))}
          disabled={loading}
          startIcon={loading ? <CircularProgress size={16} aria-hidden /> : undefined}
        >
          {loading ? t('advanced.running') : t('advanced.fairness.run')}
        </Button>

        {loading && <RunningHint />}
        {error && <Alert severity="error">{error}</Alert>}

        {result && (
          <>
            <Alert severity={result.frequency.isFair ? 'success' : 'warning'}>
              {t('advanced.fairness.frequencyResult', {
                verdict: result.frequency.isFair ? t('advanced.fairness.fair') : t('advanced.fairness.unfair'),
                pValue: decimal.format(result.frequency.pValue),
              })}
            </Alert>
            <Alert severity={result.serial.isRandom ? 'success' : 'warning'}>
              {t('advanced.fairness.serialResult', {
                verdict: result.serial.isRandom ? t('advanced.fairness.random') : t('advanced.fairness.notRandom'),
                r: decimal.format(result.serial.lag1Correlation),
                pValue: decimal.format(result.serial.pValue),
              })}
            </Alert>

            <Typography variant="subtitle2" component="h3">{t('advanced.fairness.gapTitle')}</Typography>
            <ScrollTableContainer label={t('advanced.fairness.gapTitle')}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t('advanced.fairness.number')}</TableCell>
                    <TableCell align="right">{t('advanced.fairness.meanGap')}</TableCell>
                    <TableCell align="right">{t('advanced.fairness.expectedGap')}</TableCell>
                    <TableCell align="right">z-score</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {result.gaps.map((row) => (
                    <TableRow key={row.number}>
                      <TableCell>{row.number}</TableCell>
                      <TableCell align="right">{decimal.format(row.meanGap)}</TableCell>
                      <TableCell align="right">{decimal.format(row.expectedGap)}</TableCell>
                      <TableCell align="right">{decimal.format(row.zScore)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollTableContainer>

            <Typography variant="subtitle2" component="h3">{t('advanced.fairness.walkForwardTitle')}</Typography>
            <Typography variant="body2" color="text.secondary">
              {t('advanced.fairness.walkForwardSummary', {
                cuts: result.stability.totalCuts,
                advantage: result.stability.significantAdvantage,
                disadvantage: result.stability.significantDisadvantage,
                consistency: percent.format(result.stability.consistency),
              })}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('advanced.fairness.walkForwardCorrected', {
                advantage: result.stability.significantAdvantageCorrected,
                disadvantage: result.stability.significantDisadvantageCorrected,
                cuts: result.stability.totalCuts,
                alpha: percent.format(result.stability.correctedAlpha),
              })}
            </Typography>
          </>
        )}

        <Typography variant="caption" color="text.secondary">
          {t('advanced.fairness.footnote')}
        </Typography>
      </Stack>
    </SectionAccordion>
  );
}
