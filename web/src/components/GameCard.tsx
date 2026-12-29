'use client';

import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ShareIcon from '@mui/icons-material/Share';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import NumberBall from './NumberBall';
import { hasTrevos } from '../engine/prizeRules';
import { PayoutAssessment, isBetterThanAverage, payoutSummary } from '../engine/payoutShare';
import { GeneratedGame, Lottery } from '../types/domain';

export interface GameCardProps {
  lottery: Lottery;
  game: GeneratedGame;
  /** 1-based, só para o rótulo ("Jogo 01"). */
  index: number;
  onCopy: (game: GeneratedGame) => void;
  onShare: (game: GeneratedGame) => void;
  /** Medida de rateio deste jogo — ver `payoutShare.ts`. Ausente sem apostas informadas. */
  payout?: PayoutAssessment;
}

/**
 * Card de um jogo gerado: dezenas, trevos (se houver) e ações de copiar/compartilhar.
 *
 * `memo`: a grade pode ter dezenas de cards; com handlers estáveis (`useCallback`
 * em `page.tsx`) e payout memoizado, digitar no campo de apostas ou abrir o toast
 * não re-renderiza nenhum card.
 */
function GameCard({ lottery, game, index, onCopy, onShare, payout }: GameCardProps) {
  const { t } = useTranslation();
  const showsTrevos = hasTrevos(lottery) && (game.trevoDuplas?.length ?? 0) > 0;

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent sx={{ '&:last-child': { pb: 2 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mt: -1, mr: -1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
            {t('volante.gameLabel', { number: String(index).padStart(2, '0') })}
          </Typography>
          <IconButton aria-label={t('volante.copyGame')} onClick={() => onCopy(game)}>
            <ContentCopyIcon fontSize="small" />
          </IconButton>
          <IconButton aria-label={t('volante.shareGame')} onClick={() => onShare(game)}>
            <ShareIcon fontSize="small" />
          </IconButton>
        </Box>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
          {game.numbers.map((number) => (
            <NumberBall key={number} number={number} />
          ))}
        </Stack>
        {showsTrevos && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 1.5 }}>
            {game.trevoDuplas!.map((dupla) => (
              <Chip
                key={dupla.join('-')}
                size="small"
                color="secondary"
                label={t('volante.trevosLabel', { numbers: dupla.join('-') })}
              />
            ))}
          </Stack>
        )}
        {payout && (
          <Typography
            variant="caption"
            color={isBetterThanAverage(payout) ? 'primary.main' : 'text.secondary'}
            sx={{ display: 'block', mt: 1.5 }}
          >
            {payoutSummary(payout)}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

export default memo(GameCard);
