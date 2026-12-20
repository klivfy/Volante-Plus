'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { parabolaPoint } from '@/lib/tactile-physics';

const ITEMS = [
  { id: 'a', label: 'Jogo A' },
  { id: 'b', label: 'Jogo B' },
];

export default function GravityDrop() {
  const reduced = useReducedMotion();
  const [placed, setPlaced] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [hot, setHot] = useState(false);
  const targetRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef(0);

  useEffect(() => () => {
    cancelAnimationFrame(frameRef.current);
    flyRef.current?.remove();
  }, []);

  const fly = (from: DOMRect, label: string, id: string) => {
    const target = targetRef.current;
    if (!target) return;
    const to = target.getBoundingClientRect();
    if (reduced) {
      setPlaced((current) => (current.includes(id) ? current : [...current, id]));
      return;
    }
    const clone = document.createElement('div');
    clone.textContent = label;
    clone.style.cssText =
      'position:fixed;z-index:50;padding:8px 12px;border-radius:9999px;background:var(--tactile-primary);color:var(--tactile-on-primary);pointer-events:none;';
    document.body.appendChild(clone);
    flyRef.current = clone;
    const start = { x: from.left, y: from.top };
    const end = { x: to.left + 16, y: to.top + 16 };
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / 380);
      const point = parabolaPoint(start, end, t);
      clone.style.transform = `translate(${point.x}px, ${point.y}px)`;
      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick);
        return;
      }
      clone.remove();
      flyRef.current = null;
      setPlaced((current) => (current.includes(id) ? current : [...current, id]));
      target.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }],
        { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    };
    frameRef.current = requestAnimationFrame(tick);
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            draggable
            className="tactile-btn tactile-btn-tonal tactile-focusable"
            aria-pressed={selected === item.id}
            onClick={() => setSelected(item.id)}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', item.id);
              event.dataTransfer.effectAllowed = 'move';
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div
        ref={targetRef}
        className={`tactile-drop-target ${hot ? 'is-hot' : ''}`}
        tabIndex={0}
        role="button"
        aria-label="Zona de destino. Selecione um jogo e pressione Enter para soltar."
        onDragOver={(event) => {
          event.preventDefault();
          setHot(true);
        }}
        onDragLeave={() => setHot(false)}
        onDrop={(event) => {
          event.preventDefault();
          setHot(false);
          const id = event.dataTransfer.getData('text/plain');
          const item = ITEMS.find((entry) => entry.id === id);
          if (!item) return;
          fly(new DOMRect(event.clientX, event.clientY, 0, 0), item.label, item.id);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          const item = ITEMS.find((entry) => entry.id === selected);
          const source = document.activeElement;
          if (!item || !targetRef.current) return;
          const from =
            source instanceof HTMLElement
              ? source.getBoundingClientRect()
              : targetRef.current.getBoundingClientRect();
          fly(from, item.label, item.id);
        }}
      >
        {placed.length === 0 ? 'Solte aqui' : `Recebidos: ${placed.join(', ')}`}
      </div>
    </div>
  );
}
