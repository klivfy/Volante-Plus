'use client';

import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { POPULARITY_MODELS } from '@/engine/measuredPopularity';
import { Lottery } from '@/types/domain';

type Origin = 'exact' | 'measured' | 'estimated' | 'unused';

/** O que é conta exata, medição ou estimativa na geração, e o que ficou de fora. */
export default function NumberOrigins({ lottery, historyConfirmed = false }: {
  lottery: Lottery;
  historyConfirmed?: boolean;
}) {
  const { t } = useTranslation();
  const measured = POPULARITY_MODELS[lottery] !== undefined;
  const rows: [Origin, string][] = [
    ['exact', 'origins.odds'],
    measured ? ['measured', 'origins.popularity'] : ['unused', 'origins.popularityUnmeasured'],
    ...(measured ? [['estimated', 'origins.payout'] as [Origin, string]] : []),
    historyConfirmed ? ['measured', 'origins.historyConfirmed'] : ['unused', 'origins.history'],
  ];
  return (
    <>
      <Typography variant="subtitle2" component="h4" sx={{ pt: 1 }}>{t('origins.title')}</Typography>
      <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {rows.map(([origin, text]) => (
          <Stack key={text} component="li" direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Chip size="small" variant="outlined" label={t(`origins.${origin}`)} sx={{ flexShrink: 0, minWidth: 88 }} />
            <Typography variant="body2">{t(text)}</Typography>
          </Stack>
        ))}
      </Stack>
    </>
  );
}
