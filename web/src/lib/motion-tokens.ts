/**
 * Tokens canônicos de física da interface tátil.
 *
 * Spatial: x, y, scale, rotate e morfismo. Overshoot controlado
 * (dampingRatio entre 0,68 e 0,90).
 * Effects: opacity, cor e elevação. Criticamente amortecidos
 * (dampingRatio = 1), sem bounce.
 *
 * Toda constante de mola vive aqui. Componentes só consomem os tokens.
 */

export type SpatialName = 'fast' | 'default' | 'slow' | 'expressive';
export type EffectsName = 'fast' | 'default' | 'slow';

export interface SpatialSpring {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  /** Duração de assentamento aproximada, em milissegundos. */
  readonly durationMs: number;
}

export interface EffectsCurve {
  readonly durationMs: number;
  readonly easing: string;
}

export const SPATIAL: Record<SpatialName, SpatialSpring> = {
  fast: { stiffness: 500, damping: 38, mass: 1, durationMs: 180 },
  default: { stiffness: 380, damping: 32, mass: 1, durationMs: 260 },
  slow: { stiffness: 220, damping: 26, mass: 1, durationMs: 380 },
  expressive: { stiffness: 320, damping: 24, mass: 1, durationMs: 340 },
};

/** Entradas: ease-out forte. Nunca ease-in. */
export const EFFECTS_EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** Saídas: 20–30% mais curtas que a entrada correspondente. */
export const EFFECTS_EASE_IN_EXIT = 'cubic-bezier(0.4, 0, 1, 1)';

export const EFFECTS: Record<EffectsName, EffectsCurve> = {
  fast: { durationMs: 120, easing: EFFECTS_EASE_OUT },
  default: { durationMs: 200, easing: EFFECTS_EASE_OUT },
  slow: { durationMs: 300, easing: EFFECTS_EASE_OUT },
};

export const HOLD_CONFIRM_MS = 1100;
export const HOLD_CANCEL_MS = 220;
export const MAGNETIC_FACTOR = 0.2;
export const MAGNETIC_MAX_PX = 12;
export const MAGNETIC_PARALLAX = 0.5;
export const SLIDER_TILT_MAX_DEG = 22;
export const POPOVER_ENTER_SCALE = 0.92;
export const POPOVER_EXIT_SCALE = 0.96;
export const POPOVER_STAGGER_MS = 20;
export const POPOVER_STAGGER_CAP_MS = 100;
export const SHEET_CLOSE_RATIO = 0.35;
export const SHEET_CLOSE_VELOCITY = 500;
export const STREAM_FOLLOW_PX = 48;
export const TOUCH_TARGET_PX = 44;

export function dampingRatio(spring: SpatialSpring): number {
  return spring.damping / (2 * Math.sqrt(spring.stiffness * spring.mass));
}

export function exitDurationMs(enterMs: number): number {
  return Math.round(enterMs * 0.75);
}

/**
 * Amostra a resposta ao degrau de uma mola subamortecida e devolve uma
 * curva `linear()` para CSS. Valores podem passar de 1 (overshoot espacial).
 */
export function spatialLinear(name: SpatialName, samples = 28): string {
  const spring = SPATIAL[name];
  const durationSec = spring.durationMs / 1000;
  const points: string[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * durationSec;
    const value = springStepResponse(spring, t);
    points.push(value.toFixed(4));
  }
  points[0] = '0';
  points[points.length - 1] = '1';
  return `linear(${points.join(', ')})`;
}

export function effectsTransition(
  name: EffectsName,
  properties: readonly string[],
): string {
  const curve = EFFECTS[name];
  return properties
    .map((property) => `${property} ${curve.durationMs}ms ${curve.easing}`)
    .join(', ');
}

export function spatialCssTransition(
  name: SpatialName,
  properties: readonly string[],
): string {
  const spring = SPATIAL[name];
  const easing = spatialLinear(name);
  return properties
    .map((property) => `${property} ${spring.durationMs}ms ${easing}`)
    .join(', ');
}

export function springStepResponse(spring: SpatialSpring, timeSec: number): number {
  if (timeSec <= 0) return 0;
  const { stiffness, mass } = spring;
  const omega = Math.sqrt(stiffness / mass);
  const zeta = dampingRatio(spring);
  if (zeta < 1) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta);
    const envelope = Math.exp(-zeta * omega * timeSec);
    return (
      1 -
      envelope *
        (Math.cos(omegaD * timeSec) + ((zeta * omega) / omegaD) * Math.sin(omegaD * timeSec))
    );
  }
  const envelope = Math.exp(-omega * timeSec);
  return 1 - envelope * (1 + omega * timeSec);
}

export interface SpringState {
  value: number;
  velocity: number;
}

export function stepSpring(
  state: SpringState,
  target: number,
  spring: SpatialSpring,
  dtSec: number,
): SpringState {
  const dt = Math.min(Math.max(dtSec, 0), 0.032);
  const displacement = state.value - target;
  const force = -spring.stiffness * displacement - spring.damping * state.velocity;
  const acceleration = force / spring.mass;
  const velocity = state.velocity + acceleration * dt;
  const value = state.value + velocity * dt;
  return { value, velocity };
}

export function springSettled(state: SpringState, target: number, epsilon = 0.001): boolean {
  return Math.abs(state.value - target) < epsilon && Math.abs(state.velocity) < epsilon;
}
