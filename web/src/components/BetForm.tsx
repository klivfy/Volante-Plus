'use client';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { todayInBrasilia } from '@/engine/betDeadline';
import { parseBrl } from '@/lib/parseMoney';
import { BatchBet } from '@/services/db';

const amount = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface BetFormProps {
  /** Aposta já registrada, ao editar. */
  bet?: BatchBet;
  /** Concurso em aberto quando o lote foi gerado. */
  contest: number | null;
  /** Custo do lote ao preço de referência. */
  cost: number;
  /** O concurso já saiu: a pessoa pode informar quanto recebeu. */
  drawn: boolean;
  onSave: (bet: BatchBet) => void;
  onRemove: () => void;
  onCancel: () => void;
}

/** Registro do que a pessoa apostou de fato: concurso, dia, valor pago e, depois do sorteio, recebido. */
export default function BetForm({ bet, contest, cost, drawn, onSave, onRemove, onCancel }: BetFormProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const today = todayInBrasilia();
  const [values, setValues] = useState({
    contest: String(bet?.contest ?? contest ?? ''),
    date: bet?.date ?? today,
    paid: amount.format(bet?.paid ?? cost),
    received: bet?.received === undefined ? '' : amount.format(bet.received),
  });
  const [submitted, setSubmitted] = useState(false);
  const withReceived = drawn || bet?.received !== undefined;

  const contestNumber = /^\d{1,6}$/.test(values.contest.trim()) ? Number(values.contest) : 0;
  const paid = parseBrl(values.paid);
  const received = values.received.trim() === '' ? undefined : parseBrl(values.received);
  const errors = {
    contest: contestNumber < 1 ? t('bet.contestError') : null,
    date: !/^\d{4}-\d{2}-\d{2}$/.test(values.date) || values.date > today ? t('bet.dateError') : null,
    paid: paid === null || paid === 0 ? t('bet.moneyError') : null,
    received: received === null ? t('bet.moneyError') : null,
  };

  const field = (name: keyof typeof values) => ({
    size: 'small' as const,
    label: t(`bet.${name}`),
    value: values[name],
    onChange: (event: { target: { value: string } }) => setValues((now) => ({ ...now, [name]: event.target.value })),
    error: submitted && errors[name] !== null,
    helperText: submitted ? errors[name] : undefined,
    sx: { flex: '1 1 9rem' },
  });

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some((error) => error !== null) || paid === null || received === null) return;
    onSave({ contest: contestNumber, date: values.date, paid, ...(received === undefined ? {} : { received }) });
  }

  return (
    <Box component="form" noValidate aria-labelledby={titleId} onSubmit={handleSubmit} sx={{ mt: 2 }}>
      <Typography id={titleId} variant="subtitle2" component="h3">{t('bet.title')}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('bet.help')}</Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        {/* Abre a pedido da pessoa, no lugar do botão clicado: o foco vem junto. */}
        <TextField {...field('contest')} autoFocus slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        <TextField {...field('date')} type="date" slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }} />
        <TextField {...field('paid')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
        {withReceived && <TextField {...field('received')} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />}
      </Box>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 2 }}>
        <Button type="submit" variant="contained">{t('bet.save')}</Button>
        <Button onClick={onCancel}>{t('bet.cancel')}</Button>
        {bet && <Button color="error" onClick={onRemove}>{t('bet.remove')}</Button>}
      </Stack>
    </Box>
  );
}
