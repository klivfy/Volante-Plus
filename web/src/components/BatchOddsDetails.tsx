'use client';

import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { BatchOdds, concursosForNoPrize } from '../engine/batchOdds';
import { prizeTiers } from '../engine/prizeRules';
import { Lottery } from '../types/domain';

export interface BatchOddsDetailsProps {
  lottery: Lottery;
  odds: BatchOdds;
  /** O painel mostra o retorno do prêmio principal, e a conta dele é explicada aqui. */
  showsReturn: boolean;
}

/** De onde saem a chance e o custo de `BatchOddsPanel`. */
export default function BatchOddsDetails({ lottery, odds, showsReturn }: BatchOddsDetailsProps) {
  const { t } = useTranslation();
  // A faixa mais baixa é a última da lista (ordenada da mais alta para a mais baixa).
  const minimumTier = prizeTiers(lottery).slice(-1)[0];
  const dedupGain = odds.anyPrizeProbabilityRepeatedDuplas
    ? (odds.anyPrizeProbability - odds.anyPrizeProbabilityRepeatedDuplas) * 100
    : null;
  const rows: [string, string][] = [
    [t('batchOdds.expectedRow'), odds.expectedPrizedGames.toFixed(3).replace('.', ',')],
    [t('batchOdds.concursosRow'), concursosForNoPrize(odds.noPrizeProbability, 0.5).toLocaleString('pt-BR')],
  ];
  if (dedupGain !== null) {
    rows.push([t('batchOdds.dedupGainRow'), t('batchOdds.dedupGainValue', { gain: dedupGain.toFixed(2).replace('.', ',') })]);
  }

  return (
    <Stack spacing={1}>
      {rows.map(([label, value]) => (
        <Stack key={label} direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="body2" sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{value}</Typography>
        </Stack>
      ))}
      <Typography variant="body2" color="text.secondary">
        {t('batchOdds.minimumNote', { label: minimumTier.label })} {t('batchOdds.disclaimer')}
      </Typography>
      {showsReturn && (
        <Typography variant="body2" color="text.secondary">{t('batchOdds.returnNote')}</Typography>
      )}
    </Stack>
  );
}
