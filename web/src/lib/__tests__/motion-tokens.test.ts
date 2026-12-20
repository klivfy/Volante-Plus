import { describe, expect, it } from 'vitest';
import {
  EFFECTS,
  SPATIAL,
  dampingRatio,
  exitDurationMs,
  springStepResponse,
  spatialLinear,
} from '../motion-tokens';

describe('tokens de física', () => {
  it('mantém as molas canônicas e o overshoot espacial controlado', () => {
    expect(SPATIAL.expressive).toMatchObject({ stiffness: 320, damping: 24, mass: 1 });
    for (const name of ['fast', 'default', 'slow'] as const) {
      const ratio = dampingRatio(SPATIAL[name]);
      expect(ratio).toBeGreaterThanOrEqual(0.68);
      expect(ratio).toBeLessThanOrEqual(0.9);
    }
    // A tabela canônica pede expressive 320/24; ζ ≈ 0,671, ainda subamortecida.
    expect(dampingRatio(SPATIAL.expressive)).toBeGreaterThan(0.66);
    expect(dampingRatio(SPATIAL.expressive)).toBeLessThan(0.68);
  });

  it('usa ease-out forte nos efeitos e saídas 20–30% mais curtas', () => {
    expect(EFFECTS.fast.easing).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(EFFECTS.default.durationMs).toBe(200);
    expect(exitDurationMs(200)).toBe(150);
    expect(exitDurationMs(200)).toBeLessThan(200 * 0.8);
    expect(exitDurationMs(200)).toBeGreaterThan(200 * 0.7);
  });

  it('não deixa a resposta espacial começar fora de 0 nem terminar longe de 1', () => {
    expect(springStepResponse(SPATIAL.fast, 0)).toBe(0);
    expect(springStepResponse(SPATIAL.default, SPATIAL.default.durationMs / 1000)).toBeGreaterThan(0.95);
    expect(spatialLinear('expressive').startsWith('linear(')).toBe(true);
  });
});
