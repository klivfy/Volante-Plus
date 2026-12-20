import {
  SPATIAL,
  SpatialName,
  SpringState,
  springSettled,
  stepSpring,
} from './motion-tokens';

export interface SpringPlayback {
  cancel: () => void;
}

/**
 * Integra a mola em rAF a partir do estado atual. Retarget cancela o
 * loop anterior e continua da posição/velocidade vigentes.
 */
export function playSpring(options: {
  from: SpringState;
  to: number;
  spatial: SpatialName;
  reducedMotion: boolean;
  onUpdate: (state: SpringState) => void;
  onSettle?: (state: SpringState) => void;
}): SpringPlayback {
  const { from, to, spatial, reducedMotion, onUpdate, onSettle } = options;

  if (reducedMotion) {
    const settled = { value: to, velocity: 0 };
    onUpdate(settled);
    onSettle?.(settled);
    return { cancel: () => undefined };
  }

  let state = { ...from };
  let frame = 0;
  let last = performance.now();
  let cancelled = false;
  const spring = SPATIAL[spatial];

  const tick = (now: number) => {
    if (cancelled) return;
    const dt = (now - last) / 1000;
    last = now;
    state = stepSpring(state, to, spring, dt);
    onUpdate(state);
    if (springSettled(state, to, 0.08)) {
      state = { value: to, velocity: 0 };
      onUpdate(state);
      onSettle?.(state);
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  frame = requestAnimationFrame(tick);

  return {
    cancel: () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    },
  };
}
