'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { playSpring, type SpringPlayback } from '@/lib/spring-runner';

const TRAVEL = 20;

export interface ElasticSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}

export default function ElasticSwitch({
  checked,
  onCheckedChange,
  label,
  disabled = false,
}: ElasticSwitchProps) {
  const reduced = useReducedMotion();
  const thumbRef = useRef<HTMLSpanElement>(null);
  const xRef = useRef({ value: checked ? TRAVEL : 0, velocity: 0 });
  const scaleRef = useRef({ value: 1, velocity: 0 });
  const playbacks = useRef<SpringPlayback[]>([]);

  const paint = () => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    thumb.style.setProperty('--tactile-thumb-x', `${xRef.current.value}px`);
    thumb.style.transform = `translateX(${xRef.current.value}px) scaleX(${scaleRef.current.value})`;
  };

  const stop = () => {
    playbacks.current.forEach((item) => item.cancel());
    playbacks.current = [];
  };

  useEffect(() => {
    paint();
    return stop;
  }, []);

  useEffect(() => {
    stop();
    const target = checked ? TRAVEL : 0;
    playbacks.current.push(
      playSpring({
        from: xRef.current,
        to: target,
        spatial: 'fast',
        reducedMotion: reduced,
        onUpdate: (state) => {
          xRef.current = state;
          paint();
        },
      }),
    );
    if (!reduced) {
      scaleRef.current = { value: 1.28, velocity: 0 };
      playbacks.current.push(
        playSpring({
          from: scaleRef.current,
          to: 1,
          spatial: 'fast',
          reducedMotion: false,
          onUpdate: (state) => {
            scaleRef.current = state;
            paint();
          },
        }),
      );
    } else {
      scaleRef.current = { value: 1, velocity: 0 };
      paint();
    }
    return stop;
  }, [checked, reduced]);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="tactile-switch tactile-focusable"
      onClick={() => onCheckedChange(!checked)}
    >
      <span ref={thumbRef} className="tactile-switch-thumb" />
    </button>
  );
}
