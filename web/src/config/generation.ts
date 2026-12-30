import {
  cappedPopularityScore,
  measuredPopularityScore,
  PopularityScore,
  popularityScore,
} from '@/engine/measuredPopularity';
import { IS_DESKTOP } from './platform';

/**
 * No programa de Windows, só o que foi medido influi nos jogos: os dados do
 * backtesting não entram na geração, e a +Milionária, sem popularidade medida,
 * não usa a heurística. O site segue como está.
 */
export const MEASURED_ONLY = IS_DESKTOP;

export const GENERATION_POPULARITY: PopularityScore = MEASURED_ONLY ? measuredPopularityScore : popularityScore;

/** Escolha entre lotes prontos. O fechamento usa `GENERATION_POPULARITY`. */
export const BATCH_POPULARITY: PopularityScore = MEASURED_ONLY ? cappedPopularityScore : popularityScore;

/**
 * Lotes comparados por geração no programa de Windows. Mais lotes acham jogos menos
 * disputados pelo público, mas aproximam os usuários do programa uns dos outros. Com
 * só 2 jogos, essa repetição cresce depressa, então a busca é menor. Medição e regra
 * em `docs/estudos/lotes-comparados/`. No site, vale o padrão do motor.
 */
export function measuredCandidates(games: number): number | undefined {
  if (!MEASURED_ONLY) return undefined;
  return games <= 2 ? 500 : 5_000;
}
