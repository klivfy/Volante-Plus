'use client';

import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import NotificationsOffIcon from '@mui/icons-material/NotificationsOff';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { reportUserError } from '@/services/errorReporter';
import { getPermission, requestPermission } from '@/services/pushService';
import { areAlertsEnabled, setAlertsEnabled } from '@/services/savedNotices';

type State = 'on' | 'off' | 'denied' | 'unsupported';

/**
 * Liga os avisos de prazo e de resultado dos lotes guardados. São notificações
 * locais: não passam por servidor e só chegam com o app aberto.
 */
export default function SavedAlertsControl({ notify }: { notify: (message: string) => void }) {
  const { t } = useTranslation();
  const [state, setState] = useState<State>('unsupported');

  useEffect(() => {
    let cancelled = false;
    void areAlertsEnabled()
      .catch(() => false)
      .then((enabled) => {
        if (cancelled) return;
        const permission = getPermission();
        setState(permission === 'unsupported' || permission === 'denied' ? permission : enabled ? 'on' : 'off');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(): Promise<void> {
    try {
      if (state === 'on') {
        await setAlertsEnabled(false);
        setState('off');
        return;
      }
      const permission = await requestPermission();
      if (permission === 'granted') {
        await setAlertsEnabled(true);
        setState('on');
        notify(t('alerts.enabled'));
      } else if (permission === 'denied') {
        setState('denied');
      }
    } catch (error) {
      reportUserError(error instanceof Error ? error : new Error('Saved alerts toggle failed'), {
        tags: { context: 'saved-alerts', operation: 'toggle' },
      });
      notify(t('alerts.error'));
    }
  }

  // Sem suporte não há o que ligar; o aviso dentro do app continua.
  if (state === 'unsupported') return null;
  return (
    <Box className="no-print">
      {state !== 'denied' && (
        <Button
          variant={state === 'on' ? 'text' : 'outlined'}
          startIcon={state === 'on' ? <NotificationsOffIcon /> : <NotificationsActiveIcon />}
          onClick={() => void toggle()}
        >
          {t(state === 'on' ? 'alerts.disable' : 'alerts.enable')}
        </Button>
      )}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
        {t(state === 'denied' ? 'alerts.denied' : 'alerts.help')}
      </Typography>
    </Box>
  );
}
