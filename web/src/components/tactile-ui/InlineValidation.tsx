'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export default function InlineValidation() {
  const reduced = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const errorId = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const nudge = () => {
    const node = inputRef.current;
    if (!node || reduced) return;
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

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim().length < 3) {
      setError('Use pelo menos 3 caracteres.');
      nudge();
      inputRef.current?.focus();
      return;
    }
    setError(null);
  };

  return (
    <form onSubmit={onSubmit}>
      <label htmlFor={fieldId}>Nome do lote</label>
      <input
        id={fieldId}
        ref={inputRef}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="tactile-focusable"
        onChange={(event) => setValue(event.target.value)}
        style={{
          display: 'block',
          width: '100%',
          minHeight: 44,
          marginTop: 8,
          padding: '8px 12px',
          borderRadius: 4,
          border: `1px solid ${error ? 'var(--tactile-error)' : 'var(--tactile-outline)'}`,
          background: 'transparent',
          color: 'inherit',
          font: 'inherit',
        }}
      />
      <div className="tactile-nudge-slot" aria-live="polite">
        {error ? (
          <p id={errorId} style={{ margin: '8px 0 0', color: 'var(--tactile-error)' }}>
            {error}
          </p>
        ) : null}
      </div>
      <button type="submit" className="tactile-btn tactile-focusable" style={{ marginTop: 8 }}>
        Validar
      </button>
    </form>
  );
}
