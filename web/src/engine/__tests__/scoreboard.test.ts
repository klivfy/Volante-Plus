import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Draw, Lottery } from '../../types/domain';
import { evaluateEvidence } from '../evidence/prospectiveEvidence';
import { buildScoreboard, uniformSumRange } from '../evidence/scoreboard';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const placar = read('../../../../docs/estudos/previsibilidade-v2/placar.json');
const mega: Draw[] = (read('../../data/history/megasena.json') as [number, string, number[]][])
  .filter(([contest]) => contest <= placar.ultimo[0])
  .map(([contestNumber, date, numbers]) => ({ lottery: Lottery.MEGA_SENA, contestNumber, date, numbers }));

describe('placar de previsões', () => {
  it('reproduz dezenas, acertos e evidência de confirmar.py na Mega-Sena', () => {
    const board = buildScoreboard(Lottery.MEGA_SENA, mega);
    expect(board.ticket.numbers).toEqual(placar.dezenas_favorecidas);
    expect(board.rows).toHaveLength(placar.concursos_novos);
    const hits = board.rows.reduce((sum, row) => sum + row.hits, 0);
    expect(hits / board.rows.length).toBeCloseTo(placar.acertos_medios, 12);
    expect(board.expectedHits).toBeCloseTo(placar.esperado_ao_acaso, 12);
    expect(board.rows.at(-1)?.evidence).toBeCloseTo(placar.evidencia_E, 9);
    expect(board.state).toEqual(evaluateEvidence(Lottery.MEGA_SENA, mega));
  });

  it('a previsão e as linhas já publicadas não mudam com um concurso novo', () => {
    const before = buildScoreboard(Lottery.MEGA_SENA, mega);
    const after = buildScoreboard(Lottery.MEGA_SENA, [
      ...mega, { ...mega[0], contestNumber: 3100, date: '2026-12-29' },
    ]);
    expect(after.ticket).toEqual(before.ticket);
    expect(after.sumRange).toEqual(before.sumRange);
    expect(after.rows.slice(0, -1)).toEqual(before.rows);
  });

  it('+Milionária separa trevos e só conta sorteios depois do registro', () => {
    const draw = (contestNumber: number, date: string): Draw => ({
      lottery: Lottery.MAIS_MILIONARIA, contestNumber, date, numbers: [6, 5, 4, 3, 2, 1], trevos: [2, 1],
    });
    const board = buildScoreboard(Lottery.MAIS_MILIONARIA, [draw(418, '2026-12-22'), draw(419, '2026-12-26')]);
    expect(board.rows.map((row) => row.contestNumber)).toEqual([419]);
    expect(board.rows[0]).toMatchObject({ numbers: [1, 2, 3, 4, 5, 6], trevos: [1, 2], sum: 21, sumInRange: false });
    expect(board.ticket.trevos).toHaveLength(2);
    expect(board.expectedTrevoHits).toBeCloseTo(4 / 6, 12);
  });

  // Percentuais previstos em resultado.md, seção H2.
  it.each([[60, 6, 0.807], [80, 5, 0.804], [50, 6, 0.801]])('faixa da soma de %i/%i', (universe, drawn, nominal) => {
    const range = uniformSumRange(universe, drawn);
    expect(range.nominal).toBeCloseTo(nominal, 3);
    // Simétrica em torno da média, a menos do arredondamento do quantil.
    expect(Math.abs(range.low + range.high - drawn * (universe + 1))).toBeLessThanOrEqual(1);
  });
});
