/**
 * Funções puras da física tátil. Sem DOM: testáveis em Node.
 */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function holdProgress(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 1;
  return clamp(elapsedMs / durationMs, 0, 1);
}
