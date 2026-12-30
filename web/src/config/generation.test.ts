import { afterEach, describe, expect, it, vi } from 'vitest';
import { cappedPopularityScore, popularityScore } from '@/engine/measuredPopularity';
import { Lottery } from '@/types/domain';

/** Seis das dezenas menos apostadas: abaixo da faixa medida, onde os dois critérios divergem. */
const QUIET = [50, 41, 30, 31, 52, 60];

async function load(desktop: string) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_DESKTOP', desktop);
  return import('./generation');
}

afterEach(() => vi.unstubAllEnvs());

describe('geração por plataforma', () => {
  it('o site segue com o padrão do motor', async () => {
    const config = await load('');
    expect(config.measuredCandidates(2)).toBeUndefined();
    expect(config.measuredCandidates(8)).toBeUndefined();
    expect(config.BATCH_POPULARITY(Lottery.MEGA_SENA, QUIET)).toBe(popularityScore(Lottery.MEGA_SENA, QUIET));
  });

  it('o programa do Windows compara mais lotes, e menos quando são só 2 jogos', async () => {
    const config = await load('1');
    expect([2, 3, 4, 8].map(config.measuredCandidates)).toEqual([500, 5_000, 5_000, 5_000]);
    const capped = cappedPopularityScore(Lottery.MEGA_SENA, QUIET);
    expect(config.BATCH_POPULARITY(Lottery.MEGA_SENA, QUIET)).toBe(capped);
    expect(capped).toBeGreaterThan(popularityScore(Lottery.MEGA_SENA, QUIET));
  });
});
