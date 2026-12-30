import { Draw, Lottery } from '../../types/domain';
import { lotteryRules } from '../prizeRules';
import { createSeededRandom } from '../random';

/**
 * Gera um histórico sintético de concursos para uma loteria, com sorteios
 * uniformes e determinísticos (RNG semeado) — usado pelos testes dos módulos
 * de validação avançada, que precisam de dezenas/dúzias/centenas de
 * concursos para terem sentido estatístico.
 */
export function generateSyntheticHistory(
  lottery: Lottery,
  count: number,
  options: { seed?: number; startDate?: string } = {},
): Draw[] {
  const seed = options.seed ?? 42;
  const random = createSeededRandom(seed);
  const universe = lottery === Lottery.MEGA_SENA ? 60 : 50;
  const hasTrevos = lottery === Lottery.MAIS_MILIONARIA;
  const startDate = new Date(options.startDate ?? '2015-01-01');

  const draws: Draw[] = [];
  for (let i = 0; i < count; i++) {
    const numbers = new Set<number>();
    while (numbers.size < 6) {
      numbers.add(1 + random.nextInt(universe));
    }
    const trevos = hasTrevos
      ? (() => {
          const set = new Set<number>();
          while (set.size < 2) set.add(1 + random.nextInt(6));
          return [...set].sort((a, b) => a - b);
        })()
      : undefined;

    const date = new Date(startDate);
    date.setDate(date.getDate() + i * 3); // ~3 concursos por semana

    draws.push({
      lottery,
      contestNumber: i + 1,
      date: date.toISOString().slice(0, 10),
      numbers: [...numbers].sort((a, b) => a - b),
      ...(trevos ? { trevos } : {}),
    });
  }

  return draws;
}

/**
 * Sorteio sequencial sem reposição em que as dezenas 1 a 6 têm peso `bias` e
 * as outras têm peso 1. Controle positivo do teste contra o acaso.
 */
export function generateBiasedHistory(lottery: Lottery, count: number, seed: number, bias: number): Draw[] {
  const { numberUniverse, numbersDrawn } = lotteryRules(lottery);
  const random = createSeededRandom(seed);
  const weightOf = (number: number): number => (number <= 6 ? bias : 1);
  return Array.from({ length: count }, (_, index) => {
    const numbers: number[] = [];
    let total = 6 * bias + numberUniverse - 6;
    while (numbers.length < numbersDrawn) {
      let threshold = random.nextFloat() * total;
      let picked = 0;
      for (let number = 1; number <= numberUniverse && threshold >= 0; number++) {
        if (numbers.includes(number)) continue;
        threshold -= weightOf(number);
        picked = number;
      }
      numbers.push(picked);
      total -= weightOf(picked);
    }
    return {
      lottery,
      contestNumber: index + 1,
      date: new Date(Date.UTC(2000, 0, 1 + index * 3)).toISOString().slice(0, 10),
      numbers: numbers.sort((a, b) => a - b),
    };
  });
}
