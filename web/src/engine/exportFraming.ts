import { GeneratedGame, Lottery } from '../types/domain';
import { hasTrevos } from './prizeRules';

/**
 * Framing honesto para clipboard/share e painéis de resultado.
 *
 * O produto otimiza cobertura (ou garantia condicional no fechamento).
 * Sem aprovação do Módulo B, nenhuma exportação pode sugerir edge preditivo
 * (Constituição I / specs/004-suggestion-export-integrity).
 */

/** Linha curta alinhada semanticamente a `NO_CLAIM_DISCLAIMER` do Módulo C. */
export const EXPORT_NO_CLAIM_LINE =
  'Volante+ — cobertura combinatória; sem alegação preditiva (equivalente ao acaso sob o protocolo do laboratório).';

export type ExportMode = 'avulsos' | 'fechamento';

export type HistoryFraming = 'disabled' | 'enabled' | 'manual';

export interface AvulsosExportFraming {
  mode: 'avulsos';
  /** Chance de ao menos um prêmio no lote (modelo uniforme), se conhecida. */
  anyPrizeProbability?: number;
  favorableResults?: number;
  totalResults?: number;
  history: HistoryFraming;
  /** Quantidade pedida pelo usuário, quando conhecida. */
  requestedGames?: number;
  /** Quantidade efetivamente entregue (pode ser menor por dezenas disjuntas). */
  deliveredGames?: number;
  /**
   * Conferência do lote por modelos independentes. `confirmed` autoriza
   * exportar a cobertura; `failed` omite o número.
   */
  corroboration?: 'confirmed' | 'failed';
}

export interface FechamentoExportFraming {
  mode: 'fechamento';
  guarantee: number;
  poolSize: number;
  gamesCount: number;
}

export type ExportFraming = AvulsosExportFraming | FechamentoExportFraming;

const percentPt = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const countPt = new Intl.NumberFormat('pt-BR');

/** Corpo do jogo: dezenas e, se houver, trevos — sem rodapé. */
export function formatGameBody(lottery: Lottery, game: GeneratedGame): string {
  const numbers = game.numbers.map((n) => String(n).padStart(2, '0')).join(' ');
  if (!hasTrevos(lottery) || !game.trevoDuplas?.length) {
    return numbers;
  }
  const trevos = game.trevoDuplas.map((dupla) => dupla.join('-')).join(' | ');
  return `${numbers}\nTrevos: ${trevos}`;
}

function historyLine(history: HistoryFraming): string {
  switch (history) {
    case 'enabled':
      return 'Pesos históricos: adotados na seleção (critério de evidência registrado atingido).';
    case 'manual':
      return 'Pesos: preferência manual do backtesting; seleção de cobertura sob modelo uniforme.';
    default:
      return 'Pesos históricos: não adotados — seleção por cobertura uniforme.';
  }
}

/** Rodapé multilinha para colar junto do jogo. */
export function formatExportFooter(framing: ExportFraming): string {
  const lines: string[] = [EXPORT_NO_CLAIM_LINE];
  if (framing.mode === 'fechamento') {
    lines.push(
      `Fechamento: ${framing.gamesCount} ${framing.gamesCount === 1 ? 'jogo' : 'jogos'}; garantia condicional de ${framing.guarantee} ${framing.guarantee === 1 ? 'acerto' : 'acertos'} se o sorteio trouxer pelo menos ${framing.guarantee} das ${framing.poolSize} dezenas marcadas. Não aumenta a chance de essas dezenas saírem.`,
    );
    return lines.join('\n');
  }
  if (framing.corroboration === 'failed') {
    lines.push(
      'Conferência do lote: a cobertura exata não foi corroborada e não entra neste texto.',
    );
  } else {
    if (framing.anyPrizeProbability !== undefined) {
      lines.push(`Chance de algum prêmio no lote (uniforme): ${percentPt.format(framing.anyPrizeProbability)}.`);
    } else if (
      framing.favorableResults !== undefined &&
      framing.totalResults !== undefined &&
      framing.totalResults > 0
    ) {
      lines.push(
        `Cobertura do lote: ${countPt.format(framing.favorableResults)} de ${countPt.format(framing.totalResults)} resultados com algum prêmio.`,
      );
    }
    if (framing.corroboration === 'confirmed') {
      lines.push(
        'Conferência do lote: estrutura, função geradora e re-rotulagem coincidem com a cobertura exata.',
      );
    }
  }
  if (
    framing.requestedGames !== undefined &&
    framing.deliveredGames !== undefined &&
    framing.deliveredGames < framing.requestedGames
  ) {
    lines.push(
      `Entregues ${framing.deliveredGames} de ${framing.requestedGames} jogos pedidos — limite de dezenas disjuntas.`,
    );
  }
  lines.push(historyLine(framing.history));
  return lines.join('\n');
}

/** Texto completo para clipboard/share de um jogo. */
export function formatGameExport(
  lottery: Lottery,
  game: GeneratedGame,
  framing?: ExportFraming,
): string {
  const body = formatGameBody(lottery, game);
  if (!framing) return body;
  return `${body}\n\n${formatExportFooter(framing)}`;
}
