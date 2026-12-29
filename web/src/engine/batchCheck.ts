import { Draw, GameBatch } from '../types/domain';
import { classifyHits, hasTrevos, PrizeTier, prizeTiers } from './prizeRules';

/** Conferência de um jogo com o resultado oficial. */
export interface GameCheck {
  /** Dezenas do jogo que saíram. */
  hits: number[];
  /** Trevos do jogo que saíram, sem repetir; vazio nas loterias sem trevo. */
  trevoHits: number[];
  /** Faixa premiada de cada aposta do jogo (uma por dupla de trevos). Sem prêmio, vazio. */
  tiers: PrizeTier[];
}

export interface BatchCheck {
  /** Na ordem dos jogos do lote. */
  games: GameCheck[];
  /** Apostas premiadas por faixa, da mais alta para a mais baixa. */
  tierCounts: { tier: PrizeTier; count: number }[];
  prizedBets: number;
  /** Maior número de dezenas acertadas em um jogo. */
  bestHits: number;
}

/**
 * Confere os jogos de um lote com um concurso. Só compara dezenas: não diz
 * quanto cada faixa pagou nem se a aposta foi feita.
 *
 * @throws RangeError quando o concurso é de outra modalidade.
 */
export function checkBatch(batch: GameBatch, draw: Draw): BatchCheck {
  if (batch.lottery !== draw.lottery) {
    throw new RangeError('O lote e o concurso são de modalidades diferentes');
  }
  const numbers = new Set(draw.numbers);
  const trevos = new Set(draw.trevos ?? []);
  const withTrevos = hasTrevos(batch.lottery);

  const games = batch.games.map((game): GameCheck => {
    const hits = game.numbers.filter((number) => numbers.has(number));
    const pairs = withTrevos ? game.trevoDuplas ?? [] : [];
    const tiers = withTrevos
      ? pairs.map((pair) => classifyHits(batch.lottery, hits.length, pair.filter((trevo) => trevos.has(trevo)).length))
      : [classifyHits(batch.lottery, hits.length)];
    return {
      hits,
      trevoHits: [...new Set(pairs.flat())].filter((trevo) => trevos.has(trevo)).sort((a, b) => a - b),
      tiers: tiers.filter((tier) => tier !== null),
    };
  });

  const won = games.flatMap((game) => game.tiers);
  return {
    games,
    tierCounts: prizeTiers(batch.lottery)
      .map((tier) => ({ tier, count: won.filter(({ key }) => key === tier.key).length }))
      .filter(({ count }) => count > 0),
    prizedBets: won.length,
    bestHits: Math.max(0, ...games.map((game) => game.hits.length)),
  };
}
