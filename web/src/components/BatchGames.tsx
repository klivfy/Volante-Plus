'use client';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PayoutAssessment } from '@/engine/payoutShare';
import { GameBatch, GeneratedGame } from '@/types/domain';
import GameCard from './GameCard';

/** Acima disto a lista abre resumida: um fechamento pode passar de 300 jogos. */
const COLLAPSED_GAMES = 10;

export interface BatchGamesProps {
  batch: GameBatch;
  /** Nome da lista para leitor de tela. */
  label: string;
  onCopy: (game: GeneratedGame) => void;
  onShare: (game: GeneratedGame) => void;
  payouts?: readonly PayoutAssessment[];
}

export default function BatchGames({ batch, label, onCopy, onShare, payouts }: BatchGamesProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const firstHiddenRef = useRef<HTMLDivElement>(null);
  const collapsible = batch.games.length > COLLAPSED_GAMES;
  const games = collapsible && !expanded ? batch.games.slice(0, COLLAPSED_GAMES) : batch.games;

  // O botão desce para depois do último jogo: o foco fica no primeiro que apareceu.
  useEffect(() => {
    if (expanded) firstHiddenRef.current?.focus({ preventScroll: true });
  }, [expanded]);

  return (
    <Box>
      <Grid container spacing={2} role="list" aria-label={label}>
        {games.map((game, index) => (
          <Grid
            key={index}
            role="listitem"
            size={{ xs: 12, sm: 6, md: 4 }}
            {...(index === COLLAPSED_GAMES ? { ref: firstHiddenRef, tabIndex: -1 } : {})}
          >
            <GameCard
              lottery={batch.lottery}
              game={game}
              index={index + 1}
              onCopy={onCopy}
              onShare={onShare}
              payout={payouts?.[index]}
            />
          </Grid>
        ))}
      </Grid>
      {collapsible && (
        <Button
          fullWidth
          variant="outlined"
          size="large"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          sx={{ mt: 2 }}
        >
          {expanded
            ? t('batch.showLess', { count: COLLAPSED_GAMES })
            : t('batch.showAll', { count: batch.games.length })}
        </Button>
      )}
    </Box>
  );
}
