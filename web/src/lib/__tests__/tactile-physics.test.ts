import { describe, expect, it } from 'vitest';
import { holdProgress } from '../tactile-physics';

describe('física tátil', () => {
  it('mede o progresso de segurar e para em 1', () => {
    expect(holdProgress(550, 1100)).toBe(0.5);
    expect(holdProgress(2200, 1100)).toBe(1);
    expect(holdProgress(0, 0)).toBe(1);
  });
});
