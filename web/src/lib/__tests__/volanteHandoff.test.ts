import { describe, expect, it } from 'vitest';
import { suggestCoveredBatch } from '../../engine/suggestionModel';
import { createSeededRandom } from '../../engine/random';
import { lotteryRules } from '../../engine/prizeRules';
import { Lottery, MAX_GAMES, MIN_GAMES, TrevoStrategy } from '../../types/domain';
import {
  BacktestRun,
  chooseSettings,
  dismissNotice,
  INITIAL_HANDOFF,
  openVolante,
  previewBatchOdds,
  recordBacktest,
} from '../volanteHandoff';

const RUN: BacktestRun = {
  lottery: Lottery.MAIS_MILIONARIA,
  gamesPerContest: 5,
  trevoStrategy: TrevoStrategy.COBERTURA_TOTAL,
  cutoffDate: '2025-12-30',
};

describe('passagem do backtest para o Volante', () => {
  it('sem backtest, abre no padrão e sem faixa', () => {
    expect(openVolante(INITIAL_HANDOFF, Lottery.MEGA_SENA)).toBe(INITIAL_HANDOFF);
  });

  it('um backtest ajusta quantidade e trevos e mostra a faixa', () => {
    const open = openVolante(recordBacktest(INITIAL_HANDOFF, RUN), RUN.lottery);
    expect(open).toEqual({ pending: null, batchCount: 5, trevoStrategy: RUN.trevoStrategy, notice: RUN });
  });

  it('limita a quantidade de jogos', () => {
    const count = (gamesPerContest: number) =>
      openVolante(recordBacktest(INITIAL_HANDOFF, { ...RUN, gamesPerContest }), RUN.lottery).batchCount;
    expect(count(0)).toBe(MIN_GAMES);
    expect(count(999)).toBe(MAX_GAMES);
  });

  it('a escolha da pessoa vale, a faixa some e o backtest antigo não volta', () => {
    const open = openVolante(recordBacktest(INITIAL_HANDOFF, RUN), RUN.lottery);
    const chosen = chooseSettings(open, { batchCount: 3 });
    expect(openVolante(chosen, RUN.lottery)).toMatchObject({ batchCount: 3, notice: null });
  });

  it('dispensar ou trocar de modalidade tira a faixa e mantém os ajustes', () => {
    const open = openVolante(recordBacktest(INITIAL_HANDOFF, RUN), RUN.lottery);
    for (const state of [dismissNotice(open), openVolante(open, Lottery.QUINA)]) {
      expect(state).toMatchObject({ batchCount: 5, notice: null });
    }
  });

  it('trocar de modalidade depois do backtest descarta o ajuste', () => {
    const open = openVolante(recordBacktest(INITIAL_HANDOFF, RUN), Lottery.QUINA);
    expect(open).toEqual(INITIAL_HANDOFF);
    expect(openVolante(open, RUN.lottery)).toEqual(INITIAL_HANDOFF);
  });

  it('um backtest novo volta a ajustar', () => {
    const chosen = chooseSettings(openVolante(recordBacktest(INITIAL_HANDOFF, RUN), RUN.lottery), { batchCount: 2 });
    const again = openVolante(recordBacktest(chosen, RUN), RUN.lottery);
    expect(again).toMatchObject({ batchCount: 5, notice: RUN });
  });
});

describe('modo dos trevos no Volante', () => {
  const lottery = Lottery.MAIS_MILIONARIA;
  const generate = (trevoStrategy?: TrevoStrategy) =>
    suggestCoveredBatch(lottery, 3, [], { random: createSeededRandom(9), trevoStrategy });

  it('sem o parâmetro, o lote é o do modo econômico', () => {
    const current = suggestCoveredBatch(lottery, 3, [], { random: createSeededRandom(9) });
    expect(generate().batch.games).toEqual(current.batch.games);
    expect(generate(TrevoStrategy.ECONOMICO).batch.games).toEqual(current.batch.games);
    expect(current.batch.games.every((game) => game.trevoDuplas?.length === 1)).toBe(true);
  });

  it('com todas as duplas, a prévia conta as mesmas apostas do lote gerado', () => {
    const { batch, coverage } = generate(TrevoStrategy.COBERTURA_TOTAL);
    const bets = batch.games.reduce((sum, game) => sum + (game.trevoDuplas?.length ?? 0), 0);
    const preview = previewBatchOdds(lottery, 3, TrevoStrategy.COBERTURA_TOTAL);
    expect(bets).toBe(45);
    expect(preview.betsCount).toBe(bets);
    expect(preview.anyPrizeProbability).toBeCloseTo(coverage.favorableResults / coverage.totalResults, 12);
    expect(preview.anyPrizeProbability).toBeGreaterThan(
      previewBatchOdds(lottery, 3, TrevoStrategy.ECONOMICO).anyPrizeProbability,
    );
    expect(lotteryRules(lottery).betPriceBrl * preview.betsCount).toBeGreaterThan(0);
  });
});
