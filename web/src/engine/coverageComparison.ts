/**
 * Chance exata de um lote ter algum prêmio, comparada com a de um lote com a
 * mesma quantidade de jogos sem dezenas repetidas.
 *
 * O fechamento concentra prêmios quando as dezenas marcadas saem. A comparação
 * mostra o outro lado: repetir dezenas reduz a chance de ganhar alguma coisa.
 */
import { Lottery, MAX_GAMES, MIN_GAMES, TrevoStrategy } from '../types/domain';
import { batchAnyPrizeProbability, disjointBatchOdds } from './batchOdds';
import { closureCost, closureTable, offeredGuarantees } from './closureDesigner';
import { allTrevoPairs } from './gameGenerator';
import { binomial } from './hypergeometric';
import { isPrized, lotteryRules } from './prizeRules';
import { optimalTrevoPairs } from './trevoCoverage';

/** Duplas de trevos de cada jogo, na ordem dos jogos. */
export type GameTrevos = ReadonlyArray<readonly (readonly [number, number])[]>;

/** Até este total de dezenas distintas a conta enumera as que podem sair. */
const MAX_UNION = 20;

export interface BatchCoverage {
  gamesCount: number;
  /** Apostas pagas: na +Milionária, uma por dupla de trevos. */
  betsCount: number;
  /** Custo em reais. Vale para o lote dado e para o comparado. */
  cost: number;
  /** Chance exata de ao menos um prêmio no lote dado. */
  anyPrize: number;
  /**
   * A mesma chance num lote de mesmo tamanho sem dezenas repetidas. `null`
   * quando os jogos não cabem no volante sem repetir.
   */
  disjointAnyPrize: number | null;
}

/**
 * Duplas para os jogos de um fechamento, uma por jogo: o melhor arranjo até 8
 * jogos; acima disso, o arranjo de 8 se repete.
 */
export function closureTrevos(gamesCount: number): [number, number][] {
  if (gamesCount <= MAX_GAMES) return optimalTrevoPairs(gamesCount);
  const pairs = optimalTrevoPairs(MAX_GAMES);
  return Array.from({ length: gamesCount }, (_, i) => pairs[i % pairs.length]);
}

/**
 * Chance exata de um lote qualquer, enumerando quais das suas dezenas saem.
 * Não tem limite de jogos, só de dezenas distintas.
 */
function anyPrizeByUnion(
  lottery: Lottery,
  games: readonly (readonly number[])[],
  union: readonly number[],
  trevos?: GameTrevos,
): number {
  const rules = lotteryRules(lottery);
  const position = new Map(union.map((n, i) => [n, i]));
  const masks = games.map((game) => game.reduce((m, n) => m | (1 << position.get(n)!), 0));
  const drawPairs = trevos ? allTrevoPairs(lottery) : [];
  // Para cada jogo e cada dupla sorteável, o máximo de trevos que o jogo acerta.
  const trevoHits = (trevos ?? []).map((own) =>
    drawPairs.map((drawn) =>
      Math.max(0, ...own.map((pair) => pair.filter((t) => drawn.includes(t)).length)),
    ),
  );
  const hitCount = (mask: number): number => {
    let count = 0;
    for (let rest = mask; rest; rest &= rest - 1) count++;
    return count;
  };

  let prized = 0;
  const visit = (subset: number, size: number, start: number): void => {
    const weight = binomial(rules.numberUniverse - union.length, rules.numbersDrawn - size);
    if (weight > 0) {
      const hits = masks.map((mask) => hitCount(mask & subset));
      if (hits.some((h) => isPrized(lottery, h, 0))) prized += weight;
      else if (drawPairs.length > 0) {
        const winning = drawPairs.filter((_, d) =>
          hits.some((h, g) => isPrized(lottery, h, trevoHits[g][d])),
        ).length;
        prized += (weight * winning) / drawPairs.length;
      }
    }
    if (size === rules.numbersDrawn) return;
    for (let i = start; i < union.length; i++) visit(subset | (1 << i), size + 1, i + 1);
  };
  visit(0, 0, 0);
  return prized / binomial(rules.numberUniverse, rules.numbersDrawn);
}

/** Lote sem dezenas repetidas, sem trevos: produto dos polinômios de perda. */
function disjointWithoutTrevos(lottery: Lottery, count: number): number {
  const { numberUniverse, numbersDrawn, numbersPerBet } = lotteryRules(lottery);
  const rest = numberUniverse - count * numbersPerBet;
  let losing = Array.from({ length: numbersDrawn + 1 }, (_, h) => binomial(rest, h));
  for (let game = 0; game < count; game++) {
    const next = new Array<number>(numbersDrawn + 1).fill(0);
    for (let hits = 0; hits <= Math.min(numbersPerBet, numbersDrawn); hits++) {
      if (isPrized(lottery, hits, 0)) continue;
      for (let degree = hits; degree <= numbersDrawn; degree++) {
        next[degree] += losing[degree - hits] * binomial(numbersPerBet, hits);
      }
    }
    losing = next;
  }
  return 1 - losing[numbersDrawn] / binomial(numberUniverse, numbersDrawn);
}

/**
 * Chance do lote sem dezenas repetidas com `count` jogos e `duplas` duplas de
 * trevos por jogo (0 sem trevos; 1 ou todas na +Milionária). `null` se não couber.
 */
function disjointAnyPrize(lottery: Lottery, count: number, duplas: number): number | null {
  const { numberUniverse, numbersPerBet, trevoUniverse } = lotteryRules(lottery);
  if (count * numbersPerBet > numberUniverse) return null;
  if (trevoUniverse === 0) return disjointWithoutTrevos(lottery, count);
  if (count > MAX_GAMES) return null;
  if (duplas === 1) return disjointBatchOdds(lottery, count).anyPrizeProbability;
  const all = allTrevoPairs(lottery);
  if (duplas !== all.length) return null;
  const games = Array.from({ length: count }, (_, i) =>
    Array.from({ length: numbersPerBet }, (_, j) => i * numbersPerBet + j + 1),
  );
  return batchAnyPrizeProbability(lottery, games, games.map(() => all));
}

/**
 * Compara o lote dado com o lote sem repetição de mesmo tamanho.
 *
 * @param trevos obrigatório na +Milionária: as duplas de cada jogo, com a mesma
 *   quantidade em todos (1, ou as 15) para haver comparação.
 */
export function compareBatchCoverage(
  lottery: Lottery,
  games: readonly (readonly number[])[],
  trevos?: GameTrevos,
): BatchCoverage {
  if (games.length === 0) throw new RangeError('O lote precisa de pelo menos 1 jogo');
  const usesTrevos = lotteryRules(lottery).trevoUniverse > 0;
  if (usesTrevos !== (trevos !== undefined) || (trevos && trevos.length !== games.length)) {
    throw new RangeError('Informe as duplas de trevos de cada jogo só na +Milionária');
  }
  const betsCount = trevos ? trevos.reduce((sum, own) => sum + own.length, 0) : games.length;
  const union = [...new Set(games.flat())];
  const anyPrize =
    union.length <= MAX_UNION
      ? anyPrizeByUnion(lottery, games, union, trevos)
      : batchAnyPrizeProbability(lottery, games, trevos);
  const duplas = trevos ? trevos[0].length : 0;
  const uniform = !trevos || trevos.every((own) => own.length === duplas);
  return {
    gamesCount: games.length,
    betsCount,
    cost: closureCost(betsCount, lottery),
    anyPrize,
    disjointAnyPrize: uniform ? disjointAnyPrize(lottery, games.length, duplas) : null,
  };
}

export interface BudgetClosure extends BatchCoverage {
  /** Dezenas 1..v. Trocar os rótulos não muda a chance nem a garantia. */
  pool: number[];
  guarantee: number;
  games: number[][];
  trevos?: [number, number][][];
}

export interface BudgetCoverage {
  /** Lote sem repetição com a quantidade de jogos pedida. */
  disjoint: { gamesCount: number; betsCount: number; cost: number; anyPrize: number };
  /** Melhor fechamento que cabe nessa quantidade de jogos; `null` se não houver. */
  closure: BudgetClosure | null;
}

/**
 * Para a quantidade de jogos do backtest: o lote sem repetição e, entre os
 * fechamentos com até essa quantidade de jogos, o de maior chance de algum
 * prêmio. O fechamento vem com a própria comparação, no tamanho dele.
 */
export function coverageForBudget(
  lottery: Lottery,
  gamesPerContest: number,
  trevoStrategy: TrevoStrategy,
): BudgetCoverage {
  if (!Number.isInteger(gamesPerContest) || gamesPerContest < MIN_GAMES || gamesPerContest > MAX_GAMES) {
    throw new RangeError(`A quantidade de jogos deve estar em ${MIN_GAMES}..${MAX_GAMES}`);
  }
  const { numbersPerBet, maxSelection, trevoUniverse } = lotteryRules(lottery);
  const allDuplas = trevoUniverse > 0 && trevoStrategy === TrevoStrategy.COBERTURA_TOTAL;
  const duplas = trevoUniverse === 0 ? 0 : allDuplas ? allTrevoPairs(lottery).length : 1;
  const betsCount = gamesPerContest * Math.max(1, duplas);

  let closure: BudgetClosure | null = null;
  for (const guarantee of offeredGuarantees(lottery)) {
    for (let size = numbersPerBet + 1; size <= maxSelection; size++) {
      const table = closureTable(size, numbersPerBet, guarantee);
      if (!table || table.length > gamesPerContest) continue;
      const games = table.map((block) => block.map((position) => position + 1));
      const trevos =
        trevoUniverse === 0
          ? undefined
          : allDuplas
            ? games.map(() => allTrevoPairs(lottery))
            : closureTrevos(games.length).map((pair) => [pair]);
      const coverage = compareBatchCoverage(lottery, games, trevos);
      if (closure && coverage.anyPrize <= closure.anyPrize) continue;
      const pool = Array.from({ length: size }, (_, i) => i + 1);
      closure = { ...coverage, pool, guarantee, games, ...(trevos ? { trevos } : {}) };
    }
  }

  return {
    disjoint: {
      gamesCount: gamesPerContest,
      betsCount,
      cost: closureCost(betsCount, lottery),
      anyPrize: disjointAnyPrize(lottery, gamesPerContest, duplas)!,
    },
    closure,
  };
}
