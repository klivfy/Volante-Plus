import { describe, expect, it } from 'vitest';
import { Lottery } from '../../types/domain';
import {
  corroborateExportedBatch,
  generatingFunctionProbability,
  probabilitiesAgree,
} from '../exportCorroboration';
import { evaluateBatchCoverage } from '../batchOdds';

const canonicalMega = [
  { numbers: [1, 2, 3, 4, 5, 6] },
  { numbers: [7, 8, 9, 10, 11, 12] },
];

describe('exportCorroboration — controles do protocolo v1', () => {
  it('controle positivo: lote disjunto canônico é corroborado', () => {
    const report = corroborateExportedBatch(Lottery.MEGA_SENA, canonicalMega);
    expect(report.structure.status).toBe('pass');
    expect(report.generatingFunction.status).toBe('pass');
    expect(report.relabel.status).toBe('pass');
    expect(report.monteCarlo.status === 'pass' || report.monteCarlo.status === 'inconclusive').toBe(true);
    expect(report.corroborated).toBe(true);
    expect(report.generatingFunction.probability).toBeCloseTo(report.exactProbability, 12);
  });

  it('função geradora coincide com a cobertura exata na Quina e na +Milionária', () => {
    const quina = [
      { numbers: [1, 2, 3, 4, 5] },
      { numbers: [6, 7, 8, 9, 10] },
    ];
    const mais = [
      { numbers: [1, 2, 3, 4, 5, 6], trevoDuplas: [[1, 2]] as [number, number][] },
      { numbers: [7, 8, 9, 10, 11, 12], trevoDuplas: [[3, 4]] as [number, number][] },
    ];
    expect(generatingFunctionProbability(Lottery.QUINA, quina)).toBeCloseTo(
      evaluateBatchCoverage(Lottery.QUINA, quina).probability,
      12,
    );
    expect(generatingFunctionProbability(Lottery.MAIS_MILIONARIA, mais)).toBeCloseTo(
      evaluateBatchCoverage(Lottery.MAIS_MILIONARIA, mais).probability,
      12,
    );
  });

  it('controle negativo: combinação repetida falha a estrutura', () => {
    const report = corroborateExportedBatch(Lottery.MEGA_SENA, [
      { numbers: [1, 2, 3, 4, 5, 6] },
      { numbers: [6, 5, 4, 3, 2, 1] },
    ]);
    expect(report.structure.status).toBe('fail');
    expect(report.corroborated).toBe(false);
  });

  it('controle negativo: referência deslocada em 1e-6 não coincide', () => {
    const exact = evaluateBatchCoverage(Lottery.MEGA_SENA, canonicalMega).probability;
    const independent = generatingFunctionProbability(Lottery.MEGA_SENA, canonicalMega);
    expect(probabilitiesAgree(exact, independent)).toBe(true);
    expect(probabilitiesAgree(exact + 1e-6, independent)).toBe(false);
  });

  it('re-rotulagem preserva a cobertura do lote canônico', () => {
    const report = corroborateExportedBatch(Lottery.MEGA_SENA, canonicalMega);
    expect(report.relabel.status).toBe('pass');
    expect(report.relabel.absoluteDifference ?? 1).toBeLessThanOrEqual(1e-12);
  });
});
