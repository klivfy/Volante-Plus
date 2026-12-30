import { describe, expect, it } from 'vitest';
import { formatPValue, smallestPValue } from './format';

describe('valor p do teste contra o acaso', () => {
  it('mostra duas casas significativas em pt-BR', () => {
    expect(formatPValue(0.3125)).toBe('0,31');
    expect(formatPValue(0.3)).toBe('0,30');
    expect(formatPValue(1)).toBe('1,0');
    expect(formatPValue(0.000149)).toBe('0,00015');
  });

  it('reconhece o menor valor possível', () => {
    expect(smallestPValue(1 / 20_001, 20_000)).toBe('0,00005');
    expect(smallestPValue(1 / 5_001, 5_000)).toBe('0,0002');
    expect(smallestPValue(2 / 20_001, 20_000)).toBeNull();
  });
});
