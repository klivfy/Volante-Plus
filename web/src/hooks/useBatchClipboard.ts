'use client';

import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { batchFraming, formatBatchExport } from '../engine/batchExport';
import { formatGameExport } from '../engine/exportFraming';
import { StoredBatch } from '../services/db';
import { GeneratedGame, Lottery } from '../types/domain';

export const LOTTERY_LABEL_KEY: Record<Lottery, string> = {
  [Lottery.MEGA_SENA]: 'lottery.megaSena',
  [Lottery.MAIS_MILIONARIA]: 'lottery.maisMilionaria',
  [Lottery.QUINA]: 'lottery.quina',
};

/**
 * Copiar e compartilhar jogos de um lote, sempre com a ressalva no texto.
 * A conferência do lote roda no clique, não na abertura da tela.
 * Funções estáveis enquanto o lote não muda, para o `memo` dos cartões valer.
 */
export function useBatchClipboard(stored: StoredBatch | null, notify: (message: string) => void) {
  const { t } = useTranslation();

  const copyText = useCallback(
    async (text: string, done: string, failed: string): Promise<void> => {
      try {
        await navigator.clipboard.writeText(text);
        notify(done);
      } catch {
        notify(failed);
      }
    },
    [notify],
  );

  const copyGame = useCallback(
    async (game: GeneratedGame): Promise<void> => {
      if (!stored) return;
      await copyText(
        formatGameExport(stored.lottery, game, batchFraming(stored)),
        t('volante.copiedToClipboard'),
        t('volante.copyError'),
      );
    },
    [copyText, stored, t],
  );

  const shareGame = useCallback(
    async (game: GeneratedGame): Promise<void> => {
      if (!stored) return;
      if (!navigator.share) {
        await copyGame(game);
        return;
      }
      try {
        await navigator.share({
          title: t('volante.shareTitle'),
          text: formatGameExport(stored.lottery, game, batchFraming(stored)),
        });
      } catch {
        // Usuário cancelou o compartilhamento: não é um erro a relatar.
      }
    },
    [copyGame, stored, t],
  );

  const copyBatch = useCallback(async (): Promise<void> => {
    if (!stored) return;
    const count = stored.batch.games.length;
    const title = t('batch.exportTitle', { count, lottery: t(LOTTERY_LABEL_KEY[stored.lottery]) });
    await copyText(
      formatBatchExport(title, stored.batch, batchFraming(stored)),
      t('batch.copied', { count }),
      t('batch.copyError'),
    );
  }, [copyText, stored, t]);

  return { copyGame, shareGame, copyBatch };
}
