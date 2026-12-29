'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import { lotteryRules } from '@/engine/prizeRules';
import { GeneratedGame, Lottery } from '@/types/domain';

const pad = (value: number): string => String(value).padStart(2, '0');

function Grid({ size, columns, marked, format }: {
  size: number;
  columns: number;
  marked: readonly number[];
  format: (value: number) => string;
}) {
  return (
    <Box aria-hidden sx={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: '2px' }}>
      {Array.from({ length: size }, (_, i) => i + 1).map((value) => {
        const on = marked.includes(value);
        return (
          <Box
            key={value}
            data-marked={on || undefined}
            sx={{
              aspectRatio: '1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '4px',
              // O número da grade acompanha a largura dela; a lista traz as dezenas em tamanho normal.
              fontSize: 'min(0.75rem, 5cqw)',
              fontVariantNumeric: 'tabular-nums',
              border: '1px solid',
              borderColor: on ? 'primary.main' : 'divider',
              bgcolor: on ? 'primary.main' : 'transparent',
              color: on ? 'primary.contrastText' : 'text.secondary',
              fontWeight: on ? 700 : 400,
              // Sem isto, o navegador imprime a dezena marcada sem o fundo.
              printColorAdjust: 'exact',
            }}
          >
            {format(value)}
          </Box>
        );
      })}
    </Box>
  );
}

/** Um jogo com as dezenas marcadas na grade, para passar ao volante de papel. */
export default function GameSlip({ lottery, game, title }: { lottery: Lottery; game: GeneratedGame; title: string }) {
  const { t } = useTranslation();
  const rules = lotteryRules(lottery);
  const pairs = rules.trevoUniverse > 0 ? game.trevoDuplas ?? [] : [];
  return (
    <Box sx={{ containerType: 'inline-size', breakInside: 'avoid' }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>{title}</Typography>
      <Box role="img" aria-label={t('slip.label', { numbers: game.numbers.map(pad).join(', ') })}>
        <Grid size={rules.numberUniverse} columns={10} marked={game.numbers} format={pad} />
      </Box>
      {pairs.length === 1 && (
        <Box role="img" aria-label={t('volante.trevosLabel', { numbers: pairs[0].join('-') })} sx={{ mt: 1 }}>
          <Typography variant="caption" color="text.secondary" component="p" aria-hidden>{t('scoreboard.trevos')}</Typography>
          <Grid size={rules.trevoUniverse} columns={10} marked={pairs[0]} format={String} />
        </Box>
      )}
      {/* Várias duplas são apostas diferentes: marcar todas na mesma grade mudaria o jogo. */}
      {pairs.length > 1 && (
        <Typography variant="body2" sx={{ mt: 1 }}>
          {t('volante.trevosLabel', { numbers: pairs.map((pair) => pair.join('-')).join(', ') })}
        </Typography>
      )}
    </Box>
  );
}
