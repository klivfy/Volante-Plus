'use client';

import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import GridOnIcon from '@mui/icons-material/GridOn';
import ListIcon from '@mui/icons-material/List';
import PrintIcon from '@mui/icons-material/PrintOutlined';
import ReceiptIcon from '@mui/icons-material/ReceiptLongOutlined';
import ShareIcon from '@mui/icons-material/Share';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { checkBatch, GameCheck } from '@/engine/batchCheck';
import { batchCost } from '@/engine/closureDesigner';
import { hasTrevos } from '@/engine/prizeRules';
import { useBatchClipboard } from '@/hooks/useBatchClipboard';
import { formatDateTime, formatIsoDate } from '@/lib/formatDate';
import { formatBrl } from '@/lib/formatMoney';
import { BatchBet, StoredBatch } from '@/services/db';
import { Draw } from '@/types/domain';
import BatchMeta from './BatchMeta';
import BatchResult from './BatchResult';
import BetForm from './BetForm';
import GameSlip from './GameSlip';
import HitNumbers from './HitNumbers';

const COLLAPSED_GAMES = 10;
const pad = (value: number): string => String(value).padStart(2, '0');

export interface SavedBatchCardProps {
  stored: StoredBatch;
  /** O concurso em aberto na geração já saiu. */
  drawn: boolean;
  /** Resultado do concurso do lote, quando está no aparelho. */
  draw: Draw | null;
  /** O concurso do lote já saiu, mas o resultado não está no aparelho. */
  resultMissing: boolean;
  /** Grava a aposta, ou a remove com `undefined`. Devolve `false` se não conseguiu. */
  onBetChange: (bet: BatchBet | undefined) => Promise<boolean>;
  onDelete: () => void;
  notify: (message: string) => void;
}

/** Lote guardado: jogos, conferência com o resultado, aposta registrada e volante para imprimir. */
export default function SavedBatchCard({ stored, drawn, draw, resultMissing, onBetChange, onDelete, notify }: SavedBatchCardProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [slips, setSlips] = useState(false);
  const [editingBet, setEditingBet] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const betButtonRef = useRef<HTMLButtonElement>(null);
  const { copyBatch, shareBatch } = useBatchClipboard(stored, notify);
  const { batch, bet } = stored;
  const date = formatDateTime(stored.createdAt);
  const check = useMemo(() => (draw ? checkBatch(batch, draw) : null), [batch, draw]);

  // Com o resultado, os jogos premiados vêm primeiro: na lista resumida eles não podem ficar escondidos.
  const order = useMemo(() => {
    const indexes = batch.games.map((_, index) => index);
    if (!check) return indexes;
    const prized = (index: number): number => (check.games[index].tiers.length > 0 ? 0 : 1);
    return indexes.sort((a, b) => prized(a) - prized(b) || a - b);
  }, [batch, check]);
  const collapsible = order.length > COLLAPSED_GAMES;
  const visible = collapsible && !expanded ? order.slice(0, COLLAPSED_GAMES) : order;

  function closeBetForm(): void {
    flushSync(() => setEditingBet(false));
    betButtonRef.current?.focus();
  }

  async function handleBet(next: BatchBet | undefined): Promise<void> {
    if (await onBetChange(next)) closeBetForm();
  }

  function handlePrint(): void {
    // O lote inteiro vai para o papel, não só os jogos à vista. As regras estão em `globals.css`.
    flushSync(() => setExpanded(true));
    const card = cardRef.current;
    if (!card) return;
    card.dataset.printing = '';
    window.addEventListener('afterprint', () => delete card.dataset.printing, { once: true });
    window.print();
  }

  return (
    <Card ref={cardRef} variant="outlined" component="article" aria-labelledby={`lote-${stored.id}`}>
      <CardContent>
        <Typography id={`lote-${stored.id}`} variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          {t('batch.lotTitle', { count: batch.games.length, cost: formatBrl(batchCost(batch)) })}
        </Typography>
        <BatchMeta stored={stored} drawn={drawn} />
        {batch.closure && (
          <Typography variant="body2" color="text.secondary">
            {t('fechamento.closureResult', { t: batch.closure.guarantee })}.{' '}
            {batch.sourcePool && t('batch.pool', { numbers: batch.sourcePool.map(pad).join(' ') })}
          </Typography>
        )}
        {bet && !editingBet && (
          <Typography variant="body2" data-testid="batch-bet">
            {t('bet.registered', { paid: formatBrl(bet.paid), contest: bet.contest, date: formatIsoDate(bet.date) })}
            {bet.received !== undefined && ` ${t('bet.receivedValue', { received: formatBrl(bet.received) })}`}
            {bet.received === undefined && check !== null && check.prizedBets > 0 && ` ${t('bet.receivedMissing')}`}
          </Typography>
        )}

        {draw && check && <BatchResult draw={draw} check={check} />}
        {(resultMissing || (!bet && stored.contest === null)) && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {t(resultMissing ? 'check.missing' : 'check.noContest')}
          </Typography>
        )}

        {editingBet && (
          <Box className="no-print">
            <BetForm
              bet={bet}
              contest={stored.contest}
              cost={batchCost(batch)}
              drawn={draw !== null}
              onSave={(next) => void handleBet(next)}
              onRemove={() => void handleBet(undefined)}
              onCancel={closeBetForm}
            />
          </Box>
        )}

        {slips ? (
          <>
            <Box
              component="ol"
              sx={{
                listStyle: 'none', m: 0, mt: 2, p: 0, display: 'grid', gap: 3,
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 15rem), 1fr))',
              }}
            >
              {visible.map((index) => (
                <li key={index}>
                  <GameSlip lottery={batch.lottery} game={batch.games[index]} title={t('volante.gameLabel', { number: pad(index + 1) })} />
                </li>
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>{t('slip.note')}</Typography>
          </>
        ) : (
          <Box component="ol" sx={{ listStyle: 'none', m: 0, mt: 2, p: 0, display: 'grid', gap: 1 }}>
            {visible.map((index) => {
              const game = batch.games[index];
              const result = check?.games[index];
              return (
                <Box component="li" key={index} sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, alignItems: 'baseline' }}>
                  <Typography component="span" variant="body2" color="text.secondary" sx={{ minWidth: '4em' }}>
                    {t('volante.gameLabel', { number: pad(index + 1) })}
                  </Typography>
                  <Typography
                    component="span"
                    sx={{ fontWeight: result ? 400 : 600, fontVariantNumeric: 'tabular-nums', wordSpacing: '0.35em' }}
                  >
                    {result ? <HitNumbers labels={game.numbers} hits={result.hits} /> : game.numbers.map(pad).join(' ')}
                  </Typography>
                  {hasTrevos(batch.lottery) && game.trevoDuplas && game.trevoDuplas.length > 0 && (
                    <Typography component="span" variant="body2">
                      {t('volante.trevosLabel', { numbers: game.trevoDuplas.map((pair) => pair.join('-')).join(', ') })}
                    </Typography>
                  )}
                  {result && <GameOutcome result={result} trevos={hasTrevos(batch.lottery)} />}
                </Box>
              );
            })}
          </Box>
        )}
        {collapsible && (
          <Button className="no-print" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)} sx={{ mt: 1, px: 1, ml: -1 }}>
            {expanded
              ? t('batch.showLess', { count: COLLAPSED_GAMES })
              : t('batch.showAll', { count: batch.games.length })}
          </Button>
        )}
      </CardContent>
      <CardActions className="no-print" sx={{ px: 1, pb: 1, flexWrap: 'wrap', '& .MuiButton-root': { px: 1, whiteSpace: 'nowrap' } }}>
        {!editingBet && (
          <Button
            ref={betButtonRef}
            startIcon={<ReceiptIcon />}
            aria-label={t(bet ? 'bet.editLabel' : 'bet.registerLabel', { date })}
            onClick={() => setEditingBet(true)}
          >
            {t(bet ? 'bet.edit' : 'bet.register')}
          </Button>
        )}
        <Button
          startIcon={slips ? <ListIcon /> : <GridOnIcon />}
          aria-label={t(slips ? 'slip.hideLabel' : 'slip.showLabel', { date })}
          onClick={() => setSlips((on) => !on)}
        >
          {t(slips ? 'slip.hide' : 'slip.show')}
        </Button>
        {slips && (
          <Button startIcon={<PrintIcon />} aria-label={t('slip.printLabel', { date })} onClick={handlePrint}>
            {t('slip.print')}
          </Button>
        )}
        <Button startIcon={<ContentCopyIcon />} aria-label={t('batch.copyLabel', { date })} onClick={() => void copyBatch()}>
          {t('batch.copy')}
        </Button>
        <Button startIcon={<ShareIcon />} aria-label={t('batch.shareLabel', { date })} onClick={() => void shareBatch()}>
          {t('batch.share')}
        </Button>
        <Button color="error" startIcon={<DeleteOutlineIcon />} aria-label={t('batch.deleteLabel', { date })} onClick={onDelete}>
          {t('batch.delete')}
        </Button>
      </CardActions>
    </Card>
  );
}

/** Acertos do jogo; se premiou, a faixa em destaque. */
function GameOutcome({ result, trevos }: { result: GameCheck; trevos: boolean }) {
  const { t } = useTranslation();
  return (
    <Typography component="span" variant="body2" color="text.secondary">
      {trevos
        ? t('check.withTrevos', {
          hits: t('check.hits', { count: result.hits.length }),
          trevos: t('check.trevoHits', { count: result.trevoHits.length }),
        })
        : t('check.score', { count: result.hits.length })}
      {result.tiers.length > 0 && (
        <Box component="strong" sx={{ color: 'text.primary' }}>
          {'. '}
          {t('check.prized', { tiers: [...new Set(result.tiers.map(({ label }) => label))].join('; ') })}
        </Box>
      )}
    </Typography>
  );
}
