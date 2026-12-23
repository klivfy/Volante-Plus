'use client';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { useTranslation } from 'react-i18next';
import { PERIOD_SPANS, periodEvidence, PeriodSpan } from '@/engine/periodEvidence';
import { DrawSpace } from '@/engine/prizeRules';
import { useDerivedHistory } from '@/hooks/useDerivedHistory';
import { Draw, Lottery } from '@/types/domain';

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

// Funções estáveis: `useDerivedHistory` recalcula quando a função muda.
const DERIVE: Record<DrawSpace, (lottery: Lottery, draws: readonly Draw[]) => ReturnType<typeof periodEvidence>> = {
  numbers: (lottery, draws) => periodEvidence(lottery, draws, 'numbers'),
  trevos: (lottery, draws) => periodEvidence(lottery, draws, 'trevos'),
};

const years = ({ firstDate, lastDate }: PeriodSpan): string => {
  const [first, last] = [firstDate.slice(0, 4), lastDate.slice(0, 4)];
  return first === last ? first : `${first} a ${last}`;
};

/**
 * Compara períodos do histórico. Descreve o passado, com desconto pela
 * quantidade de comparações, e não decide nada no gerador. Some quando não há
 * dado suficiente ou quando a leitura falha: o veredito principal não depende
 * desta parte.
 */
export default function PeriodEvidenceSection({ lottery, space }: { lottery: Lottery; space: DrawSpace }) {
  const { t } = useTranslation();
  const { value: evidence } = useDerivedHistory(lottery, DERIVE[space]);
  if (!evidence) return null;
  const { strongest, periods, significant } = evidence;
  const k = (key: string): string => `evidence.periods.${key}${space === 'trevos' ? '_trevo' : ''}`;

  return (
    <Box component="section" data-testid="period-evidence" sx={{ mt: 2 }}>
      <Typography variant="subtitle2" component="h3" gutterBottom>
        {t('evidence.periods.title')}
      </Typography>
      {significant ? (
        <Alert severity="warning">
          {t(k('flagged'), {
            first: strongest.firstContest,
            last: strongest.lastContest,
            years: years(strongest),
            spans: PERIOD_SPANS,
            // Para cima: o texto diz "no máximo".
            chance: percent.format(Math.ceil(evidence.correctedPValue * 1000) / 1000),
          })}
        </Alert>
      ) : (
        <Typography variant="body2">{t('evidence.periods.compatible', { spans: PERIOD_SPANS })}</Typography>
      )}
      {lottery === Lottery.MEGA_SENA && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {t('evidence.periods.lead')}{' '}
          <Link component={NextLink} href="/placar">{t('evidence.periods.leadLink')}</Link>
        </Typography>
      )}
      <Accordion
        disableGutters
        elevation={0}
        square
        sx={{ bgcolor: 'transparent', '&::before': { display: 'none' } }}
        slotProps={{ heading: { component: 'h4' } }}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {t('evidence.periods.details')}
          </Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 0, pt: 0 }}>
          <Typography variant="body2" color="text.secondary">
            {t(k('method'), { expected: evidence.expectedStatistic })}
          </Typography>
          <Table size="small" aria-label={t('evidence.periods.table')} sx={{ mt: 1, '& th, & td': { px: { xs: 0.75, sm: 2 } } }}>
            <TableHead>
              <TableRow>
                <TableCell>{t('evidence.periods.contests')}</TableCell>
                <TableCell>{t('evidence.periods.years')}</TableCell>
                <TableCell align="right">{t('evidence.periods.deviation')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {periods.map((period) => (
                <TableRow key={period.firstContest}>
                  <TableCell component="th" scope="row">{period.firstContest} a {period.lastContest}</TableCell>
                  <TableCell>{years(period)}</TableCell>
                  <TableCell align="right">{integer.format(period.statistic)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
}
