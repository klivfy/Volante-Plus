'use client';

import { useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EFFECTS, SPATIAL } from '@/lib/motion-tokens';

export interface SharedCard {
  id: string;
  title: string;
  body: string;
}

export default function SharedElementCard({ cards }: { cards: readonly SharedCard[] }) {
  const reduced = useReducedMotion();
  const [openId, setOpenId] = useState<string | null>(null);
  const [bodyVisible, setBodyVisible] = useState(false);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const detailRef = useRef<HTMLDivElement>(null);
  const open = cards.find((card) => card.id === openId) ?? null;

  const openCard = (id: string) => {
    const source = cardRefs.current[id];
    setOpenId(id);
    setBodyVisible(false);
    window.requestAnimationFrame(() => {
      const detail = detailRef.current;
      if (!source || !detail) {
        setBodyVisible(true);
        return;
      }
      if (reduced) {
        setBodyVisible(true);
        return;
      }
      const from = source.getBoundingClientRect();
      const to = detail.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      const sx = from.width / to.width;
      const sy = from.height / to.height;
      const animation = detail.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 1 },
          { transform: 'translate(0, 0) scale(1, 1)', opacity: 1 },
        ],
        { duration: SPATIAL.slow.durationMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      );
      const revealAt = window.setTimeout(() => setBodyVisible(true), SPATIAL.slow.durationMs * 0.5);
      animation.onfinish = () => {
        window.clearTimeout(revealAt);
        setBodyVisible(true);
      };
    });
  };

  return (
    <div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            ref={(node) => {
              cardRefs.current[card.id] = node;
            }}
            className="tactile-card tactile-focusable"
            style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }}
            onClick={() => openCard(card.id)}
          >
            <strong>{card.title}</strong>
          </button>
        ))}
      </div>
      {open ? (
        <div
          ref={detailRef}
          className="tactile-card"
          role="dialog"
          aria-label={open.title}
          style={{ marginTop: 12, transformOrigin: 'top left' }}
        >
          <h3 style={{ marginTop: 0 }}>{open.title}</h3>
          <p
            style={{
              opacity: bodyVisible ? 1 : 0,
              transition: `opacity ${EFFECTS.default.durationMs}ms ${EFFECTS.default.easing}`,
            }}
          >
            {open.body}
          </p>
          <button type="button" className="tactile-btn tactile-btn-outlined tactile-focusable" onClick={() => setOpenId(null)}>
            Fechar
          </button>
        </div>
      ) : null}
    </div>
  );
}
