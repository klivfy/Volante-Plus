import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Draw, Lottery } from '../../types/domain';
import { evaluateNetwork, NETWORK_MODELS, NETWORK_PUBLISHED_ON } from '../evidence/networkEvidence';
import fixture from './fixtures/networkEvidence.json';

const source = readFileSync(
  path.resolve(__dirname, '../../../../docs/estudos/rede-dezenas/redes.json'), 'utf8',
);
const published = JSON.parse(source) as Record<string, { ultimo_concurso: number; redes: number[][][] }>;

const toDraws = (lottery: Lottery, results: readonly number[][], date = '2027-01-01'): Draw[] =>
  results.map((numbers, i) => ({ lottery, contestNumber: i + 1, date, numbers }) as Draw);

describe.each([
  [Lottery.MEGA_SENA, 'megasena'],
  [Lottery.QUINA, 'quina'],
] as const)('rede das dezenas: %s', (lottery, key) => {
  const model = NETWORK_MODELS[lottery]!;
  const draws = toDraws(lottery, fixture[key].draws);
  const fresh = { ...model, lastContest: 0 };

  it('usa as redes publicadas, sem alteração', () => {
    const { redes, ultimo_concurso } = published[key];
    // O SHA-256 é do texto publicado: o JavaScript escreve alguns números de outra forma.
    const hashes = [...source.matchAll(/"redes":(\[{3}.*?\]{3})/g)]
      .map(([, text]) => createHash('sha256').update(text).digest('hex'));
    expect(hashes).toHaveLength(Object.keys(published).length);
    expect(hashes[Object.keys(published).indexOf(key)]).toBe(model.sha256);
    expect(model.lastContest).toBe(ultimo_concurso);
    expect(model.trained).toBe(redes.length);
    // As redes fora do programa têm a última camada zerada: nota zero para toda dezena.
    expect(model.networks).toEqual(redes.filter((network) => [...network[4], ...network[5]].some(Boolean)));
  });

  it('dá a cada resultado a mesma probabilidade que o código do estudo', () => {
    const ratios: number[] = [];
    const state = evaluateNetwork(lottery, draws, fresh, '', (_, ratio) => ratios.push(ratio))!;
    expect(ratios).toHaveLength(fixture[key].logRatios.length);
    ratios.forEach((ratio, i) => expect(ratio).toBeCloseTo(fixture[key].logRatios[i], 6));
    expect(Math.max(...ratios.map(Math.abs))).toBeGreaterThan(1e-3);
    expect(state.evidence).toBeCloseTo(Math.exp(ratios.reduce((sum, ratio) => sum + ratio, 0)), 10);
  });

  it('só conta concursos sorteados depois da publicação', () => {
    const history = draws.map((draw, i) => ({ ...draw, date: i < 250 ? NETWORK_PUBLISHED_ON : '2026-12-31' }));
    const state = evaluateNetwork(lottery, history, { ...model, lastContest: 240 })!;
    expect(state).toMatchObject({ status: 'counting', contests: 10, lastContest: 260 });
    expect(evaluateNetwork(lottery, history.slice(0, 250), { ...model, lastContest: 240 }))
      .toEqual({ status: 'counting', contests: 0, lastContest: null, evidence: 1, maxEvidence: 1 });
  });

  it('a nota de um concurso não depende dele nem dos seguintes', () => {
    const run = (history: Draw[]) => {
      const ratios: number[] = [];
      evaluateNetwork(lottery, history, { ...model, lastContest: 0 }, '', (_, ratio) => ratios.push(ratio));
      return ratios;
    };
    const changed = draws.map((draw, i) => (i < 200 ? draw : { ...draw, numbers: draws[i - 100].numbers }));
    const [a, b] = [run(draws), run(changed)];
    expect(b.slice(0, 200)).toEqual(a.slice(0, 200));
    expect(b.slice(200)).not.toEqual(a.slice(200));
  });

  it('lacuna, repetição e dezena inválida interrompem', () => {
    const status = (history: Draw[]) => evaluateNetwork(lottery, history, fresh, '')!;
    expect(status(draws.filter((_, i) => i !== 100))).toMatchObject({ status: 'interrupted', lastContest: 100 });
    expect(status([...draws, draws[50]])).toMatchObject({ status: 'interrupted', lastContest: 51 });
    expect(status([{ ...draws[0], numbers: draws[0].numbers.map((n, i) => (i ? n : 0)) }, ...draws.slice(1)]))
      .toMatchObject({ status: 'interrupted', contests: 0 });
    expect(evaluateNetwork(lottery, draws)).toMatchObject({ status: 'interrupted', contests: 0 });
  });
});

it('a +Milionária não tem rede', () => {
  expect(evaluateNetwork(Lottery.MAIS_MILIONARIA, [])).toBeNull();
});
