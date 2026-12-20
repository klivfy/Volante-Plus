'use client';

import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { playSpring, type SpringPlayback } from '@/lib/spring-runner';

export interface SlidingTab {
  id: string;
  label: string;
}

export interface SlidingTabsProps {
  tabs: readonly SlidingTab[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
}

export default function SlidingTabs({ tabs, value, onChange, ariaLabel }: SlidingTabsProps) {
  const reduced = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const leftRef = useRef({ value: 0, velocity: 0 });
  const widthRef = useRef({ value: 0, velocity: 0 });
  const playbacks = useRef<SpringPlayback[]>([]);
  const reactId = useId();
  const readyRef = useRef(false);

  const paint = () => {
    const pill = pillRef.current;
    if (!pill) return;
    const width = Math.max(widthRef.current.value, 1);
    pill.style.transform = `translateX(${leftRef.current.value}px) scaleX(${width / 100})`;
    pill.style.width = '100px';
  };

  const measure = (id: string) => {
    const list = listRef.current;
    if (!list) return null;
    const tab = list.querySelector<HTMLElement>(`[data-tab-id="${id}"]`);
    if (!tab) return null;
    return { left: tab.offsetLeft, width: tab.offsetWidth };
  };

  const stop = () => {
    playbacks.current.forEach((item) => item.cancel());
    playbacks.current = [];
  };

  useEffect(() => {
    const box = measure(value);
    if (!box) return;
    if (!readyRef.current) {
      leftRef.current = { value: box.left, velocity: 0 };
      widthRef.current = { value: box.width, velocity: 0 };
      paint();
      readyRef.current = true;
      listRef.current?.classList.add('is-ready');
      return;
    }
    stop();
    const goingRight = box.left >= leftRef.current.value;
    playbacks.current.push(
      playSpring({
        from: goingRight ? widthRef.current : leftRef.current,
        to: goingRight ? box.width : box.left,
        spatial: 'default',
        reducedMotion: reduced,
        onUpdate: (state) => {
          if (goingRight) widthRef.current = state;
          else leftRef.current = state;
          paint();
        },
      }),
      playSpring({
        from: goingRight ? leftRef.current : widthRef.current,
        to: goingRight ? box.left : box.width,
        spatial: 'default',
        reducedMotion: reduced,
        onUpdate: (state) => {
          if (goingRight) leftRef.current = state;
          else widthRef.current = state;
          paint();
        },
      }),
    );
    return stop;
  }, [value, reduced, tabs]);

  useEffect(() => {
    const onResize = () => {
      const box = measure(value);
      if (!box) return;
      leftRef.current = { value: box.left, velocity: 0 };
      widthRef.current = { value: box.width, velocity: 0 };
      paint();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      stop();
    };
  }, [value]);

  const move = (delta: number) => {
    const index = tabs.findIndex((tab) => tab.id === value);
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    onChange(next.id);
    listRef.current?.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      onChange(tabs[0].id);
    } else if (event.key === 'End') {
      event.preventDefault();
      onChange(tabs[tabs.length - 1].id);
    }
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className="tactile-tabs"
      onKeyDown={onKeyDown}
    >
      <span ref={pillRef} className="tactile-tab-pill" aria-hidden="true" />
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${reactId}-${tab.id}`}
            data-tab-id={tab.id}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="tactile-tab tactile-focusable"
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
