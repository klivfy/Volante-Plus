import type { BacktestRun } from '@/lib/volanteHandoff';
import type { BacktestReport } from '@/types/domain';

/** A execução que está na tela, com os valores usados nela (não os do formulário). */
export interface Execution {
  run: BacktestRun;
  validationDraws: number;
  /** Relatório que já estava pronto antes desta execução e não é dela. */
  previousReport: BacktestReport | null;
}
