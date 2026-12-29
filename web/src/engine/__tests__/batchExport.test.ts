import { describe, expect, it } from 'vitest';
import { GameBatch, Lottery } from '../../types/domain';
import { batchFraming, formatBatchExport } from '../batchExport';
import { batchCost, closureCost, closureGamesCount, generateClosure } from '../closureDesigner';
import { EXPORT_NO_CLAIM_LINE } from '../exportFraming';
import { createSeededRandom } from '../random';
import { suggestCoveredBatch } from '../suggestionModel';

const suggest = (lottery: Lottery, count: number) =>
  suggestCoveredBatch(lottery, count, [], { random: createSeededRandom(5) });

describe('formatBatchExport', () => {
  it('traz um jogo por linha e o rodapé uma vez só', () => {
    const { batch, coverage } = suggest(Lottery.MEGA_SENA, 8);
    const text = formatBatchExport('Mega-Sena', batch, batchFraming({ batch, coverage, requestedGames: 8 }));
    const games = text.split('\n').filter((line) => /^Jogo \d{2}: (\d{2} ){5}\d{2}$/.test(line));

    expect(games).toHaveLength(8);
    expect(text.startsWith('Mega-Sena\n\nJogo 01: ')).toBe(true);
    expect(text.split(EXPORT_NO_CLAIM_LINE)).toHaveLength(2);
    expect(text).toContain('Pesos históricos: não adotados');
    expect(text).toMatch(/Chance de algum prêmio no lote/);
  });

  it('inclui os trevos na +Milionária', () => {
    const { batch, coverage } = suggest(Lottery.MAIS_MILIONARIA, 2);
    const text = formatBatchExport('x', batch, batchFraming({ batch, coverage, requestedGames: 2 }));
    expect(text.match(/\| Trevos \d-\d$/gm)).toHaveLength(2);
  });

  it('no fechamento, declara a garantia em vez da cobertura', () => {
    const batch = generateClosure(Lottery.MEGA_SENA, [1, 2, 3, 4, 5, 6, 7, 8], 4);
    const text = formatBatchExport('x', batch, batchFraming({ batch, requestedGames: batch.games.length }));
    expect(text).toContain('garantia condicional de 4');
    expect(text).not.toContain('Pesos');
  });
});

describe('batchFraming', () => {
  it('declara a preferência manual e o lote incompleto', () => {
    const { batch, coverage } = suggest(Lottery.QUINA, 2);
    expect(batchFraming({ batch, coverage: { ...coverage, manualPreference: true }, requestedGames: 5 })).toMatchObject({
      history: 'manual',
      requestedGames: 5,
      deliveredGames: 2,
      corroboration: 'confirmed',
    });
  });
});

describe('prévia do fechamento', () => {
  it.each([
    [Lottery.MEGA_SENA, 7, 4], [Lottery.MEGA_SENA, 15, 4],
    [Lottery.MAIS_MILIONARIA, 9, 3], [Lottery.MAIS_MILIONARIA, 12, 4],
    [Lottery.QUINA, 6, 3], [Lottery.QUINA, 13, 3], [Lottery.QUINA, 13, 4],
  ])('promete a quantidade e o custo que o fechamento entrega (%s, %i dezenas, garantia %i)', (lottery, size, guarantee) => {
    // Dezenas espalhadas: na Quina, a quantidade pode mudar conforme as dezenas.
    const pool = Array.from({ length: size }, (_, i) => 1 + i * 3);
    const batch = generateClosure(lottery, pool, guarantee);
    const games = closureGamesCount(lottery, pool, guarantee);
    expect(games).toBe(batch.games.length);
    expect(closureCost(games, lottery)).toBe(batch.closure?.cost);
    expect(batchCost(batch)).toBe(batch.closure?.cost);
  });
});

describe('batchCost', () => {
  it('cobra uma aposta por dupla de trevos', () => {
    const batch: GameBatch = {
      lottery: Lottery.MAIS_MILIONARIA,
      games: [{ numbers: [1, 2, 3, 4, 5, 6], trevoDuplas: [[1, 2], [3, 4]] }],
      strategyLabel: 'x',
    };
    expect(batchCost(batch)).toBe(12);
  });
});
