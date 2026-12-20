import { describe, expect, it } from 'vitest';
import {
  EXPORT_NO_CLAIM_LINE,
  formatExportFooter,
  formatGameBody,
  formatGameExport,
} from '../exportFraming';
import { Lottery } from '../../types/domain';

describe('exportFraming', () => {
  it('formata dezenas com zero à esquerda', () => {
    expect(formatGameBody(Lottery.MEGA_SENA, { numbers: [1, 5, 12, 23, 44, 60] })).toBe(
      '01 05 12 23 44 60',
    );
  });

  it('inclui trevos na +Milionária', () => {
    expect(
      formatGameBody(Lottery.MAIS_MILIONARIA, {
        numbers: [1, 2, 3, 4, 5, 6],
        trevoDuplas: [[1, 2]],
      }),
    ).toBe('01 02 03 04 05 06\nTrevos: 1-2');
  });

  it('rodapé avulso traz no-claim e cobertura', () => {
    const footer = formatExportFooter({
      mode: 'avulsos',
      anyPrizeProbability: 0.001741,
      history: 'disabled',
    });
    expect(footer).toContain(EXPORT_NO_CLAIM_LINE);
    expect(footer).toMatch(/0,17\s*%/);
    expect(footer).toContain('não adotados');
  });

  it('rodapé corroborado declara a conferência e mantém a cobertura', () => {
    const footer = formatExportFooter({
      mode: 'avulsos',
      anyPrizeProbability: 0.001741,
      history: 'disabled',
      corroboration: 'confirmed',
    });
    expect(footer).toMatch(/0,17\s*%/);
    expect(footer).toContain('função geradora');
  });

  it('rodapé sem corroboração omite a cobertura', () => {
    const footer = formatExportFooter({
      mode: 'avulsos',
      anyPrizeProbability: 0.001741,
      history: 'disabled',
      corroboration: 'failed',
    });
    expect(footer).not.toMatch(/0,17\s*%/);
    expect(footer).toContain('não foi corroborada');
  });

  it('rodapé de fechamento deixa a garantia condicional explícita', () => {
    const footer = formatExportFooter({
      mode: 'fechamento',
      guarantee: 4,
      poolSize: 10,
      gamesCount: 5,
    });
    expect(footer).toContain(EXPORT_NO_CLAIM_LINE);
    expect(footer).toContain('garantia condicional');
    expect(footer).toContain('Não aumenta a chance');
  });

  it('formatGameExport anexa rodapé separado por linha em branco', () => {
    const text = formatGameExport(
      Lottery.QUINA,
      { numbers: [1, 2, 3, 4, 5] },
      { mode: 'avulsos', history: 'manual', favorableResults: 100, totalResults: 1000 },
    );
    expect(text.startsWith('01 02 03 04 05\n\n')).toBe(true);
    expect(text).toContain('preferência manual');
    expect(text).toContain('100');
  });

  it('sem framing devolve só o corpo', () => {
    expect(formatGameExport(Lottery.QUINA, { numbers: [10, 20, 30, 40, 50] })).toBe(
      '10 20 30 40 50',
    );
  });

  it('rodapé avulso declara M de N quando o lote foi truncado', () => {
    const footer = formatExportFooter({
      mode: 'avulsos',
      history: 'disabled',
      requestedGames: 8,
      deliveredGames: 2,
    });
    expect(footer).toContain('Entregues 2 de 8 jogos pedidos');
    expect(footer).toContain('dezenas disjuntas');
  });
});
