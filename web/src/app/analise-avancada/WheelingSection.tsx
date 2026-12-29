'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { applyWheel, WHEEL_10_6_4 } from '@/engine/wheelingSystems';
import SectionAccordion from '@/components/SectionAccordion';

/** Wheeling system fixo C(10,6,4) aplicado às dezenas informadas pelo usuário. */
export default function WheelingSection() {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [games, setGames] = useState<number[][] | null>(null);

  function handleApply(): void {
    setError(null);
    setGames(null);
    const numbers = input
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number);

    if (numbers.some((n) => !Number.isInteger(n))) {
      setError(t('advanced.wheeling.invalidInput'));
      return;
    }
    try {
      setGames(applyWheel(WHEEL_10_6_4, numbers));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('advanced.runError'));
    }
  }

  return (
    <SectionAccordion title={t('advanced.wheeling.title')} subtitle={t('advanced.wheeling.subtitle')}>
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          {t('advanced.wheeling.explanation')}
        </Typography>
        <TextField
          label={t('advanced.wheeling.inputLabel')}
          placeholder="1, 5, 9, 12, 18, 22, 30, 41, 47, 55"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          fullWidth
        />
        <Button variant="outlined" onClick={handleApply}>
          {t('advanced.wheeling.apply')}
        </Button>

        {error && <Alert severity="error">{error}</Alert>}

        {games && (
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">
              {t('advanced.wheeling.gamesCount', { count: games.length })}
            </Typography>
            {games.map((game, index) => (
              <Typography key={index} variant="body2" sx={{ fontFamily: 'monospace' }}>
                {game.map((n) => String(n).padStart(2, '0')).join(' · ')}
              </Typography>
            ))}
          </Stack>
        )}
      </Stack>
    </SectionAccordion>
  );
}
