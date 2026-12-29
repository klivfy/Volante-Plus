'use client';

import WarningIcon from '@mui/icons-material/WarningAmber';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { todayInBrasilia } from '@/engine/betDeadline';
import { monthlySpending, RegisteredBet, SpendingTotal, totalSpending } from '@/engine/spending';
import { formatBrl } from '@/lib/formatMoney';
import { parseBrl } from '@/lib/parseMoney';

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const amount = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface SpendingSectionProps {
  /** Apostas registradas em todas as modalidades. */
  bets: readonly RegisteredBet[];
  limit: number | null;
  /** Grava o limite, ou o remove com `null`. Devolve `false` se não conseguiu. */
  onLimitChange: (limit: number | null) => Promise<boolean>;
}

/** Quanto a pessoa registrou de apostas no mês e desde o início, com limite mensal opcional. */
export default function SpendingSection({ bets, limit, onLimitChange }: SpendingSectionProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const month = todayInBrasilia().slice(0, 7);
  const now = monthlySpending(bets, month);
  const all = totalSpending(bets);
  const over = limit !== null && now.paid > limit;

  return (
    <Box component="section" aria-labelledby="gasto" className="no-print">
      <Typography id="gasto" variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>{t('spending.title')}</Typography>
      {bets.length === 0 ? (
        <Typography variant="body2" color="text.secondary">{t('spending.empty')}</Typography>
      ) : (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 6, rowGap: 2, mt: 1 }}>
          <Total title={t('spending.month', { month: monthName.format(new Date(`${month}-01T00:00:00Z`)) })} total={now} testId="gasto-mes" />
          <Total title={t('spending.all')} total={all} testId="gasto-total" />
        </Box>
      )}

      {limit !== null && !editing && (
        <Box sx={{ mt: 2, maxWidth: '56ch' }}>
          <LinearProgress
            variant="determinate"
            color={over ? 'warning' : 'primary'}
            value={Math.min(100, (now.paid / limit) * 100)}
            aria-label={t('spending.limitLabel')}
            aria-valuetext={t('spending.limitUse', { paid: formatBrl(now.paid), limit: formatBrl(limit) })}
            sx={{ height: 8, borderRadius: 4 }}
          />
          <Typography variant="body2" sx={{ mt: 0.5, display: 'flex', gap: 1, alignItems: 'center' }} role={over ? 'alert' : undefined}>
            {over && <WarningIcon fontSize="small" color="warning" />}
            {over
              ? t('spending.limitOver', { excess: formatBrl(now.paid - limit), limit: formatBrl(limit) })
              : t('spending.limitUse', { paid: formatBrl(now.paid), limit: formatBrl(limit) })}
          </Typography>
        </Box>
      )}

      {editing ? (
        <LimitForm
          limit={limit}
          onCancel={() => setEditing(false)}
          onSave={async (next) => {
            if (await onLimitChange(next)) setEditing(false);
          }}
        />
      ) : (
        <Button onClick={() => setEditing(true)} sx={{ mt: 1, px: 1, ml: -1 }}>
          {t(limit === null ? 'spending.setLimit' : 'spending.changeLimit')}
        </Button>
      )}
      {bets.length > 0 && (
        <Typography variant="caption" color="text.secondary" component="p">{t('spending.note')}</Typography>
      )}
    </Box>
  );
}

function Total({ title, total, testId }: { title: string; total: SpendingTotal; testId: string }) {
  const { t } = useTranslation();
  const rows = [
    [t('spending.paid'), formatBrl(total.paid)],
    [t('spending.received'), formatBrl(total.received)],
    [t('spending.balance'), formatBrl(total.balance)],
  ];
  return (
    <Box data-testid={testId} sx={{ flex: '0 1 15rem' }}>
      <Typography variant="subtitle2" component="h3">{title}</Typography>
      <Box component="dl" sx={{ m: 0, mt: 0.5 }}>
        {rows.map(([label, value], index) => (
          <Box
            key={label}
            sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 3, justifyContent: 'space-between', fontWeight: index === 2 ? 600 : 400 }}
          >
            <Typography component="dt" variant="body2" sx={{ fontWeight: 'inherit' }}>{label}</Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 'inherit', fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function LimitForm({ limit, onSave, onCancel }: {
  limit: number | null;
  onSave: (limit: number | null) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(limit === null ? '' : amount.format(limit));
  const [submitted, setSubmitted] = useState(false);
  const value = parseBrl(text);
  const invalid = value === null || value === 0;

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    setSubmitted(true);
    if (!invalid) void onSave(value);
  }

  return (
    <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'flex-start', mt: 2 }}>
      <TextField
        autoFocus
        size="small"
        label={t('spending.limitLabel')}
        value={text}
        onChange={(event) => setText(event.target.value)}
        error={submitted && invalid}
        helperText={submitted && invalid ? t('bet.moneyError') : t('spending.limitHelp')}
        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
        sx={{ flex: '0 1 20rem' }}
      />
      <Button type="submit" variant="contained">{t('spending.saveLimit')}</Button>
      <Button onClick={onCancel}>{t('bet.cancel')}</Button>
      {limit !== null && <Button color="error" onClick={() => void onSave(null)}>{t('spending.removeLimit')}</Button>}
    </Box>
  );
}
