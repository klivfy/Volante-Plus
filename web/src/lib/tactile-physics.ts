/**
 * Funções puras da física tátil. Sem DOM: testáveis em Node.
 */

import {
  MAGNETIC_FACTOR,
  MAGNETIC_MAX_PX,
  SHEET_CLOSE_RATIO,
  SHEET_CLOSE_VELOCITY,
  SLIDER_TILT_MAX_DEG,
  STREAM_FOLLOW_PX,
} from './motion-tokens';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function magneticOffset(
  pointer: number,
  center: number,
  factor = MAGNETIC_FACTOR,
  maxPx = MAGNETIC_MAX_PX,
): number {
  return clamp((pointer - center) * factor, -maxPx, maxPx);
}

export function sliderTiltDeg(
  dx: number,
  dtMs: number,
  maxDeg = SLIDER_TILT_MAX_DEG,
): number {
  if (dtMs <= 0) return 0;
  const velocity = dx / dtMs;
  return clamp(-velocity * 18, -maxDeg, maxDeg);
}

export function rubberBand(offset: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  const sign = offset < 0 ? -1 : 1;
  const abs = Math.abs(offset);
  return sign * ((abs * dimension * constant) / (dimension + constant * abs));
}

export function sheetShouldClose(
  offsetY: number,
  height: number,
  velocityY: number,
): boolean {
  if (height <= 0) return false;
  return offsetY > height * SHEET_CLOSE_RATIO || velocityY > SHEET_CLOSE_VELOCITY;
}

export function shouldFollowStream(distanceFromBottom: number): boolean {
  return distanceFromBottom < STREAM_FOLLOW_PX;
}

export type PopoverSide = 'top' | 'bottom' | 'left' | 'right';

export interface RectLike {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ViewportLike {
  width: number;
  height: number;
}

export interface AnchorPlacement {
  top: number;
  left: number;
  side: PopoverSide;
  transformOrigin: string;
}

/**
 * Posiciona o popover no vértice do gatilho e inverte o lado quando
 * colide com a viewport. `transform-origin` acompanha a inversão.
 */
export function placeAnchoredPopover(
  trigger: RectLike,
  popover: { width: number; height: number },
  viewport: ViewportLike,
  gap = 8,
): AnchorPlacement {
  const spaceBelow = viewport.height - (trigger.top + trigger.height);
  const spaceAbove = trigger.top;
  const preferBelow = spaceBelow >= popover.height + gap || spaceBelow >= spaceAbove;
  const side: PopoverSide = preferBelow ? 'bottom' : 'top';

  let top =
    side === 'bottom' ? trigger.top + trigger.height + gap : trigger.top - popover.height - gap;
  let left = trigger.left + trigger.width - popover.width;

  left = clamp(left, 8, Math.max(8, viewport.width - popover.width - 8));
  top = clamp(top, 8, Math.max(8, viewport.height - popover.height - 8));

  const originX = trigger.left + trigger.width / 2 > viewport.width / 2 ? 'right' : 'left';
  const originY = side === 'bottom' ? 'top' : 'bottom';

  return {
    top,
    left,
    side,
    transformOrigin: `${originY} ${originX}`,
  };
}

export function splitTickerDigits(value: number): { sign: string; digits: number[] } {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(value));
  const digits = String(abs)
    .split('')
    .map((char) => Number(char));
  return { sign, digits };
}

export function holdProgress(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 1;
  return clamp(elapsedMs / durationMs, 0, 1);
}

export function parabolaPoint(
  start: { x: number; y: number },
  end: { x: number; y: number },
  t: number,
  arc = 80,
): { x: number; y: number } {
  const clamped = clamp(t, 0, 1);
  const x = start.x + (end.x - start.x) * clamped;
  const lift = 4 * arc * clamped * (1 - clamped);
  const y = start.y + (end.y - start.y) * clamped - lift;
  return { x, y };
}

export function liquidWavePath(
  width: number,
  height: number,
  fill: number,
  phase: number,
  amplitude: number,
): string {
  const clampedFill = clamp(fill, 0, 1);
  const baseline = height * (1 - clampedFill);
  const steps = 24;
  let d = `M 0 ${height} L 0 ${baseline}`;
  for (let i = 0; i <= steps; i += 1) {
    const x = (i / steps) * width;
    const y = baseline + Math.sin(phase + i * 0.55) * amplitude;
    d += ` L ${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  d += ` L ${width} ${height} Z`;
  return d;
}
