import path from 'node:path';
import { expect, Page, test } from '@playwright/test';
import { build } from 'esbuild';

/**
 * O resultado completo do backtesting só existe no build do programa do
 * Windows, e o e2e roda sobre o build do site. Por isso a tela é empacotada
 * aqui, com workers, histórico e próximo concurso falsos: nada é calculado, e
 * o histórico embutido nunca é lido.
 */
const WEB = path.resolve(__dirname, '..');

const HARNESS = `
  import { createRoot } from 'react-dom/client';
  import i18n from 'i18next';
  import { initReactI18next } from 'react-i18next';
  import common from '../locales/pt-BR/common.json';
  import BacktestingPage from './app/backtesting/page';
  import { BacktestHandoffProvider, useBacktestHandoff } from './context/BacktestHandoffContext';
  import { LotteryThemeProvider } from './context/LotteryThemeContext';

  i18n.use(initReactI18next).init({
    lng: 'pt-BR', resources: { 'pt-BR': { common } }, defaultNS: 'common',
    interpolation: { escapeValue: false }, initAsync: false,
  });

  const REPORT = {
    trainingDraws: 104, lastTrainingContest: 104, validationDraws: 200, totalGames: 400, totalBets: 400,
    stats: { mean: 0.61, variance: 0.3, stdDeviation: 0.55 }, expectedMeanHits: 0.6,
    chanceRange: { low: 0.55, high: 0.65 }, prizeRate: 0, prizeCount: 0, prizedContests: 0,
    hitDistribution: { 0: 200, 1: 200 }, performances: [], trevoPerformances: [],
    coverageValidation: { contests: 200, historicalPrizes: 0, uniformPrizes: 0, pairedPValue: 1, meanLogGain: 0 },
    generationStrategy: 'BACKTEST_TIERS',
  };
  window.held = [];
  window.hold = false;
  window.release = () => { window.hold = false; window.held.splice(0).forEach((send) => send()); };

  window.Worker = class {
    constructor(url) { this.unified = String(url).includes('unifiedResult'); }
    postMessage(request) {
      const answer = () => setTimeout(() => !this.stopped && this.onmessage({ data: this.reply(request) }), 0);
      if (window.hold && request.task?.kind === 'measures') window.held.push(answer);
      else answer();
    }
    reply(request) {
      if (!this.unified) {
        return { type: 'report', requestId: request.requestId, lottery: request.lottery, report: { ...REPORT } };
      }
      const { id, task } = request;
      let value;
      if (task.kind === 'plan') {
        value = window.scenario.refusal
          ? { ok: false, ...window.scenario.refusal }
          : { ok: true, plan: { replicates: 200, reachReplicates: 100 } };
      } else if (task.kind === 'measures') {
        value = new Float64Array((task.to - task.from + 1) * 6);
      } else {
        value = window.scenario.result;
      }
      return { id, ok: true, value };
    }
    terminate() { this.stopped = true; }
  };

  function Handoff() {
    window.handoff = useBacktestHandoff().state.pending;
    return null;
  }
  window.render = () => createRoot(document.getElementById('root')).render(
    <LotteryThemeProvider><BacktestHandoffProvider><BacktestingPage /><Handoff /></BacktestHandoffProvider></LotteryThemeProvider>,
  );
`;

const STUBS: Record<string, string> = {
  '@/services/db': `
    const draws = (count) => Array.from({ length: count }, () => ({}));
    export const getDrawsUpTo = async () => draws(104);
    export const getDrawsAfter = async () => draws(200);
    export const savePerformances = async () => {};
  `,
  '@/services/analytics': 'export const trackLotterySelection = () => {};',
  '@/services/errorReporter': 'export const reportDbError = () => {};',
  '../services/caixaApi': 'export const fetchNextDraw = async () => window.scenario.nextDraw;',
  'next/navigation': 'export const useRouter = () => ({ push() {} });',
  'next/link': `
    import { forwardRef, createElement } from 'react';
    export default forwardRef(({ prefetch, ...props }, ref) => createElement('a', { ...props, ref }));
  `,
};

let script = '';
test.beforeAll(async () => {
  const result = await build({
    stdin: { contents: HARNESS, resolveDir: path.join(WEB, 'src'), loader: 'tsx' },
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    tsconfig: path.join(WEB, 'tsconfig.json'),
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_DESKTOP': '"1"',
      'import.meta.url': '"http://127.0.0.1/"',
    },
    plugins: [{
      name: 'falsos',
      setup({ onResolve, onLoad }) {
        onResolve({ filter: /.*/ }, ({ path: id }) => (id in STUBS ? { path: id, namespace: 'falso' } : undefined));
        onLoad({ filter: /.*/, namespace: 'falso' }, ({ path: id }) => ({
          contents: STUBS[id], loader: 'js', resolveDir: WEB,
        }));
      },
    }],
  });
  script = result.outputFiles[0].text;
});

const result = (over: Record<string, unknown> = {}) => ({
  lottery: 'megasena', contests: 304, training: 104, validation: 200,
  measures: [
    ['frequencia', 90, 0.0026], ['sequencia', -1.2, 0.2], ['intervalos', 3.4, 0.041],
    ['pesos-no-corte', 1.06, 0.29], ['estrategias', 1.5, 0.52], ['pesos-refeitos', 1.9, 0.049],
  ].map(([measure, value, pValue]) => ({ measure, value, pValue })),
  unified: 0.015, direction: 0.0276, reading: 'sinal-no-passado', reach: 0.66, shortWindow: false,
  ...over,
});

const NEXT_DRAW = {
  lottery: 'megasena', contestNumber: 3100, drawDate: '2026-12-31', estimatedPrize: 50_000_000,
  accumulated: true,
};

async function run(page: Page, scenario: Record<string, unknown>, hold = false): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setContent('<!doctype html><html lang="pt-BR"><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: script });
  await page.evaluate(([value, held]) => {
    Object.assign(window, { scenario: value, hold: held });
    (window as unknown as { render(): void }).render();
  }, [{ nextDraw: NEXT_DRAW, result: result(), ...scenario }, hold] as const);
  await page.getByLabel('Data de corte').fill('1998-03-01');
  await page.getByRole('button', { name: 'Executar backtest' }).click();
  return errors;
}

const conclusion = (page: Page) => page.getByTestId('unified-conclusion');
const handoff = (page: Page) => page.evaluate(() => (window as unknown as { handoff: unknown }).handoff);

test('um só andamento; a passagem ao Volante espera os dois cálculos', async ({ page }) => {
  const errors = await run(page, {}, true);
  await expect(page.getByRole('progressbar', { name: 'Andamento do backtest' })).toHaveCount(1);
  await expect(page.getByText('0 de 300 históricos simulados')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Jogos com os pesos do histórico' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Executando/ })).toBeDisabled();
  await expect(conclusion(page)).toHaveCount(0);
  expect(await handoff(page)).toBeNull();

  await page.evaluate(() => (window as unknown as { release(): void }).release());
  await expect(conclusion(page)).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  expect(await handoff(page)).toEqual({
    lottery: 'megasena', gamesPerContest: expect.any(Number), trevoStrategy: expect.any(String),
    cutoffDate: '1998-03-01',
  });
  expect(errors).toEqual([]);
});

test('sinal no passado: conclusão, seis blocos e valor esperado', async ({ page }) => {
  const errors = await run(page, {});
  await expect(conclusion(page)).toHaveAttribute('role', 'status');
  await expect(conclusion(page)).toContainText('Sinal no passado.');
  await expect(conclusion(page)).toContainText('Resultado único: 0,0150');
  await expect(conclusion(page)).toContainText('Direção: 0,0276');
  await expect(conclusion(page)).toContainText('só entram no Volante se concursos novos confirmarem o sinal');
  await expect(conclusion(page)).toContainText('várias datas de corte');
  await expect(conclusion(page)).not.toContainText('janela é curta');
  await expect(page.getByRole('heading', { level: 3 })).toContainText([
    'Poder estatístico', 'Aleatoriedade do sorteio e estabilidade temporal', 'Teste contra o acaso',
    'Comparação de estratégias', 'Cobertura combinatória', 'Valor esperado e Kelly Criterion',
  ]);
  await expect(page.getByText(/retorno esperado de/)).toBeVisible();
  await expect(page.getByText(/Esperado com pesos iguais, como no Volante:/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gerar jogos com este backtest' })).toBeVisible();
  await expect(page.getByText(/significativ/i)).toHaveCount(0);
  await expect(page.locator('.MuiAlert-colorSuccess')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('sem sinal', async ({ page }) => {
  await run(page, { result: result({ unified: 0.4, direction: 0.5, reading: 'sem-sinal' }) });
  await expect(conclusion(page)).toContainText('Sem sinal.');
  await expect(conclusion(page)).toContainText('Resultado único: 0,4000');
  await expect(conclusion(page)).not.toContainText('Direção');
});

test('desvio que os pesos não acompanham, com janela curta', async ({ page }) => {
  await run(page, {
    result: result({ direction: 0.4, reading: 'desvio-nao-acompanhado', reach: 0.31, shortWindow: true }),
  });
  await expect(conclusion(page)).toContainText('os pesos do histórico não o acompanham');
  await expect(conclusion(page)).toContainText('o teste acharia só 31,0% dos desvios de referência');
});

test('recusa: explica com os números, mostra o resto e passa ao Volante', async ({ page }) => {
  const errors = await run(page, { refusal: { reason: 'validacao-curta', training: 104, validation: 12 } });
  await expect(conclusion(page)).toContainText('há 12 concursos depois do corte, e os testes pedem 20');
  await expect(page.getByText('Sem medida nesta data, pelo motivo dito na conclusão.')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Jogos com os pesos do histórico' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gerar jogos com este backtest' })).toBeVisible();
  expect(await handoff(page)).not.toBeNull();
  expect(errors).toEqual([]);
});

test('sem conexão, o valor esperado avisa', async ({ page }) => {
  await run(page, { nextDraw: null });
  await expect(page.getByText(/Sem conexão: não há prêmio estimado/)).toBeVisible();
  await expect(page.getByText(/retorno esperado de/)).toHaveCount(0);
});
