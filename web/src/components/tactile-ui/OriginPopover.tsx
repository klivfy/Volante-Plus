'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { EFFECTS, exitDurationMs, POPOVER_STAGGER_CAP_MS, POPOVER_STAGGER_MS } from '@/lib/motion-tokens';
import { placeAnchoredPopover } from '@/lib/tactile-physics';

export interface OriginPopoverItem {
  id: string;
  label: string;
}

export interface OriginPopoverProps {
  triggerLabel: string;
  items: readonly OriginPopoverItem[];
  onSelect?: (id: string) => void;
  children?: ReactNode;
}

export default function OriginPopover({ triggerLabel, items, onSelect }: OriginPopoverProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [origin, setOrigin] = useState('top right');
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const menuId = useId();
  const closeTimer = useRef(0);

  const close = () => {
    if (!open || closing) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      triggerRef.current?.focus();
    }, exitDurationMs(EFFECTS.default.durationMs));
  };

  const openMenu = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const placement = placeAnchoredPopover(
      { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      { width: 200, height: items.length * 44 + 16 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setOrigin(placement.transformOrigin);
    setCoords({ top: placement.top, left: placement.left });
    setClosing(false);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const dismiss = () => {
      setClosing(true);
      closeTimer.current = window.setTimeout(() => {
        setOpen(false);
        setClosing(false);
        triggerRef.current?.focus();
      }, exitDurationMs(EFFECTS.default.durationMs));
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      dismiss();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    popoverRef.current?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="tactile-btn tactile-btn-tonal tactile-focusable"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? close() : openMenu())}
      >
        {triggerLabel}
      </button>
      {open ? (
        <div
          ref={popoverRef}
          id={menuId}
          role="menu"
          className={`tactile-popover ${closing ? 'is-closing' : 'is-open'}`}
          style={{ top: coords.top, left: coords.left, transformOrigin: origin }}
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className="tactile-popover-item tactile-focusable"
              style={{
                transitionDelay: `${Math.min(index * POPOVER_STAGGER_MS, POPOVER_STAGGER_CAP_MS)}ms`,
              }}
              onClick={() => {
                onSelect?.(item.id);
                close();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
