'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { rubberBand, sheetShouldClose } from '@/lib/tactile-physics';
import { playSpring, type SpringPlayback } from '@/lib/spring-runner';

export interface RubberSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}

export default function RubberSheet({ open, onOpenChange, title, children }: RubberSheetProps) {
  const reduced = useReducedMotion();
  const sheetRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef({ value: 0, velocity: 0 });
  const startY = useRef(0);
  const lastY = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  const dragging = useRef(false);
  const playback = useRef<SpringPlayback | null>(null);
  const entered = useRef(false);
  const [mounted, setMounted] = useState(open);

  if (open && !mounted) {
    setMounted(true);
  }

  const paint = (y: number) => {
    if (sheetRef.current) sheetRef.current.style.transform = `translateY(${Math.max(0, y)}px)`;
  };

  useEffect(() => {
    playback.current?.cancel();
    if (!mounted) {
      entered.current = false;
      return;
    }
    const height = sheetRef.current?.offsetHeight ?? 320;
    if (!entered.current) {
      offsetRef.current = { value: height, velocity: 0 };
      paint(height);
      entered.current = true;
    }
    playback.current = playSpring({
      from: offsetRef.current,
      to: open ? 0 : height,
      spatial: 'slow',
      reducedMotion: reduced,
      onUpdate: (state) => {
        offsetRef.current = state;
        paint(state.value);
      },
      onSettle: () => {
        if (!open) setMounted(false);
      },
    });
    return () => playback.current?.cancel();
  }, [open, mounted, reduced]);

  if (!mounted) return null;

  return (
    <>
      <div
        className={`tactile-sheet-scrim ${open ? 'is-open' : ''}`}
        onClick={() => onOpenChange(false)}
      />
      <div
        ref={sheetRef}
        className={`tactile-sheet ${open ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('button, a, input, textarea')) return;
          dragging.current = true;
          startY.current = event.clientY;
          lastY.current = event.clientY;
          lastT.current = event.timeStamp;
          playback.current?.cancel();
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!dragging.current) return;
          const raw = event.clientY - startY.current;
          const height = event.currentTarget.offsetHeight;
          const next = raw >= 0 ? raw : rubberBand(raw, height);
          const dt = event.timeStamp - lastT.current;
          velocity.current = dt > 0 ? ((event.clientY - lastY.current) / dt) * 1000 : 0;
          lastY.current = event.clientY;
          lastT.current = event.timeStamp;
          offsetRef.current = { value: next, velocity: 0 };
          paint(next);
        }}
        onPointerUp={() => {
          if (!dragging.current) return;
          dragging.current = false;
          const height = sheetRef.current?.offsetHeight ?? 320;
          if (sheetShouldClose(offsetRef.current.value, height, velocity.current)) {
            onOpenChange(false);
            return;
          }
          playback.current = playSpring({
            from: offsetRef.current,
            to: 0,
            spatial: 'slow',
            reducedMotion: reduced,
            onUpdate: (state) => {
              offsetRef.current = state;
              paint(state.value);
            },
          });
        }}
      >
        <div style={{ padding: 16 }}>
          <div
            aria-hidden="true"
            style={{
              width: 40,
              height: 4,
              borderRadius: 9999,
              background: 'var(--tactile-outline)',
              margin: '0 auto 12px',
            }}
          />
          <h2 style={{ marginTop: 0 }}>{title}</h2>
          {children}
          <button type="button" className="tactile-btn tactile-focusable" onClick={() => onOpenChange(false)}>
            Fechar gaveta
          </button>
        </div>
      </div>
    </>
  );
}
