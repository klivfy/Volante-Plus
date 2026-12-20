'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { HOLD_CANCEL_MS, HOLD_CONFIRM_MS } from '@/lib/motion-tokens';
import { holdProgress } from '@/lib/tactile-physics';

export interface HoldToConfirmProps {
  label: string;
  confirmLabel?: string;
  durationMs?: number;
  tone?: 'default' | 'error';
  onConfirm: () => void;
}

export default function HoldToConfirm({
  label,
  confirmLabel = 'Confirmado',
  durationMs = HOLD_CONFIRM_MS,
  tone = 'default',
  onConfirm,
}: HoldToConfirmProps) {
  const reduced = useReducedMotion();
  const fillRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef(0);
  const startRef = useRef(0);
  const holdingRef = useRef(false);
  const [status, setStatus] = useState('Segure para confirmar');
  const [done, setDone] = useState(false);

  const setFill = (progress: number, animateCancel: boolean) => {
    const fill = fillRef.current;
    if (!fill) return;
    fill.style.transition = animateCancel
      ? `transform ${HOLD_CANCEL_MS}ms cubic-bezier(0.4, 0, 1, 1)`
      : 'none';
    fill.style.transform = `scaleX(${progress})`;
  };

  const stopHold = (completed: boolean) => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    cancelAnimationFrame(frameRef.current);
    if (completed) {
      setFill(1, false);
      setDone(true);
      setStatus(confirmLabel);
      onConfirm();
      return;
    }
    setFill(0, !reduced);
    setStatus('Cancelado. Segure novamente para confirmar');
  };

  const tick = (now: number) => {
    if (!holdingRef.current) return;
    const progress = holdProgress(now - startRef.current, durationMs);
    setFill(progress, false);
    setStatus(`Segurando ${Math.round(progress * 100)}%`);
    if (progress >= 1) {
      stopHold(true);
      return;
    }
    frameRef.current = requestAnimationFrame(tick);
  };

  const startHold = () => {
    if (done || holdingRef.current) return;
    holdingRef.current = true;
    startRef.current = performance.now();
    setStatus('Segurando 0%');
    frameRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => cancelAnimationFrame(frameRef.current);
  }, []);

  return (
    <div>
      <button
        type="button"
        className={`tactile-btn tactile-hold tactile-focusable ${tone === 'error' ? 'tactile-hold-error' : 'tactile-btn-outlined'}`}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          startHold();
        }}
        onPointerUp={() => stopHold(false)}
        onPointerLeave={() => stopHold(false)}
        onPointerCancel={() => stopHold(false)}
        onKeyDown={(event) => {
          if (event.repeat) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            startHold();
          }
        }}
        onKeyUp={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            stopHold(false);
          }
        }}
      >
        <span ref={fillRef} className="tactile-hold-fill" />
        <span className="tactile-hold-label">{done ? confirmLabel : label}</span>
      </button>
      <p aria-live="polite" className="tactile-muted" style={{ margin: '8px 0 0', color: 'var(--tactile-muted)' }}>
        {status}
      </p>
    </div>
  );
}
