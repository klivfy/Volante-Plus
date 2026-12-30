import path from 'node:path';
import { expect, Page, test } from '@playwright/test';
import { build } from 'esbuild';

/**
 * A seção "Teste contra o acaso" só existe no build do programa do Windows, e
 * o e2e roda sobre o build do site. Por isso o componente é empacotado aqui,
 * com um worker e um histórico falsos: nada é calculado, e o histórico
 * embutido nunca é lido.
 */
const WEB = path.resolve(__dirname, '..');

const HARNESS = `
  import { createRoot } from 'react-dom/client';
  import i18n from 'i18next';
  import { initReactI18next } from 'react-i18next';
  import common from '../locales/pt-BR/common.json';
  import NullTestSection from './app/analise-avancada/NullTestSection';

  i18n.use(initReactI18next).init({
    lng: 'pt-BR', resources: { 'pt-BR': { common } }, defaultNS: 'common',
    interpolation: { escapeValue: false }, initAsync: false,
  });
  window.Worker = class {
    postMessage(request) { window.request = request; window.send = (data) => this.onmessage({ data }); }
    terminate() {}
  };
  window.render = (lottery) =>
    createRoot(document.getElementById('root')).render(<NullTestSection lottery={lottery} />);
`;

let script = '';
test.beforeAll(async () => {
  const result = await build({
    stdin: { contents: HARNESS, resolveDir: path.join(WEB, 'src'), loader: 'tsx' },
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_DESKTOP': '"1"',
      'import.meta.url': '"http://127.0.0.1/"',
    },
    plugins: [{
      name: 'historico-falso',
      setup({ onResolve, onLoad }) {
        onResolve({ filter: /^@\/services\/db$/ }, () => ({ path: 'db', namespace: 'falso' }));
        onLoad({ filter: /.*/, namespace: 'falso' }, () => ({ contents: 'export const getDraws = async () => [];' }));
      },
    }],
  });
  script = result.outputFiles[0].text;
});

async function open(page: Page, lottery: 'megasena' | 'maismilionaria'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setContent('<!doctype html><html lang="pt-BR"><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: script });
  await page.evaluate((value) => (window as unknown as { render(v: string): void }).render(value), lottery);
  await page.getByRole('button', { name: /Teste contra o acaso/ }).click();
  return errors;
}

const send = (page: Page, data: unknown) =>
  page.evaluate((value) => (window as unknown as { send(v: unknown): void }).send(value), data);

const RESULT = {
  lottery: 'megasena', replicates: 20_000, gamesPerContest: 5, trainingDraws: 750, validationDraws: 250,
  cutoffDate: '2006-02-28', lastContest: 1000, observedMeanHits: 0.6312, expectedMeanHits: 0.6,
  nullMeanHits: { mean: 0.6001, stdDeviation: 0.0121 }, pValue: 0.31, pValueInterval: { lower: 0.3, upper: 0.32 },
  observedPrizeRate: 0, nullPrizeRate: { mean: 0, stdDeviation: 0 }, prizePValue: 1, alpha: 0.025,
  verdict: 'consistente-com-o-acaso',
  execution: { gpuAvailable: true, gpuReplicates: 19_996, gpuStopped: null, milliseconds: 41_200 },
};

async function start(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Rodar teste' }).click();
  await page.waitForFunction(() => 'send' in window);
}

test('mostra o andamento e o resultado consistente com o acaso', async ({ page }) => {
  const errors = await open(page, 'megasena');
  await start(page);
  await send(page, { ok: true, progress: { completed: 300, target: null, gpu: false } });
  await expect(page.getByText('Medindo a velocidade deste computador… 300 repetições prontas')).toBeVisible();
  await send(page, { ok: true, progress: { completed: 8400, target: 20_000, gpu: true } });
  const bar = page.getByRole('progressbar', { name: 'Andamento do teste contra o acaso' });
  await expect(bar).toHaveAttribute('aria-valuenow', '42');
  await expect(page.getByText('8.400 de 20.000 repetições · Usando o processador e a placa de vídeo.')).toBeVisible();

  await send(page, { ok: true, value: RESULT });
  await expect(bar).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveText(/não se distinguiram do acaso/);
  await expect(page.getByText('Valor p: 0,31 (entre 0,30 e 0,32, com 20.000 repetições)')).toBeVisible();
  await expect(page.getByText(/até 28\/02\/2006/)).toBeVisible();
  await expect(page.getByText(/Calculado em 41 s, no processador e na placa de vídeo\./)).toBeVisible();
  expect(errors).toEqual([]);
});

test('desvio acima do acaso é informação, não sucesso, e sem GPU diz quem calculou', async ({ page }) => {
  await open(page, 'megasena');
  await start(page);
  await send(page, {
    ok: true,
    value: {
      ...RESULT, verdict: 'acima-do-nulo', replicates: 5000, pValue: 1 / 5001,
      execution: { gpuAvailable: false, gpuReplicates: 0, gpuStopped: null, milliseconds: 58_000 },
    },
  });
  await expect(page.getByRole('alert')).toHaveClass(/MuiAlert-colorInfo/);
  await expect(page.getByRole('alert')).toHaveText(/acima do que os pesos trocados produzem\. Isso não confirma vantagem/);
  await expect(page.getByText('Valor p: 0,0002, o menor que 5.000 repetições permitem')).toBeVisible();
  await expect(page.getByText(/Calculado em 58 s, só no processador\./)).toBeVisible();
});

test('GPU desligada no meio', async ({ page }) => {
  await open(page, 'megasena');
  await start(page);
  await send(page, {
    ok: true,
    value: { ...RESULT, execution: { gpuAvailable: true, gpuReplicates: 512, gpuStopped: 'erro', milliseconds: 58_000 } },
  });
  await expect(page.getByText(/o restante foi feito no processador/)).toBeVisible();
});

test('a +Milionária não tem o teste', async ({ page }) => {
  await open(page, 'maismilionaria');
  await expect(page.getByText(/ainda não cobre a \+Milionária/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rodar teste' })).toHaveCount(0);
});
