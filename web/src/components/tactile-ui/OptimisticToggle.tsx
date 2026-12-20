'use client';

import { useRef, useState } from 'react';
import ElasticSwitch from './ElasticSwitch';

export interface OptimisticToggleProps {
  label: string;
  persist: (next: boolean) => Promise<void>;
}

export default function OptimisticToggle({ label, persist }: OptimisticToggleProps) {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snapshot = useRef(false);
  const nodeRef = useRef<HTMLDivElement>(null);

  const nudge = () => {
    const node = nodeRef.current;
    if (!node) return;
    node.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-6px)' },
        { transform: 'translateX(5px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  };

  const apply = async (next: boolean) => {
    snapshot.current = checked;
    setChecked(next);
    setError(null);
    try {
      await persist(next);
    } catch {
      setChecked(snapshot.current);
      setError('Não foi possível salvar. Tente de novo.');
      nudge();
    }
  };

  return (
    <div ref={nodeRef} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <ElasticSwitch checked={checked} onCheckedChange={(next) => void apply(next)} label={label} />
      <span>{label}</span>
      {error ? (
        <button
          type="button"
          className="tactile-btn tactile-btn-outlined tactile-focusable"
          onClick={() => void apply(!snapshot.current)}
        >
          Tentar novamente
        </button>
      ) : null}
      {error ? (
        <p role="status" style={{ margin: 0, color: 'var(--tactile-error)' }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
