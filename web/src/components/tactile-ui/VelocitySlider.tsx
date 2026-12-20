'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { sliderTiltDeg } from '@/lib/tactile-physics';
import { playSpring, type SpringPlayback } from '@/lib/spring-runner';

export interface VelocitySliderProps {
  min?: number;
  max?: number;
  value: number;
  onChange: (value: number) => void;
  label: string;
}

export default function VelocitySlider({
  min = 0,
  max = 100,
  value,
  onChange,
  label,
}: VelocitySliderProps) {
  const reduced = useReducedMotion();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const lastX = useRef(0);
  const lastT = useRef(0);
  const tiltRef = useRef({ value: 0, velocity: 0 });
  const playback = useRef<SpringPlayback | null>(null);
  const [tilt, setTilt] = useState(0);

  const paint = (deg: number) => {
    setTilt(deg);
    if (tooltipRef.current) {
      tooltipRef.current.style.transform = `translateX(-50%) rotate(${deg}deg)`;
    }
  };

  useEffect(() => () => playback.current?.cancel(), []);

  const percent = ((value - min) / (max - min)) * 100;

  return (
    <div className="tactile-slider-wrap">
      <div
        ref={tooltipRef}
        className="tactile-slider-tooltip"
        style={{ left: `${percent}%` }}
        aria-hidden="true"
      >
        {value}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        aria-valuetext={String(value)}
        className="tactile-focusable"
        style={{ width: '100%', accentColor: 'var(--tactile-primary)' }}
        onPointerDown={(event) => {
          lastX.current = event.clientX;
          lastT.current = event.timeStamp;
        }}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerMove={(event) => {
          if (reduced || event.buttons === 0) return;
          const dt = event.timeStamp - lastT.current;
          const next = sliderTiltDeg(event.clientX - lastX.current, dt);
          lastX.current = event.clientX;
          lastT.current = event.timeStamp;
          playback.current?.cancel();
          tiltRef.current = { value: next, velocity: 0 };
          paint(next);
        }}
        onPointerUp={() => {
          playback.current?.cancel();
          playback.current = playSpring({
            from: tiltRef.current,
            to: 0,
            spatial: 'expressive',
            reducedMotion: reduced,
            onUpdate: (state) => {
              tiltRef.current = state;
              paint(state.value);
            },
          });
        }}
      />
      <span className="tactile-sr-only">{`${label}: ${value}`}</span>
      <span className="tactile-sr-only">{tilt === 0 ? '' : `inclinação ${tilt.toFixed(0)}`}</span>
    </div>
  );
}
