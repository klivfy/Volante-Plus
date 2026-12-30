import { describe, expect, it } from 'vitest';
import {
  GeneratedGame,
  Lottery,
  MAX_GAMES,
  MIN_GAMES,
  NumberPerformance,
  PerformanceTier,
  TrevoStrategy,
} from '../../types/domain';
import {
  STRATEGY_LABEL,
  allTrevoPairs,
  createBatchGenerator,
  generateGames,
} from '../gameGenerator';
import { unpopularityPenalty } from '../unpopularity';
import { createSeededRandom } from '../random';

/**
 * Desempenho sintético: o teste dita o peso de cada dezena, então a
 * distribuição esperada é conhecida de antemão.
 */
function performances(
  universe: number,
  weightOf: (n: number) => number = () => 1,
): NumberPerformance[] {
  const rows = Array.from({ length: universe }, (_, index) => {
    const number = index + 1;
    return { number, weight: weightOf(number) };
  }).sort((a, b) => b.weight - a.weight || a.number - b.number);

  const topCut = Math.ceil(rows.length * 0.4);
  const midCut = topCut + Math.ceil(rows.length * 0.3);

  return rows.map((row, index) => ({
    number: row.number,
    hitCount: 0,
    simulatedHitRate: 0,
    weight: row.weight,
    tier: (index < topCut ? 'top' : index < midCut ? 'mid' : 'low') as PerformanceTier,
  }));
}

const megaPerformances = () => performances(60);
const milionariaPerformances = () => performances(50);

function trevoPerformances(weightOf: (n: number) => number = () => 1): NumberPerformance[] {
  return performances(6, weightOf);
}

const seeded = (seed = 42) => ({
  random: createSeededRandom(seed),
  strategy: 'FREQUENCY_TIERS' as const,
});

function allNumbers(games: GeneratedGame[]): number[] {
  return games.flatMap((game) => game.numbers);
}

describe('generateGames — validação de limites', () => {
  it('aceita a faixa MIN_GAMES..MAX_GAMES', () => {
    for (let count = MIN_GAMES; count <= MAX_GAMES; count++) {
      const batch = generateGames(Lottery.MEGA_SENA, count, megaPerformances(), seeded());
      expect(batch.games).toHaveLength(count);
    }
  });

  it('rejeita contagem fora da faixa', () => {
    for (const count of [MIN_GAMES - 1, MAX_GAMES + 1, 0, -3]) {
      expect(() =>
        generateGames(Lottery.MEGA_SENA, count, megaPerformances(), seeded()),
      ).toThrow(RangeError);
    }
  });

  it('rejeita contagem não inteira', () => {
    expect(() =>
      generateGames(Lottery.MEGA_SENA, 2.5, megaPerformances(), seeded()),
    ).toThrow(RangeError);
  });

  it('rejeita desempenho vazio', () => {
    expect(() => generateGames(Lottery.MEGA_SENA, 3, [], seeded())).toThrow(RangeError);
  });

  it('rejeita desempenho insuficiente para formar um jogo', () => {
    const cinco = megaPerformances().slice(0, 5);
    expect(() => generateGames(Lottery.MEGA_SENA, 2, cinco, seeded())).toThrow(RangeError);
  });

  it('descarta dezenas fora do universo da loteria', () => {
    // 60 dezenas analisadas, mas a +Milionária só vai até 50.
    const batch = generateGames(
      Lottery.MAIS_MILIONARIA,
      MAX_GAMES,
      megaPerformances(),
      seeded(),
    );
    expect(batch.performancesSnapshot).toHaveLength(50);
    expect(allNumbers(batch.games).every((n) => n >= 1 && n <= 50)).toBe(true);
  });
});

describe('generateGames — forma do jogo', () => {
  it('produz 6 dezenas distintas e em ordem crescente', () => {
    const batch = generateGames(Lottery.MEGA_SENA, MAX_GAMES, megaPerformances(), seeded());

    for (const game of batch.games) {
      expect(game.numbers).toHaveLength(6);
      expect(new Set(game.numbers).size).toBe(6);
      expect([...game.numbers].sort((a, b) => a - b)).toEqual(game.numbers);
      expect(game.numbers.every((n) => n >= 1 && n <= 60)).toBe(true);
    }
  });

  it('não repete nenhuma dezena entre os jogos do lote', () => {
    // A garantia central da v2.1: 4 jogos × 6 dezenas = 24 dezenas distintas.
    for (let seed = 1; seed <= 30; seed++) {
      const batch = generateGames(Lottery.MEGA_SENA, MAX_GAMES, megaPerformances(), seeded(seed));
      const todas = allNumbers(batch.games);

      expect(todas).toHaveLength(MAX_GAMES * 6);
      expect(new Set(todas).size).toBe(MAX_GAMES * 6);
    }
  });

  it('limita o lote às dezenas disponíveis em vez de devolver jogo incompleto', () => {
    // 15 dezenas elegíveis sustentam 2 jogos (15 / 6); o 3º sairia com 3
    // dezenas se o teto não existisse.
    const source = performances(60).slice(0, 15);
    const batch = generateGames(Lottery.MEGA_SENA, MAX_GAMES, source, seeded());

    expect(batch.games).toHaveLength(2);
    for (const game of batch.games) {
      expect(game.numbers).toHaveLength(6);
    }
    expect(new Set(allNumbers(batch.games)).size).toBe(12);
  });

  it('rotula o lote como Backtest-Driven e guarda o snapshot', () => {
    const batch = generateGames(Lottery.MEGA_SENA, 2, megaPerformances(), seeded());

    expect(batch.strategyLabel).toBe(STRATEGY_LABEL);
    expect(batch.lottery).toBe(Lottery.MEGA_SENA);
    expect(batch.performancesSnapshot).toHaveLength(60);
    expect(batch.sourcePool).toBeUndefined();
  });

  it('é reprodutível com a mesma semente', () => {
    const a = generateGames(Lottery.MEGA_SENA, MAX_GAMES, megaPerformances(), seeded(7));
    const b = generateGames(Lottery.MEGA_SENA, MAX_GAMES, megaPerformances(), seeded(7));
    const c = generateGames(Lottery.MEGA_SENA, MAX_GAMES, megaPerformances(), seeded(8));

    expect(a.games).toEqual(b.games);
    expect(a.games).not.toEqual(c.games);
  });

  it('funciona sem RNG injetado (crypto ou Math.random)', () => {
    const batch = generateGames(Lottery.MEGA_SENA, 3, megaPerformances());

    expect(batch.games).toHaveLength(3);
    expect(batch.games.every((game) => game.numbers.length === 6)).toBe(true);
  });

  it('não repete jogos num lote com universo cheio', () => {
    for (let seed = 0; seed < 30; seed++) {
      const batch = generateGames(Lottery.MEGA_SENA, MAX_GAMES, megaPerformances(), seeded(seed));
      const signatures = batch.games.map((game) => game.numbers.join('-'));
      expect(new Set(signatures).size).toBe(MAX_GAMES);
    }
  });

  it('entrega um único jogo quando o pool só dá para uma combinação', () => {
    // Exatamente 6 dezenas elegíveis: só existe uma combinação possível. Antes
    // da v2.1 o lote repetia essa combinação `count` vezes; com deduplicação
    // absoluta repetir seria justamente o que a regra proíbe, então o lote sai
    // com um jogo só.
    const batch = generateGames(Lottery.MEGA_SENA, 3, megaPerformances(), {
      ...seeded(),
      pool: [1, 2, 3, 4, 5, 6],
    });

    expect(batch.games).toHaveLength(1);
    expect(batch.games[0].numbers).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('generateGames — distribuição por tiers', () => {
  it('tira ~70% das dezenas do tier top, ~20% do mid e ~10% do low', () => {
    // Pesos estritamente decrescentes: o ranking por peso é o próprio número,
    // então o tier gravado pelo helper reflete o recorte 40/30/30. Pesos
    // iguais degenerariam em tier único (ver teste de degeneração).
    const source = performances(60, (n) => 61 - n);
    const tierOf = new Map(source.map((p) => [p.number, p.tier]));
    const tally: Record<PerformanceTier, number> = { top: 0, mid: 0, low: 0 };
    // Com 8 jogos, as 24 dezenas do tier top cobririam no máximo metade das vagas.
    const count = 4;

    for (let seed = 0; seed < 300; seed++) {
      const batch = generateGames(Lottery.MEGA_SENA, count, source, seeded(seed));
      for (const number of allNumbers(batch.games)) {
        tally[tierOf.get(number)!]++;
      }
    }

    const total = tally.top + tally.mid + tally.low;
    expect(total).toBe(300 * count * 6);
    expect(tally.top / total).toBeGreaterThan(0.62);
    expect(tally.top / total).toBeLessThan(0.78);
    expect(tally.mid / total).toBeGreaterThan(0.14);
    expect(tally.mid / total).toBeLessThan(0.26);
    expect(tally.low / total).toBeGreaterThan(0.05);
    expect(tally.low / total).toBeLessThan(0.16);
  });

  it('favorece as dezenas de maior peso dentro do mesmo tier', () => {
    // 1 domina o tier top; 2..24 dividem o resto do peso.
    const source = performances(60, (n) => (n === 1 ? 100 : n <= 24 ? 1 : 0.01));
    const counts = new Map<number, number>();
    const lotes = 200;
    const count = 4;

    for (let seed = 0; seed < lotes; seed++) {
      const batch = generateGames(Lottery.MEGA_SENA, count, source, seeded(seed));
      for (const number of allNumbers(batch.games)) {
        counts.set(number, (counts.get(number) ?? 0) + 1);
      }
    }

    // Sob deduplicação absoluta uma dezena entra no máximo uma vez por lote, de
    // modo que o peso não se converte em repetição — converte-se em presença.
    // A dezena dominante comparece em praticamente todo lote; uma dezena comum
    // do mesmo tier disputa as vagas restantes com as outras 23.
    expect(counts.get(1)!).toBeGreaterThan(lotes * 0.95);
    expect(counts.get(1)!).toBeGreaterThan(counts.get(2) ?? 0);
  });

  it('degenera em sorteio uniforme quando todos os pesos são iguais', () => {
    const source = performances(60, () => 0);
    // Sem informação de peso, o sorteio não pode concentrar nas dezenas
    // baixas — o antigo viés do tier por desempate numérico (1..24 pegava
    // 70% das vagas). Porta do `GameGenerator.kt#UNINFORMATIVE_WEIGHT_SPREAD`.
    // A uniformidade se verifica no caminho puro (FREQUENCY_TIERS, sem
    // desempate): no padrão BACKTEST_TIERS o desempate de popularidade
    // desloca a distribuição para longe dos números populares por construção.
    const rnd = createSeededRandom(11);
    let low = 0;
    let total = 0;
    for (let i = 0; i < 1500; i++) {
      const options = { ...seeded(), random: rnd };
      for (const g of generateGames(Lottery.MEGA_SENA, 2, source, options).games) {
        low += g.numbers.filter((n) => n <= 24).length;
        total += 6;
      }
    }
    // Esperado uniforme: 24/60 = 0,4. O viés antigo dava ~0,7.
    expect(low / total).toBeGreaterThan(0.3);
    expect(low / total).toBeLessThan(0.5);

    const batch = generateGames(Lottery.MEGA_SENA, MAX_GAMES, source, seeded());

    expect(batch.games).toHaveLength(MAX_GAMES);
    for (const game of batch.games) {
      expect(new Set(game.numbers).size).toBe(6);
    }
  });
});

describe('generateGames — fechamento', () => {
  it('restringe os jogos às dezenas do volante', () => {
    const pool = [3, 9, 14, 21, 27, 33, 41, 52, 58, 60];
    const batch = generateGames(Lottery.MEGA_SENA, MAX_GAMES, megaPerformances(), {
      ...seeded(),
      pool,
    });

    expect(batch.sourcePool).toEqual([...pool].sort((a, b) => a - b));
    expect(batch.performancesSnapshot).toHaveLength(pool.length);
    expect(allNumbers(batch.games).every((n) => pool.includes(n))).toBe(true);
  });

  it('rejeita dezenas repetidas no fechamento', () => {
    expect(() =>
      generateGames(Lottery.MEGA_SENA, 2, megaPerformances(), {
        ...seeded(),
        pool: [1, 2, 3, 4, 5, 6, 6],
      }),
    ).toThrow(RangeError);
  });

  it('rejeita dezena fora do universo', () => {
    expect(() =>
      generateGames(Lottery.MEGA_SENA, 2, megaPerformances(), {
        ...seeded(),
        pool: [1, 2, 3, 4, 5, 61],
      }),
    ).toThrow(RangeError);
  });

  it('rejeita fechamento menor que um jogo', () => {
    expect(() =>
      generateGames(Lottery.MEGA_SENA, 2, megaPerformances(), {
        ...seeded(),
        pool: [1, 2, 3, 4, 5],
      }),
    ).toThrow(RangeError);
  });

  it('recalcula os tiers sobre o pool, não sobre o universo', () => {
    // Todas as dezenas do fechamento vêm do tier low do universo cheio.
    const source = performances(60, (n) => (n <= 40 ? 1 : 0.01));
    const pool = [45, 46, 47, 48, 49, 50, 51, 52];
    const batch = generateGames(Lottery.MEGA_SENA, MAX_GAMES, source, { ...seeded(), pool });

    // 8 dezenas no fechamento só sustentam 1 jogo sem repetição (8 / 6).
    expect(batch.games).toHaveLength(1);
    expect(allNumbers(batch.games).every((n) => pool.includes(n))).toBe(true);
  });
});

describe('generateGames — trevos', () => {
  it('não gera trevos na Mega-Sena', () => {
    const batch = generateGames(Lottery.MEGA_SENA, 3, megaPerformances(), seeded());
    expect(batch.games.every((game) => game.trevoDuplas === undefined)).toBe(true);
  });

  it('gera uma dupla ordenada por jogo no modo econômico', () => {
    const batch = generateGames(Lottery.MAIS_MILIONARIA, MAX_GAMES, milionariaPerformances(), {
      ...seeded(),
      trevoPerformances: trevoPerformances(),
      trevoStrategy: TrevoStrategy.ECONOMICO,
    });

    for (const game of batch.games) {
      expect(game.trevoDuplas).toHaveLength(1);
      const [a, b] = game.trevoDuplas![0];
      expect(a).toBeLessThan(b);
      expect([a, b].every((t) => t >= 1 && t <= 6)).toBe(true);
    }
  });

  it('gera as 15 duplas na cobertura total', () => {
    const batch = generateGames(Lottery.MAIS_MILIONARIA, 2, milionariaPerformances(), {
      ...seeded(),
      trevoPerformances: trevoPerformances(),
      trevoStrategy: TrevoStrategy.COBERTURA_TOTAL,
    });

    for (const game of batch.games) {
      expect(game.trevoDuplas).toHaveLength(15);
      expect(new Set(game.trevoDuplas!.map((pair) => pair.join('-'))).size).toBe(15);
    }
  });

  it('cai no fallback uniforme com desempenho de trevos incompleto', () => {
    const batch = generateGames(Lottery.MAIS_MILIONARIA, MAX_GAMES, milionariaPerformances(), {
      ...seeded(),
      trevoPerformances: trevoPerformances().slice(0, 3),
    });

    expect(batch.games.every((game) => game.trevoDuplas?.length === 1)).toBe(true);
  });

  it('favorece o trevo de maior peso', () => {
    const counts = new Map<number, number>();
    for (let seed = 0; seed < 200; seed++) {
      const batch = generateGames(Lottery.MAIS_MILIONARIA, MAX_GAMES, milionariaPerformances(), {
        ...seeded(seed),
        trevoPerformances: trevoPerformances((n) => (n === 1 ? 100 : 0.01)),
      });
      for (const game of batch.games) {
        for (const trevo of game.trevoDuplas![0]) {
          counts.set(trevo, (counts.get(trevo) ?? 0) + 1);
        }
      }
    }

    expect(counts.get(1)!).toBeGreaterThan(counts.get(6) ?? 0);
  });

  it('allTrevoPairs devolve C(6,2) = 15 duplas ordenadas', () => {
    const pairs = allTrevoPairs(Lottery.MAIS_MILIONARIA);

    expect(pairs).toHaveLength(15);
    expect(pairs.every(([a, b]) => a < b)).toBe(true);
    expect(allTrevoPairs(Lottery.MEGA_SENA)).toEqual([]);
  });
});

describe('generateGames — estratégia padrão (BACKTEST_TIERS)', () => {
  const unpopularPenalty = (games: GeneratedGame[]) =>
    games.reduce((sum, g) => sum + unpopularityPenalty(Lottery.MEGA_SENA, g.numbers), 0) / games.length;

  it('é o padrão e rotula o lote', () => {
    const batch = generateGames(Lottery.MEGA_SENA, 3, megaPerformances(), {
      random: createSeededRandom(1),
    });
    expect(batch.strategyLabel).toBe(STRATEGY_LABEL);
  });

  it('mantém os invariantes: 6 dezenas distintas, dezenas sem repetição entre jogos', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const batch = generateGames(Lottery.MEGA_SENA, 4, megaPerformances(), {
        random: createSeededRandom(seed),
      });
      const all = allNumbers(batch.games);
      expect(batch.games).toHaveLength(4);
      expect(new Set(all).size).toBe(24);
      for (const game of batch.games) {
        expect(game.numbers).toHaveLength(6);
        expect(game.numbers.every((n) => n >= 1 && n <= 60)).toBe(true);
      }
    }
  });

  it('é bem menos popular que o sorteio uniforme', () => {
    const rnd = createSeededRandom(2);
    const unpopular: GeneratedGame[] = [];
    const uniform: GeneratedGame[] = [];
    for (let i = 0; i < 300; i++) {
      unpopular.push(
        ...generateGames(Lottery.MEGA_SENA, 2, megaPerformances(), { random: rnd }).games,
      );
      const s = new Set<number>();
      while (s.size < 6) s.add(1 + rnd.nextInt(60));
      uniform.push({ numbers: [...s] });
    }
    expect(unpopularPenalty(unpopular)).toBeLessThan(unpopularPenalty(uniform) * 0.93);
  });

  it('reflete os pesos do backtest nas combinações geradas', () => {
    // Pesos extremamente enviesados para 1..10 têm de aumentar a presença
    // dessas dezenas — é exatamente o que torna o botão "Usar estes dados
    // para gerar jogos" ter efeito real na geração.
    const skewed = performances(60, (n) => (n <= 10 ? 100 : 1));
    const flat = megaPerformances();
    const share = (perf: NumberPerformance[]) => {
      const rnd = createSeededRandom(9);
      let low = 0;
      let total = 0;
      for (let i = 0; i < 1500; i++) {
        for (const g of generateGames(Lottery.MEGA_SENA, 2, perf, { random: rnd }).games) {
          low += g.numbers.filter((n) => n <= 10).length;
          total += 6;
        }
      }
      return low / total;
    };
    // Uniforme: 10/60 ≈ 0,167. Com pesos 100× nas dez primeiras dezenas, a
    // presença sobe bem acima disso mesmo com deduplicação absoluta.
    expect(share(skewed)).toBeGreaterThan(share(flat) + 0.2);
  });

  it('+Milionária: trevos uniformes entre 1..6', () => {
    const rnd = createSeededRandom(4);
    const counts = new Map<number, number>();
    for (let i = 0; i < 3000; i++) {
      const [game] = generateGames(Lottery.MAIS_MILIONARIA, 2, milionariaPerformances(), {
        random: rnd,
      }).games;
      for (const t of game.trevoDuplas![0]) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    const expected = (3000 * 2) / 6;
    for (let t = 1; t <= 6; t++) {
      expect(Math.abs((counts.get(t) ?? 0) - expected) / expected).toBeLessThan(0.12);
    }
  });
});

describe('generateGames — deduplicação de duplas de trevo', () => {
  it('lote de 4 jogos da +Milionária sai com 4 duplas DISTINTAS (ECONOMICO)', () => {
    const performances = Array.from({ length: 50 }, (_, i) => ({
      number: i + 1,
      hitCount: 0,
      simulatedHitRate: 0,
      weight: 1,
      tier: 'mid' as const,
    }));
    const batch = generateGames(Lottery.MAIS_MILIONARIA, 4, performances, {
      random: createSeededRandom(20261029),
    });
    expect(batch.games).toHaveLength(4);
    const keys = batch.games.map((game) => game.trevoDuplas![0].join('-'));
    expect(new Set(keys).size).toBe(4);
  });
});

describe('sequência congelada', () => {
  // Saídas do gerador antes da otimização de 29/12/2026. Mudar a ordem das
  // contas ou dos sorteios muda estes jogos e quebra a paridade com o Kotlin.
  const frozen: [Lottery, 'BACKTEST_TIERS' | 'FREQUENCY_TIERS', string[]][] = [
    [Lottery.MEGA_SENA, 'BACKTEST_TIERS', ['27 30 38 40 51 55', '35 43 45 54 57 59', '15 34 46 50 56 60']],
    [Lottery.MEGA_SENA, 'FREQUENCY_TIERS', ['8 13 21 27 30 54', '16 19 20 29 46 60', '5 10 40 49 55 57']],
    [Lottery.MAIS_MILIONARIA, 'BACKTEST_TIERS', ['8 33 40 46 48 50 3 6', '4 13 18 35 38 43 2 5', '2 16 19 30 34 49 1 4']],
    [Lottery.MAIS_MILIONARIA, 'FREQUENCY_TIERS', ['8 13 21 27 30 43 2 5', '5 19 29 46 49 50 3 4', '16 18 25 35 38 40 1 6']],
    [Lottery.QUINA, 'BACKTEST_TIERS', ['48 50 65 67 70', '39 59 60 62 76', '29 32 54 57 63']],
    [Lottery.QUINA, 'FREQUENCY_TIERS', ['8 13 21 27 30', '29 43 46 49 60', '16 50 55 57 76']],
  ];
  const universe = { [Lottery.MEGA_SENA]: 60, [Lottery.MAIS_MILIONARIA]: 50, [Lottery.QUINA]: 80 };

  it.each(frozen)('%s %s', (lottery, strategy, expected) => {
    const rows = performances(universe[lottery], (n) => ((n * 37) % 101) / 101)
      .sort((a, b) => a.number - b.number);
    const { games } = generateGames(lottery, 3, rows, { random: createSeededRandom(2026), strategy });
    expect(games.map((game) => [...game.numbers, ...(game.trevoDuplas ?? []).flat()].join(' '))).toEqual(expected);
  });

  it('o gerador preparado entrega os mesmos lotes que chamadas avulsas', () => {
    const rows = performances(50, (n) => (n % 7) + 1);
    const prepared = createSeededRandom(8);
    const single = createSeededRandom(8);
    const next = createBatchGenerator(Lottery.MAIS_MILIONARIA, 4, rows, { random: prepared });
    for (let i = 0; i < 5; i++) {
      expect(next()).toEqual(generateGames(Lottery.MAIS_MILIONARIA, 4, rows, { random: single }));
    }
  });
});
