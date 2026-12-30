import { describe, expect, it, vi } from 'vitest';
import { defaultRandom } from '../random';

describe('defaultRandom', () => {
  it('não repete a reserva de valores ao esgotá-la', () => {
    const values = Array.from({ length: 5000 }, () => defaultRandom.nextFloat());
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    // Colisão entre 5.000 valores de 32 bits: cerca de 0,3% de chance de uma.
    expect(new Set(values).size).toBeGreaterThan(4990);
  });

  it('pede valores ao crypto em blocos', () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    for (let i = 0; i < 3000; i++) defaultRandom.nextInt(60);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(4);
    expect(spy.mock.calls.length).toBeGreaterThan(0);
    spy.mockRestore();
  });

  it('nextInt cobre a faixa por igual', () => {
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[defaultRandom.nextInt(6)]++;
    // Desvio-padrão de ~91 por face: 600 são mais de 6 desvios.
    for (const count of counts) expect(Math.abs(count - 10_000)).toBeLessThan(600);
  });
});
