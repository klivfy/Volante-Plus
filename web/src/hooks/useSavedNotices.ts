'use client';

import { useEffect, useState } from 'react';
import { reportDbError } from '../services/errorReporter';
import { getSavedNotices, SavedNotices } from '../services/savedNotices';
import { HISTORY_UPDATED_EVENT } from '../services/syncService';

/** Resultado novo e prazo acabando nos lotes guardados. Atualiza quando chega concurso novo. */
export function useSavedNotices(): SavedNotices | null {
  const [notices, setNotices] = useState<SavedNotices | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = (): void => {
      getSavedNotices()
        .then((next) => {
          if (!cancelled) setNotices(next);
        })
        .catch((error: unknown) =>
          reportDbError(error instanceof Error ? error : new Error(String(error)), {
            table: 'savedBatches',
            operation: 'notices',
          }));
    };
    load();
    window.addEventListener(HISTORY_UPDATED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(HISTORY_UPDATED_EVENT, load);
    };
  }, []);
  return notices;
}
