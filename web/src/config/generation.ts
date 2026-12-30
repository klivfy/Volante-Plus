import { measuredPopularityScore, PopularityScore, popularityScore } from '@/engine/measuredPopularity';
import { IS_DESKTOP } from './platform';

/**
 * No programa de Windows, só o que foi medido influi nos jogos: os dados do
 * backtesting não entram na geração, e a +Milionária, sem popularidade medida,
 * não usa a heurística. O site segue como está.
 */
export const MEASURED_ONLY = IS_DESKTOP;

export const GENERATION_POPULARITY: PopularityScore = MEASURED_ONLY ? measuredPopularityScore : popularityScore;
