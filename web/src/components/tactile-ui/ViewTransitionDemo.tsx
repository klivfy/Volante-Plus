'use client';

import { useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export default function ViewTransitionDemo() {
  const reduced = useReducedMotion();
  const [pane, setPane] = useState<'lista' | 'detalhe'>('lista');

  const swap = () => {
    const next = pane === 'lista' ? 'detalhe' : 'lista';
    const doc = document as Document & {
      startViewTransition?: (update: () => void) => { finished: Promise<void> };
    };
    if (!reduced && typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(() => setPane(next));
      return;
    }
    setPane(next);
  };

  return (
    <div>
      <div className="tactile-reading-bar" aria-hidden="true" />
      <button type="button" className="tactile-btn tactile-focusable" onClick={swap}>
        Alternar visão
      </button>
      <div className="tactile-card tactile-reveal" style={{ marginTop: 12, viewTransitionName: 'tactile-pane' }}>
        {pane === 'lista' ? 'Lista de concursos recentes.' : 'Detalhe do concurso selecionado.'}
      </div>
    </div>
  );
}
