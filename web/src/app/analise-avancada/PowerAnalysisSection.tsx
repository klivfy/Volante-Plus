'use client';

import { useMemo } from 'react';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { Lottery } from '@/types/domain';
import { expectedHitsFor, powerTable } from '@/engine/powerAnalysis';
import ScrollTableContainer from '@/components/ScrollTableContainer';
import { decimal, percent } from './format';
import SectionAccordion from '@/components/SectionAccordion';

/** Poder estatístico: quanto de vantagem sobre o acaso o app conseguiria detectar. */
export default function PowerAnalysisSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  const table = useMemo(() => powerTable(lottery), [lottery]);
  const sampleSizes = table[0]?.powerBySampleSize.map((row) => row.sampleSize) ?? [];

  return (
    <SectionAccordion title={t('advanced.power.title')} subtitle={t('advanced.power.subtitle')}>
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          {t('advanced.power.explanation', {
            expected: decimal.format(expectedHitsFor(lottery)),
          })}
        </Typography>
        <ScrollTableContainer label={t('advanced.power.title')}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t('advanced.power.effect')}</TableCell>
                {sampleSizes.map((n) => (
                  <TableCell key={n} align="right">
                    {n.toLocaleString('pt-BR')}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {table.map((row) => (
                <TableRow key={row.effectSize}>
                  <TableCell>+{decimal.format(row.effectSize)}</TableCell>
                  {row.powerBySampleSize.map((cell) => (
                    <TableCell key={cell.sampleSize} align="right">
                      {percent.format(cell.power)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollTableContainer>
      </Stack>
    </SectionAccordion>
  );
}
