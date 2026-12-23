import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadHistorySeed } from '../../../data/history';
import { MIRROR_SNAPSHOT } from '../provenanceCore';
import { OFFICIALLY_CHECKED_THROUGH } from '../../evidence/officialCheck';
import { FROZEN_EVIDENCE_MODELS } from '../../evidence/preregistration';
import { Lottery } from '../../../types/domain';
import { OFFICIAL_CHECK_RANGES, verifyOfficialRanges } from '../officialCheckRecord';

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

describe.each(Object.values(Lottery))('conferência com a Caixa em %s', (lottery) => {
  it('o seed coincide com o que o portal devolveu', async () => {
    const verdicts = verifyOfficialRanges(lottery, await loadHistorySeed(lottery), sha256);
    expect(verdicts.length).toBeGreaterThan(0);
    expect(verdicts.every((range) => range.ok)).toBe(true);
  });

  it('uma dezena ou uma data trocada em faixa conferida é detectada', async () => {
    const { from } = OFFICIAL_CHECK_RANGES.find((range) => range.lottery === lottery)!;
    const seed = await loadHistorySeed(lottery);
    const change = (patch: (draw: (typeof seed)[number]) => (typeof seed)[number]) =>
      seed.map((draw) => (draw.contestNumber === from ? patch(draw) : draw));
    const swapped = change((draw) => ({
      ...draw,
      numbers: [...draw.numbers.slice(1), [1, 2, 3, 4, 5, 6, 7].find((n) => !draw.numbers.includes(n))!],
    }));
    const redated = change((draw) => ({ ...draw, date: '2000-01-01' }));
    for (const tampered of [swapped, redated]) {
      expect(verifyOfficialRanges(lottery, tampered, sha256).some((range) => !range.ok)).toBe(true);
    }
  });

  it('todo concurso do seed tem uma segunda fonte: espelho ou Caixa', async () => {
    const mirror = new Set(MIRROR_SNAPSHOT[lottery].map((draw) => draw.contestNumber));
    const ranges = OFFICIAL_CHECK_RANGES.filter((range) => range.lottery === lottery);
    const single = (await loadHistorySeed(lottery))
      .map((draw) => draw.contestNumber)
      .filter((n) => !mirror.has(n) && !ranges.some((range) => n >= range.from && n <= range.to));
    expect(single).toEqual([]);
  });

  it('o limite usado pela trava é coberto pelo registro', () => {
    const through = OFFICIALLY_CHECKED_THROUGH[lottery];
    const covered = (n: number): boolean =>
      OFFICIAL_CHECK_RANGES.some((range) => range.lottery === lottery && n >= range.from && n <= range.to);
    for (let n = FROZEN_EVIDENCE_MODELS[lottery].afterContest + 1; n <= through; n++) expect(covered(n)).toBe(true);
  });
});
