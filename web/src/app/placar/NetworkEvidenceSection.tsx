'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { evaluateNetwork, NETWORK_MODELS, NETWORK_PUBLISHED_ON } from '@/engine/evidence/networkEvidence';
import { OFFICIALLY_CHECKED_THROUGH } from '@/engine/evidence/officialCheck';
import { EVIDENCE_MAX_CONTESTS, EVIDENCE_THRESHOLD } from '@/engine/evidence/preregistration';
import { EvidenceState } from '@/engine/evidence/prospectiveEvidence';
import { useDerivedHistory } from '@/hooks/useDerivedHistory';
import { formatIsoDate } from '@/lib/formatDate';
import { Draw, Lottery } from '@/types/domain';

const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('pt-BR');

const derive = (lottery: Lottery, draws: readonly Draw[]): EvidenceState | null => evaluateNetwork(lottery, draws);

/**
 * Contagem da rede neural das dezenas (`docs/estudos/rede-dezenas/`), só no programa do Windows.
 * Mostra a evidência, nunca as dezenas que a rede prefere: isso seria um palpite.
 */
export default function NetworkEvidenceSection({ lottery }: { lottery: Lottery }) {
  const { t } = useTranslation();
  const model = NETWORK_MODELS[lottery];
  const { value: state } = useDerivedHistory(lottery, derive);

  return (
    <Box component="section" data-testid="network-evidence">
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
        {t('scoreboard.network.title')}
      </Typography>
      {!model && <Typography variant="body2">{t('scoreboard.network.unavailable')}</Typography>}
      {model && state && (
        <>
          <Typography variant="h6" component="p">
            {t('scoreboard.evidence')}: {t('scoreboard.evidenceValue', {
              evidence: decimal.format(state.evidence),
              threshold: EVIDENCE_THRESHOLD,
            })}
          </Typography>
          <Typography variant="body2">{statusText(lottery, state)}</Typography>
        </>
      )}
      {model && (
        <>
          <Typography variant="body2" sx={{ mt: 1 }}>
            {t('scoreboard.network.about', {
              date: formatIsoDate(NETWORK_PUBLISHED_ON),
              contest: integer.format(model.lastContest),
            })}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {t('scoreboard.network.help')}
          </Typography>
        </>
      )}
    </Box>
  );

  function statusText(current: Lottery, { status, contests, lastContest }: EvidenceState): string {
    if (status === 'interrupted') return t('scoreboard.network.interrupted');
    if (status === 'counting' && contests === 0) {
      return t('scoreboard.empty', { date: formatIsoDate(NETWORK_PUBLISHED_ON) });
    }
    const checked = status === 'confirmed' && lastContest !== null &&
      lastContest <= OFFICIALLY_CHECKED_THROUGH[current];
    return t(`scoreboard.status.${checked ? 'confirmedChecked' : status}`, {
      counted: integer.format(contests),
      max: integer.format(EVIDENCE_MAX_CONTESTS),
      last: lastContest ?? '—',
    });
  }
}
