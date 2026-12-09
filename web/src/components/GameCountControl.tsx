'use client';

import TextField from '@mui/material/TextField';
import { useTranslation } from 'react-i18next';
import { MAX_GAMES, MIN_GAMES } from '../types/domain';

export interface GameCountControlProps {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label?: string;
}

const OPTIONS = Array.from({ length: MAX_GAMES - MIN_GAMES + 1 }, (_, i) => MIN_GAMES + i);

export default function GameCountControl({ value, onChange, disabled, label }: GameCountControlProps) {
  const { t } = useTranslation();
  return (
    <TextField
      select
      fullWidth
      label={label ?? t('volante.howManyGames')}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      disabled={disabled}
      slotProps={{ select: { native: true } }}
    >
      {OPTIONS.map((count) => <option key={count} value={count}>{count}</option>)}
    </TextField>
  );
}
