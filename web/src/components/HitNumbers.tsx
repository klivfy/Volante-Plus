'use client';

import Box from '@mui/material/Box';
import { useTranslation } from 'react-i18next';

const pad = (label: number): string => String(label).padStart(2, '0');

/** Dezenas em linha; as que estão em `hits` saem sublinhadas, em negrito e anunciadas. */
export default function HitNumbers({ labels, hits }: { labels: readonly number[]; hits: readonly number[] }) {
  const { t } = useTranslation();
  return (
    <Box component="span" sx={{ display: 'inline-flex', flexWrap: 'wrap', columnGap: 1, fontVariantNumeric: 'tabular-nums' }}>
      {labels.map((label) =>
        hits.includes(label) ? (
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
