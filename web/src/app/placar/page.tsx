'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import LotterySelector from '@/components/LotterySelector';
import NumberBall from '@/components/NumberBall';
import { pageLottery, useLotteryTheme } from '@/context/LotteryThemeContext';
import { OFFICIALLY_CHECKED_THROUGH } from '@/engine/evidence/officialCheck';
import {
  EVIDENCE_MAX_CONTESTS,
  EVIDENCE_REGISTERED_ON,
  EVIDENCE_THRESHOLD,
} from '@/engine/evidence/preregistration';
import { buildScoreboard, Scoreboard, ScoreboardRow } from '@/engine/evidence/scoreboard';
import { useDerivedHistory } from '@/hooks/useDerivedHistory';
import { trackLotterySelection } from '@/services/analytics';
import { Lottery } from '@/types/domain';
import { formatIsoDate as formatDate } from '@/lib/formatDate';
import ScrollTableContainer from '@/components/ScrollTableContainer';

const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 });
const integer = new Intl.NumberFormat('pt-BR');

const RECENT_ROWS = 10;

const pad = (label: number): string => String(label).padStart(2, '0');

/**
 * Placar de previsões: o modelo registrado, o que saiu depois do ajuste dele e o
 * esperado ao acaso. Só leitura; não liga nem desliga nada no gerador.
 */
export default function PlacarPage() {
  const { t } = useTranslation();
  const { lottery: themeLottery, setLottery: setThemeLottery } = useLotteryTheme();
  const [lottery, setLottery] = useState<Lottery>(pageLottery(themeLottery));
  const { value: board, failed, retry } = useDerivedHistory(lottery, buildScoreboard);

  const handleLotteryChange = (newLottery: Lottery) => {
    setLottery(newLottery);
    setThemeLottery(newLottery);
    trackLotterySelection(newLottery);
  };

  return (
    <Container component="main" maxWidth="md" sx={{ py: 3, pb: 10 }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            {t('scoreboard.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('scoreboard.subtitle')}
          </Typography>
        </Box>

        <LotterySelector value={lottery} onChange={handleLotteryChange} />

        <Alert severity="info">{t('scoreboard.caveat')}</Alert>

        {failed ? (
          <Alert
            severity="error"
            action={<Button color="inherit" size="small" onClick={retry}>{t('scoreboard.retry')}</Button>}
          >
            {t('scoreboard.loadError')}
          </Alert>
        ) : board ? (
          <Board key={lottery} lottery={lottery} board={board} />
        ) : (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress aria-label={t('scoreboard.loading')} />
          </Box>
        )}
      </Stack>
    </Container>
  );
}

function Board({ lottery, board }: { lottery: Lottery; board: Scoreboard }) {
  const { t } = useTranslation();
  const { state, ticket, rows, sumRange } = board;
  const contests = rows.length;
  const total = (value: (row: ScoreboardRow) => number): number =>
    rows.reduce((sum, row) => sum + value(row), 0);
  const inside = rows.filter((row) => row.sumInRange).length;
  const last = state.lastContest;
  const statusKey =
    state.status === 'confirmed' && last !== null && last <= OFFICIALLY_CHECKED_THROUGH[lottery]
      ? 'confirmedChecked'
      : state.status;

  const hitsText = (hits: number, expectedPerContest: number) => (
    <Typography variant="body2">
      {t('scoreboard.hitsValue', { hits, contests })}
      {'. '}
      <Box component="span" sx={{ color: 'text.secondary' }}>
        {t('scoreboard.hitsChance', { expected: oneDecimal.format(expectedPerContest * contests) })}
      </Box>
    </Typography>
  );

  return (
    <>
      <Box component="section">
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
          {t('scoreboard.evidence')}
        </Typography>
        <Typography variant="h4" component="p" data-testid="scoreboard-evidence" sx={{ fontWeight: 700 }}>
          {t('scoreboard.evidenceValue', {
            evidence: decimal.format(state.evidence),
            threshold: EVIDENCE_THRESHOLD,
          })}
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {t(`scoreboard.status.${statusKey}`, {
            counted: integer.format(contests),
            max: integer.format(EVIDENCE_MAX_CONTESTS),
            last: last ?? '—',
          })}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('scoreboard.evidenceHelp', { threshold: EVIDENCE_THRESHOLD })}
        </Typography>
      </Box>

      <Box component="section">
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }} gutterBottom>
          {t('scoreboard.ticket')}
        </Typography>
        <Balls labels={ticket.numbers} />
        {contests > 0 && hitsText(total((row) => row.hits), board.expectedHits)}
        {ticket.trevos.length > 0 && (
          <>
            <Typography variant="subtitle2" component="h3" sx={{ mt: 2 }} gutterBottom>
              {t('scoreboard.ticketTrevos')}
            </Typography>
            <Balls labels={ticket.trevos} />
            {contests > 0 && hitsText(total((row) => row.trevoHits), board.expectedTrevoHits)}
          </>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('scoreboard.ticketHelp', { date: formatDate(EVIDENCE_REGISTERED_ON) })}
        </Typography>
      </Box>

      <Box component="section">
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
          {t('scoreboard.sum')}
        </Typography>
        <Typography variant="h6" component="p">
          {t('scoreboard.sumValue', { low: sumRange.low, high: sumRange.high })}
        </Typography>
        {contests > 0 && (
          <Typography variant="body2">
            {t('scoreboard.sumResult', { inside, contests, share: percent.format(inside / contests) })}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('scoreboard.sumHelp', { nominal: percent.format(sumRange.nominal) })}
        </Typography>
      </Box>

      <Contests board={board} />
    </>
  );
}

function Balls({ labels }: { labels: number[] }) {
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mb: 1 }}>
      {labels.map((label) => <NumberBall key={label} number={label} />)}
    </Stack>
  );
}

function Contests({ board }: { board: Scoreboard }) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const { rows, ticket } = board;
  const newestFirst = [...rows].reverse();
  // Na Mega-Sena, parte dos concursos contados saiu antes do registro do modelo.
  const alreadyDrawn = rows.filter((row) => row.date <= EVIDENCE_REGISTERED_ON);
  const visible = showAll ? newestFirst : newestFirst.slice(0, RECENT_ROWS);

  return (
    <Box component="section">
      <Typography variant="subtitle1" component="h2" id="placar-concursos" sx={{ fontWeight: 600 }} gutterBottom>
        {t('scoreboard.contests')}
      </Typography>
      {alreadyDrawn.length > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {t('scoreboard.alreadyDrawn', {
            first: alreadyDrawn[0].contestNumber,
            last: alreadyDrawn[alreadyDrawn.length - 1].contestNumber,
            date: formatDate(EVIDENCE_REGISTERED_ON),
          })}
        </Typography>
      )}
      {rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t('scoreboard.empty', { date: formatDate(EVIDENCE_REGISTERED_ON) })}
        </Typography>
      ) : (
        <ScrollTableContainer label={t('scoreboard.contests')}>
          <Table size="small" aria-labelledby="placar-concursos" sx={{ '& th, & td': { px: { xs: 0.75, sm: 2 } } }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: '100%' }}>{t('scoreboard.columnContest')}</TableCell>
                <TableCell align="right">{t('scoreboard.columnHits')}</TableCell>
                <TableCell align="right">{t('scoreboard.columnSum')}</TableCell>
                <TableCell align="right">{t('scoreboard.columnEvidence')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.map((row) => (
                <TableRow key={row.contestNumber} sx={{ verticalAlign: 'top' }}>
                  <TableCell component="th" scope="row">
                    <Typography variant="caption" color="text.secondary" component="p">
                      {row.contestNumber} · {formatDate(row.date)}
                    </Typography>
                    <Labels labels={row.numbers} predicted={ticket.numbers} />
                    {row.trevos.length > 0 && (
                      <Typography variant="body2" component="p">
                        {t('scoreboard.trevos')}: <Labels labels={row.trevos} predicted={ticket.trevos} />
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    {row.trevos.length > 0 ? `${row.hits} + ${row.trevoHits}` : row.hits}
                  </TableCell>
                  <TableCell align="right">
                    {row.sum}
                    {!row.sumInRange && (
                      <Typography variant="caption" color="text.secondary" component="p">
                        {t('scoreboard.outside')}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">{decimal.format(row.evidence)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollTableContainer>
      )}
      {!showAll && rows.length > RECENT_ROWS && (
        <Button onClick={() => setShowAll(true)} sx={{ mt: 1 }}>
          {t('scoreboard.showAll', { count: rows.length })}
        </Button>
      )}
    </Box>
  );
}

/** Dezenas do resultado; as que estavam na previsão saem destacadas e anunciadas. */
function Labels({ labels, predicted }: { labels: number[]; predicted: number[] }) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={{ display: 'inline-flex', flexWrap: 'wrap', columnGap: 1 }}>
      {labels.map((label) =>
        predicted.includes(label) ? (
          <Box
            key={label}
            component="strong"
            role="img"
            aria-label={t('scoreboard.hitLabel', { number: pad(label) })}
            sx={{ textDecoration: 'underline', textDecorationThickness: 2, textUnderlineOffset: 3 }}
          >
            {pad(label)}
          </Box>
        ) : (
          <span key={label}>{pad(label)}</span>
        ),
      )}
    </Box>
  );
}
