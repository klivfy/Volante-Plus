'use client';

import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';

/** Aviso dos cálculos longos: rodam em segundo plano, mas param se a tela for fechada. */
export default function RunningHint() {
  const { t } = useTranslation();
  return (
    <Typography variant="body2" color="text.secondary" role="status">
      {t('advanced.runningHint')}
    </Typography>
  );
}
