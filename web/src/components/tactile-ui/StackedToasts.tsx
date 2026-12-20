'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface ToastItem {
  id: number;
  text: string;
}

const MAX_VISIBLE = 3;
const LIFE_MS = 4200;

export default function StackedToasts() {
  const reduced = useReducedMotion();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [expanded, setExpanded] = useState(false);
  const nextId = useRef(1);
  const timers = useRef<Map<number, number>>(new Map());
  const paused = useRef(false);

  const dismiss = (id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
  };

  const schedule = (id: number) => {
    const timer = window.setTimeout(() => {
      if (paused.current) {
        schedule(id);
        return;
      }
      dismiss(id);
    }, LIFE_MS);
    timers.current.set(id, timer);
  };

  const push = () => {
    const id = nextId.current;
    nextId.current += 1;
    setToasts((current) => [...current, { id, text: `Aviso ${id}` }].slice(-6));
    schedule(id);
  };

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => window.clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const visible = toasts.slice(-MAX_VISIBLE);

  return (
    <div>
      <button type="button" className="tactile-btn tactile-focusable" onClick={push}>
        Empilhar aviso
      </button>
      <div
        className="tactile-toast-stack"
        onMouseEnter={() => {
          paused.current = true;
          setExpanded(true);
        }}
        onMouseLeave={() => {
          paused.current = false;
          setExpanded(false);
        }}
        onFocus={() => {
          paused.current = true;
          setExpanded(true);
        }}
        onBlur={() => {
          paused.current = false;
          setExpanded(false);
        }}
      >
        {visible.map((toast, index) => {
          const depth = visible.length - 1 - index;
          const translateY = expanded ? -depth * 64 : -depth * 10;
          const scale = expanded || reduced ? 1 : 1 - depth * 0.04;
          return (
            <div
              key={toast.id}
              className="tactile-toast"
              role="status"
              style={{
                bottom: 0,
                transform: `translateY(${translateY}px) scale(${scale})`,
                transition: reduced
                  ? 'none'
                  : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                zIndex: index,
              }}
              onPointerDown={(event) => {
                const startX = event.clientX;
                const node = event.currentTarget;
                const move = (moveEvent: PointerEvent) => {
                  const dx = moveEvent.clientX - startX;
                  node.style.transform = `translate(${dx}px, ${translateY}px)`;
                };
                const up = (upEvent: PointerEvent) => {
                  window.removeEventListener('pointermove', move);
                  window.removeEventListener('pointerup', up);
                  if (Math.abs(upEvent.clientX - startX) > 72) dismiss(toast.id);
                  else node.style.transform = `translateY(${translateY}px) scale(${scale})`;
                };
                window.addEventListener('pointermove', move);
                window.addEventListener('pointerup', up);
              }}
            >
              {toast.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
