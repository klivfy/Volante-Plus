'use client';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { closureCost, offeredGuarantees } from '@/engine/closureDesigner';
import { compareClosures } from '@/engine/closureSimulator';
import { ClosurePreview } from '@/hooks/useClosurePreview';
import { formatBrl } from '@/lib/formatMoney';
import { Lottery } from '@/types/domain';

export interface ClosureSimulatorProps {
  lottery: Lottery;
  /** Dezenas já marcadas: a linha desse tamanho fica em destaque. */
  poolSize: number;
  /** Garantia escolhida, a que `preview` se refere. */
  guarantee: number;
  preview: ClosurePreview;
}

/** Quanto custa cada tamanho de fechamento e cada garantia, antes de marcar as dezenas. */
export default function ClosureSimulator(props: ClosureSimulatorProps) {
  const { t } = useTranslation();
  return (
    <Accordion
      disableGutters
      elevation={0}
      square
      slotProps={{ heading: { component: 'h2' }, transition: { unmountOnExit: true } }}
      sx={{ mb: 1, bgcolor: 'transparent', '&::before': { display: 'none' } }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0 }}>
        <Typography sx={{ fontWeight: 600 }}>{t('simulator.title')}</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>
        <SimulatorTable {...props} />
      </AccordionDetails>
    </Accordion>
  );
}

function SimulatorTable({ lottery, poolSize, guarantee, preview }: ClosureSimulatorProps) {
  const { t } = useTranslation();
  const rows = compareClosures(lottery);
  const approximate = rows.some((row) => row.options.some((option) => !option.exact));
  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t('simulator.intro')}</Typography>
      <Box
        component="table"
        aria-label={t('simulator.caption')}
        data-testid="closure-simulator"
        sx={{
          width: '100%',
          borderCollapse: 'collapse',
          tableLayout: 'fixed',
          typography: 'body2',
          fontVariantNumeric: 'tabular-nums',
          '& th, & td': { px: 0.5, textAlign: 'left', verticalAlign: 'top' },
          '& th': { pt: 1 },
          '& td': { pb: 1 },
          '& tbody': { borderTop: 1, borderColor: 'divider' },
          '& tbody[aria-current]': { bgcolor: 'action.selected' },
        }}
      >
        <thead>
          <tr>
            {offeredGuarantees(lottery).map((g) => (
              <th key={g} scope="col">{t('simulator.guarantee', { t: g })}</th>
            ))}
          </tr>
        </thead>
        {rows.map((row) => {
          const current = row.poolSize === poolSize;
          // A quantidade de dezenas fica em linha própria: como coluna, espremia as garantias no celular.
          return (
            <tbody key={row.poolSize} aria-current={current || undefined}>
              <tr>
                <th scope="rowgroup" colSpan={row.options.length}>
                  {t(current ? 'simulator.poolCurrent' : 'simulator.pool', { count: row.poolSize })}
                </th>
              </tr>
              <tr>
                {row.options.map((option) => {
                  // Com as dezenas marcadas, o total da garantia escolhida já é o do lote.
                  const known = current && option.guarantee === guarantee && preview.status === 'ready';
                  const games = known ? preview.games : option.games;
                  return (
                    <td key={option.guarantee}>
                      <Box component="span" sx={{ display: 'block' }}>
                        {t(known || option.exact ? 'simulator.games' : 'simulator.gamesAbout', { count: games })}
                      </Box>
                      <Box component="span" sx={{ display: 'block' }}>{formatBrl(closureCost(games, lottery))}</Box>
                      <Box component="span" sx={{ display: 'block', color: 'text.secondary' }}>
                        {t('simulator.oneIn', { oneIn: Math.round(1 / option.probability).toLocaleString('pt-BR') })}
                      </Box>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          );
        })}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        {t('simulator.note')} {approximate && t('simulator.approximate')}
      </Typography>
    </>
  );
}
