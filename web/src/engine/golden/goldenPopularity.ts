import { Lottery } from '../../types/domain';
import { POPULARITY_MODELS, measuredPopularity } from '../measuredPopularity';
import { lotteryRules } from '../prizeRules';
import { GOLDEN_LOTTERIES, goldenLotteryKey } from './goldenFixture';

/**
 * Fixture dourada da popularidade medida: pesos, expoentes e a popularidade de
 * jogos canônicos. O Kotlin compara os pesos por igualdade e a popularidade com
 * a tolerância relativa das demais fixtures.
 */
export const GOLDEN_POPULARITY_SCHEMA = 'volante-plus/golden-popularity@1';

function canonicalGames(lottery: Lottery): number[][] {
  const { numberUniverse, numbersPerBet } = lotteryRules(lottery);
  const indices = Array.from({ length: numbersPerBet }, (_, i) => i);
  return [
    indices.map((i) => i + 1),
    indices.map((i) => numberUniverse - i).reverse(),
    indices.map((i) => 4 + i * 9),
    indices.map((i) => 7 + i * 10),
  ];
}

export function serializeGoldenPopularity(): string {
  return `${JSON.stringify({
    schema: GOLDEN_POPULARITY_SCHEMA,
    lotteries: GOLDEN_LOTTERIES.map((lottery) => {
      const model = POPULARITY_MODELS[lottery];
      return {
        lottery: goldenLotteryKey(lottery),
        model: model && {
          ...model,
          games: canonicalGames(lottery).map((numbers) => ({
            numbers,
            estimated: Number(measuredPopularity(lottery, numbers, model.exponents.estimated)!.toPrecision(12)),
            theoretical: Number(measuredPopularity(lottery, numbers, model.exponents.theoretical)!.toPrecision(12)),
          })),
        },
      };
    }),
  })}\n`;
}
