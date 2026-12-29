import Dexie, { Table } from 'dexie';
import { MIN_CUTOFF_DATES } from '../engine/backtestEngine';
import { historySeedVersion, loadHistorySeed } from '../data/history';
import type { BatchCoverage } from '../engine/suggestionModel';
import { Draw, GameBatch, Lottery, NumberPerformance } from '../types/domain';

/** Origem do desempenho cacheado — usada para priorizar backtest manual sobre análise automática. */
export type PerformanceSource = 'manual' | 'auto';

/** Desempenho cacheado de uma loteria — chave primária é a própria loteria. */
export interface PerformanceRecord {
  lottery: Lottery;
  performances: NumberPerformance[];
  trevoPerformances: NumberPerformance[];
  /** ISO 8601; informativo ("atualizado em"). */
  updatedAt: string;
  /**
   * ISO 8601 opcional. Se presente e já no passado, o cache é considerado
   * expirado: `getPerformances` o descarta e devolve `undefined`, forçando um
   * recálculo. Usado para dar validade a um backtest `manual` — ver
   * `MANUAL_CACHE_TTL_MS`.
   */
  expiresAt?: string;
  /** `manual` (tela de backtesting) tem prioridade sobre `auto` (análise automática ao abrir o app). */
  source: PerformanceSource;
  /**
   * Último concurso considerado na análise. Um cache `auto` com concurso menor
   * que o último do histórico está defasado e é recalculado — sem isso a
   * análise ficaria presa ao histórico de quando foi gerada.
   */
  lastContest?: number;
}

/** Lote gerado pela pessoa: o que está em tela (`currentBatches`) ou guardado (`savedBatches`). */
export interface StoredBatch {
  id: string;
  lottery: Lottery;
  batch: GameBatch;
  /** Ausente no fechamento, que tem o contrato em `batch.closure`. */
  coverage?: BatchCoverage;
  /** Quantidade pedida; o lote pode sair menor. */
  requestedGames: number;
  /** Concurso em aberto quando o lote foi gerado; `null` se a fonte não respondeu. */
  contest: number | null;
  /** ISO 8601. */
  createdAt: string;
  /** ISO 8601; só nos lotes guardados. */
  savedAt?: string;
  /** Aposta registrada pela pessoa. Ausente: o lote foi guardado, mas o app não sabe se foi apostado. */
  bet?: BatchBet;
  /** Concurso cujo resultado a pessoa já viu na conferência deste lote. */
  resultSeen?: number;
}

export interface BatchBet {
  /** Concurso apostado; pode não ser o que estava em aberto na geração. */
  contest: number;
  /** Dia da aposta, `aaaa-mm-dd`. */
  date: string;
  /** Total pago, em reais. */
  paid: number;
  /** Total recebido, em reais. Ausente enquanto a pessoa não informa. */
  received?: number;
}

/** Par chave/valor genérico — hoje só guarda a flag de seed já aplicado. */
export interface ConfigRecord {
  key: string;
  value: string;
}

const HISTORY_SEED_KEY = 'historySeedVersion';
const ALL_LOTTERIES = Object.values(Lottery);

/**
 * Validade padrão de um cache `manual`: 24h. O histórico é ressincronizado com
 * frequência, então um backtest manual "colado" no cache indefinidamente
 * ficaria defasado em relação aos concursos novos. Passado esse prazo o cache
 * expira e a análise `auto` volta a valer.
 */
export const MANUAL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

class VolanteDatabase extends Dexie {
  draws!: Table<Draw, [Lottery, number]>;
  performances!: Table<PerformanceRecord, Lottery>;
  config!: Table<ConfigRecord, string>;
  currentBatches!: Table<StoredBatch, Lottery>;
  savedBatches!: Table<StoredBatch, string>;

  constructor() {
    super('volante-plus');
    this.version(1).stores({
      // Chave primária composta [lottery+contestNumber] — upsert natural ao
      // ressincronizar. Índice extra [lottery+date] para o corte
      // treino/validação do backtesting; `lottery` sozinho para listar todo
      // o histórico de uma loteria sem depender do número do concurso.
      draws: '[lottery+contestNumber], [lottery+date], lottery',
      performances: 'lottery',
      config: 'key',
    });
    // Só acrescenta tabelas: as da versão 1 seguem como estão, sem migração.
    this.version(2).stores({
      currentBatches: 'lottery',
      savedBatches: 'id, lottery',
    });
  }
}

export const db = new VolanteDatabase();

const seeding = new Map<Lottery, Promise<void>>();

/** Marca o seed embutido como já aplicado — para testes que isolam o CRUD do seed. */
export async function markHistorySeeded(): Promise<void> {
  await db.config.put({ key: HISTORY_SEED_KEY, value: historySeedVersion() });
}

/**
 * Remove do banco os concursos SINTÉTICOS que versões anteriores gravaram como
 * "seed offline". Só apaga linhas idênticas à fixture (mesmo concurso, data e
 * dezenas): nunca toca em dado real sincronizado.
 */
async function purgeSyntheticFixture(lottery: Lottery): Promise<void> {
  const { getSyntheticFixture } = await import('../data/syntheticFixture');
  for (const fake of getSyntheticFixture(lottery)) {
    const row = await db.draws.get([lottery, fake.contestNumber]);
    if (
      row &&
      row.date === fake.date &&
      JSON.stringify(row.numbers) === JSON.stringify(fake.numbers)
    ) {
      await db.draws.delete([lottery, fake.contestNumber]);
    }
  }
}

const seedKey = (lottery: Lottery): string => `${HISTORY_SEED_KEY}:${lottery}`;

async function isSeeded(lottery: Lottery): Promise<boolean> {
  const version = historySeedVersion();
  const [all, one] = await db.config.bulkGet([HISTORY_SEED_KEY, seedKey(lottery)]);
  return all?.value === version || one?.value === version;
}

async function applyHistorySeed(lottery: Lottery): Promise<void> {
  if (await isSeeded(lottery)) return;

  await purgeSyntheticFixture(lottery);
  const have = new Set(
    (await db.draws.where('lottery').equals(lottery).primaryKeys()).map(
      (key) => (key as unknown as [Lottery, number])[1],
    ),
  );
  const missing = (await loadHistorySeed(lottery)).filter((d) => !have.has(d.contestNumber));
  if (missing.length > 0) {
    try {
      // `bulkAdd`, não `bulkPut`: o seed só PREENCHE o que falta e nunca
      // sobrescreve um concurso que a sincronização já trouxe.
      await db.draws.bulkAdd(missing);
    } catch (error) {
      if ((error as { name?: string }).name !== 'BulkError') throw error;
      // Outra aba/sincronização inseriu alguns no meio do caminho: o resto entrou.
    }
  }
  await db.config.put({ key: seedKey(lottery), value: historySeedVersion() });
}

/**
 * Garante que o banco tenha o histórico embutido (`data/history`), completo do
 * concurso 1 ao último da geração do seed, sem sobrescrever o que já foi
 * sincronizado. Roda uma vez por modalidade e versão do seed. Com `lottery`,
 * carrega só o arquivo daquela modalidade: abrir a home na Mega-Sena não paga
 * pelo histórico da Quina. Também limpa a fixture sintética de versões antigas.
 */
export async function seedIfEmpty(lottery?: Lottery): Promise<void> {
  for (const each of lottery ? [lottery] : ALL_LOTTERIES) {
    let pending = seeding.get(each);
    if (!pending) {
      pending = applyHistorySeed(each).finally(() => seeding.delete(each));
      seeding.set(each, pending);
    }
    await pending;
  }
}

/** Maior concurso salvo da loteria, ou `null` se não houver nenhum. */
export async function getLastContest(lottery: Lottery): Promise<number | null> {
  const last = await db.draws
    .where('[lottery+contestNumber]')
    .between([lottery, 0], [lottery, Number.MAX_SAFE_INTEGER], true, true)
    .last();
  return last ? last.contestNumber : null;
}

/** Números de concurso salvos da loteria (para achar lacunas). */
export async function getStoredContests(lottery: Lottery): Promise<Set<number>> {
  const keys = await db.draws.where('lottery').equals(lottery).primaryKeys();
  return new Set(keys.map((key) => (key as unknown as [Lottery, number])[1]));
}

/** Insere ou atualiza concursos (upsert pela chave composta). */
export async function saveDraws(draws: Draw[]): Promise<void> {
  await db.draws.bulkPut(draws);
}

/** Histórico completo de uma loteria, ordenado por concurso crescente. */
export async function getDraws(lottery: Lottery): Promise<Draw[]> {
  await seedIfEmpty(lottery);
  return db.draws.where('lottery').equals(lottery).sortBy('contestNumber');
}

/**
 * Concursos com `date >= minDate && date <= cutoffDate` — janela de treino do backtesting.
 * Datas são strings ISO (`yyyy-MM-dd`), então a comparação lexicográfica do
 * índice composto já reflete a ordem cronológica correta.
 * `minDate` é o piso histórico absoluto por modalidade (ver `MIN_CUTOFF_DATES`).
 */
export async function getDrawsUpTo(lottery: Lottery, cutoffDate: string): Promise<Draw[]> {
  await seedIfEmpty(lottery);
  const minDate = MIN_CUTOFF_DATES[lottery];
  return db.draws
    .where('[lottery+date]')
    .between([lottery, minDate], [lottery, cutoffDate], true, true)
    .sortBy('contestNumber');
}

/** Concursos com `date > cutoffDate` — janela de validação do backtesting. */
export async function getDrawsAfter(lottery: Lottery, cutoffDate: string): Promise<Draw[]> {
  await seedIfEmpty(lottery);
  return db.draws
    .where('[lottery+date]')
    .between([lottery, cutoffDate], [lottery, '￿'], false, true)
    .sortBy('contestNumber');
}

/**
 * Substitui o desempenho cacheado da loteria.
 *
 * `source` define a prioridade: um cache `manual` (backtesting explícito do
 * usuário) nunca é sobrescrito por uma análise `auto` (rodada automaticamente
 * ao abrir o app) — só por outro `manual`, ou explicitamente via
 * `force: true`.
 */
export async function savePerformances(
  lottery: Lottery,
  performances: NumberPerformance[],
  trevoPerformances: NumberPerformance[] = [],
  options: { source?: PerformanceSource; force?: boolean; ttlMs?: number; lastContest?: number } = {},
): Promise<void> {
  const { source = 'auto', force = false, ttlMs } = options;

  if (!force && source === 'auto') {
    const existing = await db.performances.get(lottery);
    if (existing?.source === 'manual') {
      return;
    }
  }

  // Um backtest `manual` ganha validade padrão (`MANUAL_CACHE_TTL_MS`) para não
  // ficar "colado" indefinidamente; `ttlMs` sobrescreve, e a análise `auto`
  // não expira sozinha (é sempre recalculável na próxima abertura).
  const effectiveTtl = ttlMs ?? (source === 'manual' ? MANUAL_CACHE_TTL_MS : undefined);
  const expiresAt =
    effectiveTtl === undefined ? undefined : new Date(Date.now() + effectiveTtl).toISOString();

  await db.performances.put({
    lottery,
    performances,
    trevoPerformances,
    source,
    updatedAt: new Date().toISOString(),
    expiresAt,
    ...(options.lastContest === undefined ? {} : { lastContest: options.lastContest }),
  });
}

/**
 * Desempenho cacheado da loteria, ou `undefined` se nunca foi calculado/salvo
 * — ou se o cache expirou (`expiresAt` no passado), caso em que o registro é
 * descartado antes de retornar.
 */
export async function getPerformances(lottery: Lottery): Promise<PerformanceRecord | undefined> {
  const record = await db.performances.get(lottery);
  if (record?.expiresAt && Date.parse(record.expiresAt) <= Date.now()) {
    await db.performances.delete(lottery);
    return undefined;
  }
  return record;
}

/** Remove o desempenho cacheado da loteria — usado para limpar um backtest manual. */
export async function clearPerformances(lottery: Lottery): Promise<void> {
  await db.performances.delete(lottery);
}
