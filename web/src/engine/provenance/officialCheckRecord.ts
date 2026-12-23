import record from '../../data/officialCheck/caixa.json';
import { Draw, Lottery } from '../../types/domain';

/**
 * Registro da conferência do histórico embutido com o portal da Caixa.
 *
 * Cada faixa guarda o SHA-256 do que o portal devolveu. A verificação de
 * procedência recalcula o mesmo resumo a partir do seed: se uma dezena, um
 * trevo ou uma data de uma faixa conferida mudar, o alarme acende.
 */
export interface OfficialCheckRange {
  lottery: Lottery;
  from: number;
  to: number;
  /** Data em que o portal foi consultado (ISO). */
  checkedAt: string;
  sha256: string;
}

export const OFFICIAL_CHECK_RANGES = record.ranges as OfficialCheckRange[];

/** Texto canônico de uma faixa: `concurso|data|dezenas|trevos`, uma linha por concurso. */
export function canonicalRange(seed: readonly Draw[], from: number, to: number): string {
  const ascending = (values: readonly number[] = []): string => [...values].sort((a, b) => a - b).join(',');
  return seed
    .filter((draw) => draw.contestNumber >= from && draw.contestNumber <= to)
    .map((draw) => `${draw.contestNumber}|${draw.date}|${ascending(draw.numbers)}|${ascending(draw.trevos)}`)
    .join('\n');
}

export interface OfficialCheckVerdict extends OfficialCheckRange {
  ok: boolean;
}

/** Confere as faixas de uma modalidade. `sha256` vem de fora para o módulo não depender do Node. */
export function verifyOfficialRanges(
  lottery: Lottery,
  seed: readonly Draw[],
  sha256: (text: string) => string,
  ranges: readonly OfficialCheckRange[] = OFFICIAL_CHECK_RANGES,
): OfficialCheckVerdict[] {
  return ranges
    .filter((range) => range.lottery === lottery)
    .map((range) => ({ ...range, ok: sha256(canonicalRange(seed, range.from, range.to)) === range.sha256 }));
}
