import { Lottery, MAX_GAMES } from '../types/domain';
import { binomial, prizeProbabilities } from './hypergeometric';
import { isPrized, lotteryRules } from './prizeRules';
import { optimalTrevoPairs } from './trevoCoverage';

/**
 * Probabilidade de prêmio na escala do LOTE, não do jogo isolado.
 *
 * `prizeProbabilities` (hypergeometric.ts) responde "qual a chance de UM jogo
 * simples premiar". O app, porém, gera LOTES de 2 a 4 jogos com deduplicação
 * absoluta de dezenas — e a chance de AO MENOS UM jogo premiar não é
 * `1 - (1-p)^G`: os eventos compartilham o mesmo sorteio e são dependentes.
 * Este módulo calcula o valor EXATO, por enumeração de partições do sorteio.
 *
 * MÉTODO (células de Venn): cada dezena do universo pertence a um subconjunto
 * específico de jogos (máscara). O sorteio de K dezenas vira uma distribuição
 * de contagens `x_c` pelas células — hipergeométrica multivariada — e os
 * acertos de cada jogo são somas das células que o contêm. Enumerar todas as
 * partições possíveis com peso Π C(tamanho_c, x_c) / C(N, K) é exato e barato
 * (K ≤ 6, G ≤ 4, ≤ 2^G células). Na +Milionária o lado dos trevos entra como
 * fator condicional: o sorteio extrai 1 dupla de trevos entre C(6,2) = 15
 * possibilidades, todas enumeráveis.
 *
 * A chance depende da sobreposição entre apostas. Renomear dezenas ou
 * trevos preserva a probabilidade quando o arranjo de sobreposições é o mesmo.
 */

/** Célula de Venn: dezenas contidas exatamente nos jogos da máscara. */
interface VennCell {
  mask: number;
  size: number;
}

/** Distribui as dezenas 1..N pelas células de Venn dos jogos. */
function vennCells(
  games: readonly (readonly number[])[],
  universeSize: number,
): VennCell[] {
  const sizeByMask = new Map<number, number>();
  for (let number = 1; number <= universeSize; number++) {
    let mask = 0;
    for (let gameIndex = 0; gameIndex < games.length; gameIndex++) {
      if (games[gameIndex].includes(number)) mask |= 1 << gameIndex;
    }
    sizeByMask.set(mask, (sizeByMask.get(mask) ?? 0) + 1);
  }
  return [...sizeByMask.entries()].map(([mask, size]) => ({ mask, size }));
}

/** Partições exatas de K dezenas sorteadas pelas células, com peso exato. */
function enumerateSplits(
  cells: readonly VennCell[],
  drawn: number,
  gamesCount: number,
  visit: (gameHits: number[], weight: number) => void,
): void {
  const suffixCapacity = new Array<number>(cells.length + 1).fill(0);
  for (let i = cells.length - 1; i >= 0; i--) {
    suffixCapacity[i] = suffixCapacity[i + 1] + cells[i].size;
  }

  const hits = new Array<number>(gamesCount).fill(0);

  const recurse = (cellIndex: number, remaining: number, weight: number): void => {
    if (cellIndex === cells.length) {
      if (remaining === 0) visit(hits, weight);
      return;
    }
    const { mask, size } = cells[cellIndex];
    const maxTake = Math.min(size, remaining);
    const minTake = Math.max(0, remaining - suffixCapacity[cellIndex + 1]);
    for (let take = minTake; take <= maxTake; take++) {
      for (let i = 0; i < gamesCount; i++) {
        if (mask & (1 << i)) hits[i] += take;
      }
      recurse(cellIndex + 1, remaining - take, weight * binomial(size, take));
      for (let i = 0; i < gamesCount; i++) {
        if (mask & (1 << i)) hits[i] -= take;
      }
    }
  };

  recurse(0, drawn, 1);
}

/**
 * P(nenhum dos jogos que precisam de trevo acerta um trevo).
 * As duplas do sorteio que evitam a união dos trevos desses jogos são
 * exatamente as duplas formadas apenas com os trevos restantes.
 */
function trevoAvoidanceProbability(
  unionsByGame: readonly (readonly number[])[],
  constrainedMask: number,
): number {
  const covered = new Set<number>();
  for (let i = 0; i < unionsByGame.length; i++) {
    if (constrainedMask & (1 << i)) {
      unionsByGame[i].forEach((trevo) => covered.add(trevo));
    }
  }
  return binomial(6 - covered.size, 2) / binomial(6, 2);
}

/**
 * P(nenhum jogo premiado) para um lote CONCRETO de jogos.
 *
 * @param games jogos do lote (podem se sobrepor — células de Venn tratam
 *   qualquer sobreposição; lotes do gerador são disjuntos por deduplicação).
 * @param trevoDuplas duplas de trevo de cada jogo (só +Milionária; cada jogo
 *   carrega 1 dupla no ECONÔMICO ou as 15 da cobertura total).
 */
export function batchNoPrizeProbability(
  lottery: Lottery,
  games: readonly (readonly number[])[],
  trevoDuplas?: ReadonlyArray<readonly (readonly [number, number])[]>,
): number {
  if (games.length === 0) {
    throw new RangeError('O lote precisa de pelo menos 1 jogo');
  }
  const rules = lotteryRules(lottery);
  const usesTrevos = rules.trevoUniverse > 0;
  if (usesTrevos && trevoDuplas === undefined) {
    throw new RangeError(
      'Lotes da +Milionária exigem as duplas de trevo de cada jogo',
    );
  }
  if (!usesTrevos && trevoDuplas !== undefined) {
    throw new RangeError('Esta modalidade não usa trevos');
  }
  if (trevoDuplas !== undefined && trevoDuplas.length !== games.length) {
    throw new RangeError('Cada jogo precisa da sua lista de duplas de trevo');
  }

  const unionsByGame: number[][] = games.map((_, gameIndex) => {
    const duplas = (trevoDuplas ?? [])[gameIndex] ?? [];
    const union = new Set<number>();
    for (const [a, b] of duplas) {
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || a > rules.trevoUniverse || b < 1 || b > rules.trevoUniverse || a === b) {
        throw new RangeError(
          `Dupla de trevo inválida no jogo ${gameIndex + 1} (universo 1..${rules.trevoUniverse})`,
        );
      }
      union.add(a);
      union.add(b);
    }
    return [...union];
  });

  const cells = vennCells(games, rules.numberUniverse);
  const denom = binomial(rules.numberUniverse, rules.numbersDrawn);
  let noPrize = 0;

  enumerateSplits(cells, rules.numbersDrawn, games.length, (gameHits, weight) => {
    let constrainedMask = 0;
    for (let i = 0; i < games.length; i++) {
      if (isPrized(lottery, gameHits[i], 0)) return; // prêmio certo, independe do trevo
      if (isPrized(lottery, gameHits[i], 1)) constrainedMask |= 1 << i;
    }
    const trevoFactor =
      constrainedMask === 0
        ? 1
        : trevoAvoidanceProbability(unionsByGame, constrainedMask);
    noPrize += (weight / denom) * trevoFactor;
  });

  return Math.min(1, Math.max(0, noPrize));
}

/** P(pelo menos um jogo do lote premiar) para um lote concreto. */
export function batchAnyPrizeProbability(
  lottery: Lottery,
  games: readonly (readonly number[])[],
  trevoDuplas?: ReadonlyArray<readonly (readonly [number, number])[]>,
): number {
  return 1 - batchNoPrizeProbability(lottery, games, trevoDuplas);
}

/**
 * Chances EXATAS de um lote CONCRETO — os jogos que estão em tela, um a um.
 *
 * As células de Venn também medem a cobertura de lotes com sobreposição,
 * como os fechamentos. A comparação com duplas independentes pertence
 * exclusivamente à prévia do lote-modelo.
 */
export function concreteBatchOdds(
  lottery: Lottery,
  games: readonly (readonly number[])[],
  trevoDuplas?: ReadonlyArray<readonly (readonly [number, number])[]>,
): BatchOdds {
  if (games.length < 1 || games.length > MAX_GAMES) {
    throw new RangeError(
      `O lote precisa de 1..${MAX_GAMES} jogos (recebido: ${games.length})`,
    );
  }
  const anyPrize = batchAnyPrizeProbability(lottery, games, trevoDuplas);
  return {
    gamesCount: games.length,
    noPrizeProbability: 1 - anyPrize,
    anyPrizeProbability: anyPrize,
    // Linearidade da esperança: vale exatamente, com ou sem sobreposição.
    expectedPrizedGames: games.length * singleBetAnyPrizeProbability(lottery),
  };
}

/** Chances do lote-modelo do app: G jogos disjuntos (+ arranjo ótimo de trevos na +Milionária). */
export interface BatchOdds {
  gamesCount: number;
  /** P(pelo menos um prêmio no lote). */
  anyPrizeProbability: number;
  /** P(nenhum prêmio no lote). */
  noPrizeProbability: number;
  /** Número esperado de jogos premiados = G × p(jogo simples) — exato por linearidade. */
  expectedPrizedGames: number;
  /**
   * +Milionária: P(ao menos um prêmio) com duplas sorteadas
   * uniformemente e de forma independente entre os jogos.
   */
  anyPrizeProbabilityRepeatedDuplas?: number;
}

/** P(um jogo simples qualquer premiar) — soma das faixas, todas exclusivas. */
export function singleBetAnyPrizeProbability(lottery: Lottery): number {
  const probabilities = prizeProbabilities(lottery);
  return Object.values(probabilities).reduce((sum, p) => sum + p, 0);
}

/**
 * Chances exatas do lote-modelo do gerador: `gamesCount` jogos SEM sobreposição
 * de dezenas e, na +Milionária econômica, arranjo ótimo de trevos.
 */
export function disjointBatchOdds(lottery: Lottery, gamesCount: number): BatchOdds {
  if (!Number.isInteger(gamesCount) || gamesCount < 1 || gamesCount > MAX_GAMES) {
    throw new RangeError(
      `gamesCount deve estar em 1..${MAX_GAMES} (recebido: ${gamesCount})`,
    );
  }
  const rules = lotteryRules(lottery);
  if (gamesCount * rules.numbersPerBet > rules.numberUniverse) {
    throw new RangeError(
      `${gamesCount} jogos de ${rules.numbersPerBet} dezenas não cabem no universo de ${rules.numberUniverse}`,
    );
  }

  const canonical: number[][] = Array.from({ length: gamesCount }, (_, i) =>
    Array.from({ length: rules.numbersPerBet }, (_, j) => i * rules.numbersPerBet + j + 1),
  );
  const cells = vennCells(canonical, rules.numberUniverse);
  const denom = binomial(rules.numberUniverse, rules.numbersDrawn);
  const usesTrevos = rules.trevoUniverse > 0;
  const pairs = usesTrevos ? optimalTrevoPairs(gamesCount) : [];
  const missesIndependentPair =
    binomial(rules.trevoUniverse - rules.trevosDrawn, rules.trevosPerBet) /
    binomial(rules.trevoUniverse, rules.trevosPerBet);

  let noPrize = 0;
  let noPrizeRepeated = 0;
  enumerateSplits(cells, rules.numbersDrawn, gamesCount, (gameHits, weight) => {
    let constrainedMask = 0;
    for (let i = 0; i < gamesCount; i++) {
      if (isPrized(lottery, gameHits[i], 0)) return;
      if (isPrized(lottery, gameHits[i], 1)) constrainedMask |= 1 << i;
    }
    const frequency = weight / denom;
    noPrize += frequency * trevoAvoidanceProbability(pairs, constrainedMask);
    noPrizeRepeated += frequency * missesIndependentPair ** popcount(constrainedMask);
  });

  const single = singleBetAnyPrizeProbability(lottery);
  return {
    gamesCount,
    noPrizeProbability: noPrize,
    anyPrizeProbability: 1 - noPrize,
    expectedPrizedGames: gamesCount * single,
    ...(usesTrevos ? { anyPrizeProbabilityRepeatedDuplas: 1 - noPrizeRepeated } : {}),
  };
}

function popcount(mask: number): number {
  let count = 0;
  while (mask) {
    mask &= mask - 1;
    count++;
  }
  return count;
}

/**
 * Núcleo geométrico da função acima, exposto para lotes CONCRETOS: dado o
 * P(nenhum prêmio) de qualquer lote (ex.: `concreteBatchOdds` de um lote em
 * tela), quantos concursos independentes — repetindo o mesmo lote — atingem o
 * alvo de "pelo menos um prêmio mínimo". Fórmula exata: n = ⌈log(1-alvo) / log(P-sem-prêmio)⌉.
 */
export function concursosForNoPrize(
  noPrizeProbability: number,
  targetProbability: number,
): number {
  if (!Number.isFinite(noPrizeProbability) || noPrizeProbability <= 0 || noPrizeProbability >= 1) {
    throw new RangeError('noPrizeProbability deve estar estritamente entre 0 e 1');
  }
  if (!Number.isFinite(targetProbability) || targetProbability <= 0 || targetProbability >= 1) {
    throw new RangeError('targetProbability deve estar estritamente entre 0 e 1');
  }
  return Math.max(
    1,
    Math.ceil(Math.log(1 - targetProbability) / Math.log(noPrizeProbability)),
  );
}

/**
 * Quantos CONCURSOS independentes são necessários para atingir a probabilidade
 * alvo de "pelo menos um prêmio mínimo", jogando o lote-modelo de `gamesCount`
 * jogos em cada concurso. Delegação direta ao núcleo `concursosForNoPrize`.
 */
export function concursosNeededForTarget(
  lottery: Lottery,
  gamesCount: number,
  targetProbability: number,
): number {
  const { noPrizeProbability } = disjointBatchOdds(lottery, gamesCount);
  return concursosForNoPrize(noPrizeProbability, targetProbability);
}
