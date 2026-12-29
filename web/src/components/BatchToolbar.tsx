'use client';

import BookmarkAddIcon from '@mui/icons-material/BookmarkAdd';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ShareIcon from '@mui/icons-material/Share';
import UndoIcon from '@mui/icons-material/Undo';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import NextLink from 'next/link';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isBatchSaved, requestDurableStorage, saveBatch } from '@/services/batches';
import { StoredBatch } from '@/services/db';
import { reportDbError } from '@/services/errorReporter';

/** O link entra no lugar do botão clicado e recebe o foco dele. O React ignora `autoFocus` em link. */
const focusOnMount = (link: HTMLAnchorElement | null) => link?.focus();

export interface BatchToolbarProps {
  stored: StoredBatch;
  onCopy: () => void;
  onShare: () => void;
  /** Ausente quando não há lote anterior nesta visita. */
  onUndo?: () => void;
  notify: (message: string) => void;
}

/** Ações do lote em tela: guardar, copiar tudo e voltar ao lote que ele substituiu. */
export default function BatchToolbar({ stored, onCopy, onShare, onUndo, notify }: BatchToolbarProps) {
  const { t } = useTranslation();
  const { id } = stored;
  const [saved, setSaved] = useState<{ id: string; byClick: boolean } | null>(null);
  const isSaved = saved?.id === id;

  useEffect(() => {
    let cancelled = false;
    isBatchSaved(id)
      .then((found) => {
        if (!cancelled && found) setSaved((now) => (now?.id === id ? now : { id, byClick: false }));
      })
      // Sem conseguir ler, o botão de guardar continua: repetir não duplica.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleSave(): Promise<void> {
    try {
      await saveBatch(stored);
    } catch (error) {
      reportDbError(error instanceof Error ? error : new Error(String(error)), {
        table: 'savedBatches',
        operation: 'save',
        tags: { lottery: stored.lottery.toString() },
      });
      notify(t('batch.saveError'));
      return;
    }
    setSaved({ id, byClick: true });
    notify(t('batch.saved'));
    void requestDurableStorage();
  }

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {isSaved ? (
        <Button component={NextLink} ref={saved.byClick ? focusOnMount : undefined} href="/meus-jogos" prefetch={false} variant="outlined">
          {t('batch.viewSaved')}
        </Button>
      ) : (
        <Button variant="outlined" startIcon={<BookmarkAddIcon />} onClick={() => void handleSave()}>
          {t('batch.save')}
        </Button>
      )}
      <Button variant="text" startIcon={<ContentCopyIcon />} onClick={onCopy}>
        {t('batch.copy')}
      </Button>
      <Button variant="text" startIcon={<ShareIcon />} onClick={onShare}>
        {t('batch.share')}
      </Button>
      {onUndo && (
        <Button variant="text" startIcon={<UndoIcon />} onClick={onUndo}>
          {t('batch.undo')}
        </Button>
      )}
    </Stack>
  );
}
