'use client';

import { useEffect, useRef, useState } from 'react';


export type MorphStatus = 'idle' | 'loading' | 'success' | 'error';

export interface MorphButtonProps {
  idleLabel: string;
  onRun: () => Promise<void>;
}

export default function MorphButton({ idleLabel, onRun }: MorphButtonProps) {
  const [status, setStatus] = useState<MorphStatus>('idle');
  const [percent, setPercent] = useState(0);
  const [checkDrawn, setCheckDrawn] = useState(false);
  const busyRef = useRef(false);
  const timerRef = useRef<number>(0);
  const resetRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      window.clearInterval(timerRef.current);
      window.clearTimeout(resetRef.current);
    };
  }, []);

  const run = async () => {
    if (busyRef.current || status === 'loading') return;
    busyRef.current = true;
    setStatus('loading');
    setPercent(0);
    timerRef.current = window.setInterval(() => {
      setPercent((current) => Math.min(current + 8, 92));
    }, 80);
    try {
      await onRun();
      window.clearInterval(timerRef.current);
      setPercent(100);
      setStatus('success');
      setCheckDrawn(false);
      window.requestAnimationFrame(() => setCheckDrawn(true));
    } catch {
      window.clearInterval(timerRef.current);
      setStatus('error');
    } finally {
      busyRef.current = false;
      resetRef.current = window.setTimeout(() => {
        setStatus('idle');
        setPercent(0);
        setCheckDrawn(false);
      }, 1400);
    }
  };

  const label =
    status === 'loading'
      ? `${percent}%`
      : status === 'success'
        ? 'Concluído'
        : status === 'error'
          ? 'Falhou'
          : idleLabel;

  return (
    <button
      type="button"
      className="tactile-btn tactile-morph tactile-focusable"
      aria-busy={status === 'loading'}
      disabled={status === 'loading'}
      onClick={() => {
        void run();
      }}
    >
      <span className="tactile-morph-slot">
        {status === 'success' ? (
          <svg className={`tactile-check ${checkDrawn ? 'is-drawn' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5 10 17.5 19 7.5" />
          </svg>
        ) : null}
        {label}
      </span>
    </button>
  );
}
