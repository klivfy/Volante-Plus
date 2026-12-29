'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import NextLink from 'next/link';
import { useTranslation } from 'react-i18next';
import { useLotteryTheme } from '@/context/LotteryThemeContext';
import { LOTTERY_LABEL_KEY } from '@/hooks/useBatchClipboard';
import { useSavedNotices } from '@/hooks/useSavedNotices';
import { formatIsoDate } from '@/lib/formatDate';
import { Lottery } from '@/types/domain';

/** Na tela inicial, só quando há resultado para conferir ou prazo acabando. */
export default function SavedNoticesBanner() {
  const { t } = useTranslation();
  const { setLottery } = useLotteryTheme();
  const notices = useSavedNotices();
  if (!notices) return null;

  const open = (lottery: Lottery, label: string) => (
    <Button component={NextLink} href="/meus-jogos" prefetch={false} color="inherit" sx={{ display: 'flex', width: 'fit-content', ml: -1, mb: -1, px: 1 }} onClick={() => setLottery(lottery)}>
      {label}
    </Button>
  );

  return (
    <>
      {notices.results.map(({ lottery, count }) => (
        <Alert key={`r-${lottery}`} severity="info">
          {t('notice.result', { count, lottery: t(LOTTERY_LABEL_KEY[lottery]) })}
          {open(lottery, t('notice.check'))}
        </Alert>
      ))}
      {notices.deadlines.map(({ lottery, contest, count, when, date }) => (
        <Alert key={`d-${lottery}`} severity="info">
          {t(`notice.deadline.${when}`, { contest, lottery: t(LOTTERY_LABEL_KEY[lottery]), date: formatIsoDate(date) })}{' '}
          {t('notice.unbet', { count })}
          {open(lottery, t('notice.view'))}
        </Alert>
      ))}
    </>
  );
}
