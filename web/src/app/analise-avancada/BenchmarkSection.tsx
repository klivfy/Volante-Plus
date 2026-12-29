'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import GameCountControl from '@/components/GameCountControl';
import { getDraws } from '@/services/db';
import { Lottery, MIN_GAMES } from '@/types/domain';
import { useAdvancedWorker } from '@/hooks/useAdvancedWorker';
import ScrollTableContainer from '@/components/ScrollTableContainer';
import { MIN_HISTORY, decimal, percent } from './format';
import SectionAccordion from '@/components/SectionAccordion';

/** Benchmark de estratégias com correção de múltiplas comparações. */
export default function BenchmarkSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  const [gamesPerContest, setGamesPerContest] = useState(MIN_GAMES);
  const { loading, result, error, run } = useAdvancedWorker('benchmark', `${lottery}|${gamesPerContest}`);

  const start = (): void =>
    run(async () => {
      const draws = await getDraws(lottery);
      if (draws.length < MIN_HISTORY) throw new Error(t('advanced.benchmark.notEnoughData'));
      return { lottery, draws, gamesPerContest };
    });

  return (
    <SectionAccordion title={t('advanced.benchmark.title')} subtitle={t('advanced.benchmark.subtitle')}>
      <Stack spacing={2}>
        <GameCountControl
          label={t('backtesting.gamesPerContest')}
          value={gamesPerContest}
          onChange={setGamesPerContest}
          disabled={loading}
        />
        <Button
          variant="outlined"
          onClick={start}
          disabled={loading}
          startIcon={loading ? <CircularProgress size={16} aria-hidden /> : undefined}
        >
          {loading ? t('advanced.running') : t('advanced.benchmark.run')}
        </Button>

        {error && <Alert severity="error">{error}</Alert>}

        {result && (
          <ScrollTableContainer label={t('advanced.benchmark.title')}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{t('advanced.benchmark.strategy')}</TableCell>
                  <TableCell align="right">{t('advanced.benchmark.meanHits')}</TableCell>
                  <TableCell align="right">{t('advanced.benchmark.prizeRate')}</TableCell>
                  <TableCell align="right">{t('advanced.benchmark.pValue')}</TableCell>
                  <TableCell align="right">{t('advanced.benchmark.bonferroni')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.results.map((row, index) => (
                  <TableRow key={row.strategy}>
                    <TableCell>
                      <Typography variant="body2">{row.strategy}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {row.description}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {decimal.format(row.meanHits)}{' '}
                      <Typography component="span" variant="caption" color="text.secondary">
                        ({decimal.format(row.expectedMeanHits)})
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {percent.format(row.prizeRate)}
                      <Typography variant="caption" component="p" color="text.secondary">
                        {t('advanced.benchmark.distinctBets', { distinct: row.distinctBets, bets: row.totalBets })}
                      </Typography>
                      <Typography variant="caption" component="p" color="text.secondary">
                        {t('advanced.benchmark.prizedContests', { observed: row.prizedContests, reference: row.referencePrizedContests })}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{decimal.format(row.pValue)}</TableCell>
                    <TableCell align="right">
                      {result.bonferroni[index].significant ? (
                        <Chip size="small" color="warning" label={t('advanced.benchmark.significant')} />
                      ) : (
                        <Chip size="small" variant="outlined" label={t('advanced.benchmark.notSignificant')} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollTableContainer>
        )}

        <Typography variant="caption" color="text.secondary">
          {t('advanced.benchmark.footnote')}
        </Typography>
      </Stack>
    </SectionAccordion>
  );
}
