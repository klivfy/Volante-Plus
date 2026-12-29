// Carrega chrome-app/dist num Chromium limpo, sem rede externa, e confere
// telas, histórico embutido, navegação e recarga. Usa o Playwright de ../web.
import assert from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('@playwright/test');
const dist = fileURLToPath(new URL('dist', import.meta.url));

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'volante-')), {
  channel: 'chromium',
  executablePath: process.env.CHROMIUM_PATH,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--proxy-server=127.0.0.1:9'],
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 15_000 }));
const origin = `chrome-extension://${new URL(worker.url()).host}`;

const page = await context.newPage();
const problems = [];
page.on('pageerror', (error) => problems.push(error.message));
page.on('console', (message) => {
  if (/Content Security Policy|ChunkLoadError/.test(message.text())) problems.push(message.text());
});

await page.goto(`${origin}/index.html`);
await page.locator('main h1').first().waitFor({ timeout: 15_000 });
await page.waitForTimeout(15_000); // as três modalidades são gravadas em sequência
const draws = await page.evaluate(
  () =>
    new Promise((done) => {
      const open = indexedDB.open('volante-plus');
      open.onsuccess = () => {
        const count = open.result.transaction('draws').objectStore('draws').count();
        count.onsuccess = () => done(count.result);
      };
    }),
);
assert.ok(draws > 3000, `histórico embutido não foi gravado: ${draws} sorteios`);
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

for (const route of ['backtesting', 'analise-avancada', 'placar', 'meus-jogos', 'sobre', 'privacidade']) {
  await page.goto(`${origin}/${route}`);
  await page.locator('main h1').first().waitFor({ timeout: 15_000 });
  await page.reload();
  await page.locator('main h1').first().waitFor({ timeout: 15_000 });
}

// Navegação por clique, dentro do app.
await page.goto(`${origin}/index.html`);
await page.evaluate(() => (window.__mesma = true));
await page.locator('a[href="/backtesting"]').first().click();
await page.waitForURL(`${origin}/backtesting`);
await page.locator('main h1').first().waitFor({ timeout: 15_000 });
assert.ok(await page.evaluate(() => window.__mesma), 'a navegação recarregou a página inteira');

// Os cálculos rodam em web workers, que também precisam carregar do pacote.
await page.locator('input[type=date]').fill('2025-06-30');
await page.getByRole('button', { name: 'Executar backtest' }).click();
await page.getByRole('button', { name: /Usar .* gera/i }).waitFor({ timeout: 90_000 });
await page.goto(`${origin}/analise-avancada`);
await page.getByRole('button', { name: 'Aleatoriedade do sorteio e estabilidade temporal' }).click();
await page.getByRole('button', { name: 'Rodar testes' }).click();
await page.getByRole('button', { name: 'Rodar testes' }).and(page.locator(':enabled')).waitFor({ timeout: 90_000 });

// O ícone da extensão abre uma janela só com o app.
assert.ok(context.pages().some((p) => p.url() === `${origin}/index.html` && p !== page), 'a instalação não abriu o app');

assert.deepStrictEqual(problems, []);
await context.close();
console.log(`ok: ${draws} sorteios, 6 telas, recarga, navegação e cálculos`);
