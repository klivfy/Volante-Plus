import { Lottery } from '../types/domain';
import { subsetMass } from './batchOdds';
import { binomial } from './hypergeometric';
import { lotteryRules } from './prizeRules';
import { unpopularityPenalty } from './unpopularity';

/**
 * Popularidade das dezenas entre os apostadores brasileiros, medida nos
 * ganhadores que a Caixa divulga em cada concurso.
 *
 * Quando as dezenas sorteadas são muito apostadas, há mais ganhadores do que a
 * arrecadação faria esperar. O estudo ajustou um peso por dezena com os
 * concursos antigos e previu os ganhadores dos seguintes: R² de 0,53 na
 * Mega-Sena e 0,73 na Quina, contra 0,41 e 0,39 da heurística de
 * `unpopularity.ts`. Protocolo, código e limites em
 * `docs/estudos/popularidade-brasil/`.
 *
 * Nada aqui muda a chance de acertar. O que muda é com quantas pessoas o
 * prêmio seria dividido.
 *
 * Os pesos são os do estudo, sem reajuste. A +Milionária não foi medida e
 * continua na heurística. Espelhado em `MeasuredPopularity.kt`; os testes
 * dourados comparam os dois.
 */
export interface PopularityModel {
  /** Peso em log de cada dezena, a partir da dezena 1. Soma zero. */
  numberWeights: readonly number[];
  /**
   * Quanto a soma dos pesos pesa na faixa principal. O teórico supõe que as
   * dezenas de um jogo são escolhidas de forma independente; o estimado vem dos
   * poucos ganhadores da faixa principal e é impreciso. Os dois formam a faixa.
   */
  exponents: { estimated: number; theoretical: number };
  /**
   * Popularidade teórica do 1% de jogos menos e mais disputados. Fora dessa
   * faixa o estudo quase não tem concursos, então o valor para nela: extrapolar
   * chegaria a anunciar aposta com ganho esperado.
   */
  bounds: { low: number; high: number };
}

export const POPULARITY_MODELS: Partial<Record<Lottery, PopularityModel>> = {
  [Lottery.MEGA_SENA]: {
    exponents: { estimated: 0.85, theoretical: 6 / 4 },
    bounds: { low: 0.4586, high: 2.108 },
    numberWeights: [
      0.01203, 0.0841, 0.28022, 0.06634, 0.20487, 0.08631, 0.15328, 0.08436, 0.10782,
      0.10815, 0.0723, 0.10091, 0.18534, 0.00777, 0.02716, -0.0132, 0.09926, 0.04538,
      0.08297, 0.0516, -0.03442, -0.02358, 0.06457, 0.07166, 0.05081, -0.06464, 0.05874,
      0.00065, 0.10828, -0.12145, -0.11832, -0.06595, 0.0579, -0.04045, -0.02486,
      -0.00275, -0.03527, -0.05006, -0.0828, -0.06488, -0.16849, -0.04921, -0.07949,
      0.06124, -0.0429, -0.06777, -0.05248, -0.07382, -0.0855, -0.20612, -0.09559,
      -0.11621, -0.08165, -0.08489, -0.09139, -0.05927, -0.06663, 0.05314, -0.10887,
      -0.11427,
    ],
  },
  [Lottery.QUINA]: {
    exponents: { estimated: 0.96, theoretical: 5 / 3 },
    bounds: { low: 0.4614, high: 2.0957 },
    numberWeights: [
      0.04329, 0.08906, 0.15319, 0.15156, 0.21578, 0.07433, 0.1413, 0.0993, 0.13044,
      0.15639, 0.09612, 0.11753, 0.22297, 0.06986, 0.0856, 0.03363, 0.12024, 0.07964,
      0.16849, -0.04352, -0.03868, 0.02384, 0.09737, 0.0924, 0.07602, 0.00227, 0.08289,
      0.04118, 0.02419, -0.11457, -0.0724, -0.03688, 0.09582, 0.01321, 0.03843, 0.0267,
      0.00903, -0.04453, -0.03678, -0.11638, -0.12247, -0.02384, 0.0133, 0.07745,
      0.03396, -0.03233, 0.01893, 0.00065, -0.01845, -0.12074, -0.09857, -0.04819,
      0.00827, 0.00873, 0.00729, 0.00932, 0.00011, -0.03355, -0.07663, -0.13396,
      -0.16558, -0.11732, -0.08765, -0.08065, -0.07093, -0.08699, -0.09014, -0.10378,
      -0.07528, -0.16137, -0.09904, -0.07198, -0.08632, -0.09071, -0.07666, -0.11471,
      -0.01782, -0.10533, -0.0704, -0.06499,
    ],
  },
};

const meanCache = new Map<string, number>();

/** Média exata de `exp(expoente · soma)` entre todos os jogos simples possíveis. */
function meanPopularity(lottery: Lottery, model: PopularityModel, exponent: number): number {
  const key = `${lottery}:${exponent}`;
  const cached = meanCache.get(key);
  if (cached !== undefined) return cached;
  const { numberUniverse, numbersPerBet } = lotteryRules(lottery);
  const weights = model.numberWeights.map((weight) => Math.exp(exponent * weight));
  const mean = subsetMass(weights, numbersPerBet)[numbersPerBet] / binomial(numberUniverse, numbersPerBet);
  meanCache.set(key, mean);
  return mean;
}

function weightSum(model: PopularityModel, numbers: readonly number[]): number {
  return numbers.reduce((sum, number) => sum + model.numberWeights[number - 1], 0);
}

/** Menor e maior soma de pesos dentro da faixa que o estudo observou (`bounds`). */
function measuredRange(lottery: Lottery, model: PopularityModel): [number, number] {
  const { theoretical } = model.exponents;
  const mean = meanPopularity(lottery, model, theoretical);
  const sum = (bound: number) => Math.log(bound * mean) / theoretical;
  return [sum(model.bounds.low), sum(model.bounds.high)];
}

/**
 * Popularidade do jogo frente à média de todos os jogos possíveis (1 = média),
 * dentro da faixa `bounds`, ou `null` na modalidade sem pesos medidos.
 */
export function measuredPopularity(
  lottery: Lottery,
  numbers: readonly number[],
  exponent: number,
): number | null {
  const model = POPULARITY_MODELS[lottery];
  if (!model) return null;
  const [lowest, highest] = measuredRange(lottery, model);
  const sum = Math.min(highest, Math.max(lowest, weightSum(model, numbers)));
  return Math.exp(exponent * sum) / meanPopularity(lottery, model, exponent);
}

/**
 * Ordem de preferência do gerador: menor é menos disputado. Só serve para
 * comparar jogos da mesma modalidade.
 */
export function popularityScore(lottery: Lottery, numbers: readonly number[]): number {
  const model = POPULARITY_MODELS[lottery];
  return model ? weightSum(model, numbers) : unpopularityPenalty(lottery, numbers);
}

/** Como `popularityScore`, mas sem a heurística: na modalidade não medida, nenhum jogo é preferido. */
export function measuredPopularityScore(lottery: Lottery, numbers: readonly number[]): number {
  return POPULARITY_MODELS[lottery] ? popularityScore(lottery, numbers) : 0;
}

/**
 * Como `measuredPopularityScore`, mas para no 1% de jogos menos disputados. Abaixo
 * dele o estudo não mediu ganho, então dois jogos empatam e o acaso decide: fugir
 * mais ainda das mesmas dezenas só concentraria os usuários nos mesmos jogos.
 */
export function cappedPopularityScore(lottery: Lottery, numbers: readonly number[]): number {
  const model = POPULARITY_MODELS[lottery];
  return model ? Math.max(measuredRange(lottery, model)[0], weightSum(model, numbers)) : 0;
}

export type PopularityScore = typeof popularityScore;
