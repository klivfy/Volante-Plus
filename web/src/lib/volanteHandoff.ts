/**
 * O que o Volante usa ao abrir depois de um backtest (só no programa de Windows).
 * Fica em memória e leva só o formato do pedido (modalidade, quantidade, modo dos
 * trevos e corte): nenhum peso do histórico passa por aqui.
 */
import { concreteBatchOdds, disjointBatchOdds, BatchOdds } from '../engine/batchOdds';
import { allTrevoPairs } from '../engine/gameGenerator';
import { lotteryRules } from '../engine/prizeRules';
import { Lottery, MAX_GAMES, MIN_GAMES, TrevoStrategy } from '../types/domain';

/** Valores usados na execução de um backtest. */
export interface BacktestRun {
  lottery: Lottery;
  gamesPerContest: number;
  trevoStrategy: TrevoStrategy;
  cutoffDate: string;
}

export interface VolanteHandoffState {
  /** Backtest terminado que o Volante ainda não aplicou. */
  pending: BacktestRun | null;
  batchCount: number;
  trevoStrategy: TrevoStrategy;
  /** Origem dos ajustes, mostrada na faixa; `null` quando não há faixa. */
  notice: BacktestRun | null;
}

export const INITIAL_HANDOFF: VolanteHandoffState = {
  pending: null,
  batchCount: MIN_GAMES,
  trevoStrategy: TrevoStrategy.ECONOMICO,
  notice: null,
};

export function recordBacktest(state: VolanteHandoffState, run: BacktestRun): VolanteHandoffState {
  return { ...state, pending: run };
}

/**
 * Estado do Volante aberto na modalidade `lottery`. Um backtest novo dela ajusta
 * tudo. Sem ele, vale o que a pessoa deixou, e a faixa de outra modalidade some.
 * Quem trocou de modalidade depois do backtest escolheu a nova: ele é descartado.
 * Devolve o mesmo objeto quando nada muda.
 */
export function openVolante(state: VolanteHandoffState, lottery: Lottery): VolanteHandoffState {
  const run = state.pending;
  if (run && run.lottery !== lottery) return dismissNotice({ ...state, pending: null });
  if (run) {
    const batchCount = Math.max(MIN_GAMES, Math.min(MAX_GAMES, run.gamesPerContest));
    return {
      pending: null,
      batchCount,
      trevoStrategy: run.trevoStrategy,
      notice: { ...run, gamesPerContest: batchCount },
    };
  }
  return state.notice && state.notice.lottery !== lottery ? dismissNotice(state) : state;
}

export function dismissNotice(state: VolanteHandoffState): VolanteHandoffState {
  return state.notice ? { ...state, notice: null } : state;
}

/** Escolha da pessoa no Volante: passa a valer e a faixa some. */
export function chooseSettings(
  state: VolanteHandoffState,
  choice: Partial<Pick<VolanteHandoffState, 'batchCount' | 'trevoStrategy'>>,
): VolanteHandoffState {
  return { ...state, ...choice, notice: null };
}

/**
 * Prévia da chance e do custo. `disjointBatchOdds` supõe 1 dupla de trevos por
 * jogo; com todas as duplas, mede os mesmos jogos sem dezenas repetidas com elas.
 */
export function previewBatchOdds(lottery: Lottery, count: number, trevoStrategy: TrevoStrategy): BatchOdds {
  const { trevoUniverse, numbersPerBet } = lotteryRules(lottery);
  if (trevoUniverse === 0 || trevoStrategy !== TrevoStrategy.COBERTURA_TOTAL) {
    return disjointBatchOdds(lottery, count);
  }
  const games = Array.from({ length: count }, (_, i) =>
    Array.from({ length: numbersPerBet }, (_, j) => i * numbersPerBet + j + 1));
  return concreteBatchOdds(lottery, games, games.map(() => allTrevoPairs(lottery)));
}
