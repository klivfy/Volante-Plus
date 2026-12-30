import { describe, expect, it } from 'vitest';
import { syntheticDraws } from '../../engine/unifiedResult';
import { loadHistorySeed } from '../../data/history';
import { Lottery } from '../../types/domain';
import { computeUnifiedTask, UnifiedRequest } from '../unifiedResult.worker';
import {
  runUnifiedQueue,
  unifiedWorkerCount,
  UnifiedProgress,
  UnifiedWorkerLike,
} from '../unifiedResultQueue';

/** Worker falso que calcula de verdade, depois de devolver o controle. */
class FakeWorker implements UnifiedWorkerLike {
  onmessage: UnifiedWorkerLike['onmessage'] = null;
  onerror: UnifiedWorkerLike['onerror'] = null;
  terminated = false;
  posts = 0;

  /** `failAt`: em qual pedido ele quebra, contado de 1. */
  constructor(private readonly failAt = Infinity, private readonly how: 'error' | 'reply' = 'error') {}

  postMessage(request: UnifiedRequest): void {
    const post = ++this.posts;
    queueMicrotask(() => {
      if (this.terminated) return;
      if (post < this.failAt) this.onmessage?.({ data: computeUnifiedTask(request) });
      else if (this.how === 'error') this.onerror?.({ message: 'quebrou' });
      else this.onmessage?.({ data: { id: request.id, ok: false, message: 'quebrou' } });
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}

const draws = syntheticDraws(Lottery.MEGA_SENA, 160, 7);
const input = { lottery: Lottery.MEGA_SENA, draws, cutoffDate: draws[119].date };
const sizes = { replicates: 99, reachReplicates: 20 };

function run(workers: FakeWorker[], batch: number, onProgress?: (progress: UnifiedProgress) => void) {
  let next = 0;
  return runUnifiedQueue({
    input, sizes, batch, onProgress, workers: workers.length, createWorker: () => workers[next++],
  });
}

const many = (count: number) => Array.from({ length: count }, () => new FakeWorker());

describe('repartição do resultado único', () => {
  it('usa núcleos menos 1, entre 1 e 8', () => {
    expect([undefined, 1, 2, 4, 9, 32].map(unifiedWorkerCount)).toEqual([1, 1, 1, 3, 8, 8]);
  });

  it('dá o mesmo resultado com qualquer repartição e informa o andamento', async () => {
    const progress: number[] = [];
    const one = await run(many(1), 1000).promise;
    const split = many(5);
    const five = await run(split, 7, ({ completed, total }) => {
      expect(total).toBe(119);
      progress.push(completed);
    }).promise;
    expect(one.ok).toBe(true);
    expect(five).toEqual(one);
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(119);
    expect(split.every((worker) => worker.terminated)).toBe(true);
  });

  it('refaz em outro worker o lote de quem falhou', async () => {
    const expected = await run(many(1), 1000).promise;
    for (const how of ['error', 'reply'] as const) {
      const workers = [new FakeWorker(1, how), new FakeWorker(3, how), new FakeWorker()];
      await expect(run(workers, 10).promise).resolves.toEqual(expected);
      expect(workers[1].terminated).toBe(true);
    }
  });

  it('falha quando não sobra worker ou nenhum pode ser criado', async () => {
    await expect(run([new FakeWorker(2), new FakeWorker(1)], 10).promise).rejects.toThrow('quebrou');
    const queue = runUnifiedQueue({
      input, sizes, workers: 3,
      createWorker: () => {
        throw new Error('sem worker');
      },
    });
    await expect(queue.promise).rejects.toThrow('sem worker');
  });

  it('cancela tudo e não posta mais nada', async () => {
    const workers = many(3);
    const queue = run(workers, 5, ({ completed }) => {
      if (completed >= 10) queue.cancel();
    });
    await expect(queue.promise).rejects.toThrow('cancelado');
    const posts = workers.map((worker) => worker.posts);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(workers.map((worker) => worker.posts)).toEqual(posts);
    expect(workers.every((worker) => worker.terminated)).toBe(true);
  });

  it('devolve a recusa com os números', async () => {
    const queue = runUnifiedQueue({
      input: { ...input, cutoffDate: draws[49].date }, workers: 2, createWorker: () => new FakeWorker(),
    });
    await expect(queue.promise).resolves.toMatchObject({
      ok: false, reason: 'treino-curto', training: 50, validation: 110,
    });
  });

  // Único dado real permitido: repete o caso publicado em
  // `docs/estudos/resultado-unico/resultados.json`.
  it('repete o resultado publicado da Mega-Sena de ponta a ponta', async () => {
    const workers = many(3);
    let next = 0;
    const outcome = await runUnifiedQueue({
      input: {
        lottery: Lottery.MEGA_SENA,
        draws: await loadHistorySeed(Lottery.MEGA_SENA),
        cutoffDate: '1998-03-01',
      },
      workers: workers.length,
      createWorker: () => workers[next++],
    }).promise;
    if (!outcome.ok) throw new Error(outcome.reason);
    expect(outcome.result.unified.toFixed(4)).toBe('0.0150');
    expect(outcome.result.direction.toFixed(4)).toBe('0.0276');
    expect(outcome.result.reading).toBe('sinal-no-passado');
  }, 60_000);
});
