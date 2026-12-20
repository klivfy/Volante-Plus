'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { splitTickerDigits } from '@/lib/tactile-physics';
import { playSpring } from '@/lib/spring-runner';

export interface RollingTickerProps {
  value: number;
  label: string;
}

export default function RollingTicker({ value, label }: RollingTickerProps) {
  const reduced = useReducedMotion();
  const { sign, digits } = splitTickerDigits(value);
  const digitKey = digits.join(',');
  const strips = useRef<Array<HTMLSpanElement | null>>([]);
  const states = useRef<Array<{ value: number; velocity: number }>>([]);

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    digits.forEach((digit, index) => {
      const strip = strips.current[index];
      if (!strip) return;
      if (!states.current[index]) states.current[index] = { value: digit, velocity: 0 };
      const playback = playSpring({
        from: states.current[index],
        to: digit,
        spatial: 'default',
        reducedMotion: reduced,
        onUpdate: (state) => {
          states.current[index] = state;
          strip.style.transform = `translateY(${-state.value * 1.4}em)`;
        },
      });
      cleanups.push(() => playback.cancel());
    });
    return () => cleanups.forEach((cancel) => cancel());
  }, [digitKey, digits, reduced]);

  return (
    <div>
      <span className="tactile-sr-only">{`${label}: ${value}`}</span>
      <span className="tactile-ticker" aria-hidden="true">
        {sign ? <span>{sign}</span> : null}
        {digits.map((digit, index) => (
          <span key={`${digits.length}-${index}`} className="tactile-ticker-col">
            <span
              className="tactile-ticker-strip"
              ref={(node) => {
                strips.current[index] = node;
              }}
              style={{ transform: `translateY(${-digit * 1.4}em)` }}
            >
              {Array.from({ length: 10 }, (_, n) => (
                <span key={n} className="tactile-ticker-digit">
                  {n}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </div>
  );
}
