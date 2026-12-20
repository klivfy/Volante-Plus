'use client';

import { useEffect, useId, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { liquidWavePath } from '@/lib/tactile-physics';
import { playSpring, type SpringPlayback } from '@/lib/spring-runner';

export interface LiquidHeartProps {
  liked: boolean;
  onLikedChange: (liked: boolean) => void;
  label?: string;
}

const HEART =
  'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

export default function LiquidHeart({
  liked,
  onLikedChange,
  label = 'Favoritar',
}: LiquidHeartProps) {
  const reduced = useReducedMotion();
  const clipId = useId();
  const waveRef = useRef<SVGPathElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const fillRef = useRef({ value: liked ? 1 : 0, velocity: 0 });
  const scaleRef = useRef({ value: 1, velocity: 0 });
  const frameRef = useRef(0);
  const playbacks = useRef<SpringPlayback[]>([]);
  const phaseRef = useRef(0);

  const paintWave = (fill: number, amplitude: number) => {
    if (!waveRef.current) return;
    waveRef.current.setAttribute('d', liquidWavePath(24, 24, fill, phaseRef.current, amplitude));
  };

  const stop = () => {
    playbacks.current.forEach((item) => item.cancel());
    playbacks.current = [];
    cancelAnimationFrame(frameRef.current);
  };

  useEffect(() => {
    paintWave(liked ? 1 : 0, 0);
    return stop;
  }, [liked]);

  useEffect(() => {
    stop();
    playbacks.current.push(
      playSpring({
        from: fillRef.current,
        to: liked ? 1 : 0,
        spatial: 'expressive',
        reducedMotion: reduced,
        onUpdate: (state) => {
          fillRef.current = state;
          paintWave(state.value, reduced ? 0 : 1.4 * (1 - state.value));
        },
      }),
    );

    if (!reduced) {
      const bounce = [0.88, 1.08, 1];
      let index = 0;
      const runBounce = () => {
        if (index >= bounce.length) return;
        const target = bounce[index];
        index += 1;
        playbacks.current.push(
          playSpring({
            from: scaleRef.current,
            to: target,
            spatial: 'fast',
            reducedMotion: false,
            onUpdate: (state) => {
              scaleRef.current = state;
              if (svgRef.current) {
                svgRef.current.style.transform = `scale(${state.value})`;
              }
            },
            onSettle: runBounce,
          }),
        );
      };
      runBounce();

      const start = performance.now();
      const wave = (now: number) => {
        const elapsed = (now - start) / 1000;
        const damp = Math.max(0, 1.6 * Math.exp(-elapsed * 3.2));
        phaseRef.current += 0.18;
        paintWave(fillRef.current.value, damp);
        if (damp > 0.04) frameRef.current = requestAnimationFrame(wave);
        else paintWave(fillRef.current.value, 0);
      };
      frameRef.current = requestAnimationFrame(wave);
    }

    return stop;
  }, [liked, reduced]);

  return (
    <button
      type="button"
      className="tactile-heart tactile-focusable"
      aria-pressed={liked}
      aria-label={label}
      onClick={() => onLikedChange(!liked)}
    >
      <svg ref={svgRef} viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <path d={HEART} />
          </clipPath>
        </defs>
        <path d={HEART} fill="none" stroke="var(--tactile-error)" strokeWidth="1.4" />
        <g clipPath={`url(#${clipId})`}>
          <path ref={waveRef} fill="var(--tactile-error)" />
        </g>
      </svg>
    </button>
  );
}
