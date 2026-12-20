'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EFFECTS } from '@/lib/motion-tokens';

export interface SkeletonRevealProps {
  loading: boolean;
  minHeight: number;
  children: ReactNode;
}

export default function SkeletonReveal({ loading, minHeight, children }: SkeletonRevealProps) {
  const reduced = useReducedMotion();
  const [showSkeleton, setShowSkeleton] = useState(loading);
  const [revealed, setRevealed] = useState(!loading);

  if (loading && (!showSkeleton || revealed)) {
    setShowSkeleton(true);
    setRevealed(false);
  }

  if (!loading && !revealed) {
    setRevealed(true);
  }

  useEffect(() => {
    if (loading || !revealed) return;
    const timer = window.setTimeout(
      () => setShowSkeleton(false),
      reduced ? 0 : EFFECTS.default.durationMs,
    );
    return () => window.clearTimeout(timer);
  }, [loading, reduced, revealed]);

  return (
    <div className="tactile-skeleton" style={{ minHeight }}>
      <div
        style={{
          clipPath: revealed ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)',
          opacity: revealed ? 1 : 0,
          transition: reduced
            ? 'opacity 0.01ms'
            : `clip-path ${EFFECTS.default.durationMs}ms ${EFFECTS.default.easing}, opacity ${EFFECTS.default.durationMs}ms ${EFFECTS.default.easing}`,
        }}
      >
        {children}
      </div>
      {showSkeleton ? (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            opacity: revealed ? 0 : 1,
            transition: reduced
              ? 'opacity 0.01ms'
              : `opacity ${EFFECTS.default.durationMs}ms ${EFFECTS.default.easing}`,
          }}
        >
          <div className="tactile-skeleton-shimmer" />
        </div>
      ) : null}
    </div>
  );
}
