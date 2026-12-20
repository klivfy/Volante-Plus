'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useFinePointer, useReducedMotion } from '@/hooks/useReducedMotion';
import { MAGNETIC_PARALLAX } from '@/lib/motion-tokens';
import { magneticOffset } from '@/lib/tactile-physics';
import { playSpring, type SpringPlayback } from '@/lib/spring-runner';

export interface MagneticButtonProps {
  children: ReactNode;
  onClick?: () => void;
}

export default function MagneticButton({ children, onClick }: MagneticButtonProps) {
  const reduced = useReducedMotion();
  const fine = useFinePointer();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const xRef = useRef({ value: 0, velocity: 0 });
  const yRef = useRef({ value: 0, velocity: 0 });
  const playbacks = useRef<SpringPlayback[]>([]);

  const paint = () => {
    const button = buttonRef.current;
    const label = labelRef.current;
    if (!button || !label) return;
    button.style.transform = `translate(${xRef.current.value}px, ${yRef.current.value}px)`;
    label.style.transform = `translate(${xRef.current.value * MAGNETIC_PARALLAX}px, ${yRef.current.value * MAGNETIC_PARALLAX}px)`;
  };

  const stop = () => {
    playbacks.current.forEach((item) => item.cancel());
    playbacks.current = [];
  };

  const settleHome = () => {
    stop();
    playbacks.current.push(
      playSpring({
        from: xRef.current,
        to: 0,
        spatial: 'expressive',
        reducedMotion: reduced,
        onUpdate: (state) => {
          xRef.current = state;
          paint();
        },
      }),
      playSpring({
        from: yRef.current,
        to: 0,
        spatial: 'expressive',
        reducedMotion: reduced,
        onUpdate: (state) => {
          yRef.current = state;
          paint();
        },
      }),
    );
  };

  useEffect(() => () => stop(), []);

  const magneticEnabled = fine && !reduced;

  return (
    <button
      ref={buttonRef}
      type="button"
      className="tactile-btn tactile-focusable"
      onClick={onClick}
      onPointerMove={(event) => {
        if (!magneticEnabled || event.pointerType !== 'mouse') return;
        const rect = event.currentTarget.getBoundingClientRect();
        stop();
        xRef.current = {
          value: magneticOffset(event.clientX, rect.left + rect.width / 2),
          velocity: 0,
        };
        yRef.current = {
          value: magneticOffset(event.clientY, rect.top + rect.height / 2),
          velocity: 0,
        };
        paint();
      }}
      onPointerLeave={() => {
        if (!magneticEnabled) return;
        settleHome();
      }}
    >
      <span ref={labelRef} className="tactile-magnetic-label">
        {children}
      </span>
    </button>
  );
}
