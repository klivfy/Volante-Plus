'use client';

import { useEffect, useRef, useState } from 'react';
import { placeAnchoredPopover } from '@/lib/tactile-physics';

export default function AnchoredPopover() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState({ top: 0, left: 0, transformOrigin: 'top right' });

  const reposition = () => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover) return;
    const rect = trigger.getBoundingClientRect();
    const box = popover.getBoundingClientRect();
    const placement = placeAnchoredPopover(
      { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      { width: box.width || 220, height: box.height || 96 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setStyle({
      top: placement.top,
      left: placement.left,
      transformOrigin: placement.transformOrigin,
    });
  };

  useEffect(() => {
    if (!open) return;
    reposition();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
      <button
        ref={triggerRef}
        type="button"
        className="tactile-btn tactile-btn-outlined tactile-focusable"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Âncora
      </button>
      {open ? (
        <div
          ref={popoverRef}
          className="tactile-popover is-open"
          role="dialog"
          aria-label="Painel ancorado"
          style={{
            top: style.top,
            left: style.left,
            transformOrigin: style.transformOrigin,
            position: 'fixed',
          }}
        >
          O painel inverte o lado e o `transform-origin` quando a viewport aperta.
        </div>
      ) : null}
    </div>
  );
}
