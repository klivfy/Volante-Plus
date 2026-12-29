// Abre o programa sem internet e confere o que ele promete: telas, histórico
// embutido e dados mantidos ao reabrir. Uso: node smoke.mjs <executável>
import assert from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright-core';

const executablePath = resolve(process.argv[2]);
const profile = mkdtempSync(join(tmpdir(), 'volante-'));
const args = [`--user-data-dir=${profile}`, '--proxy-server=127.0.0.1:9'];
if (process.platform === 'linux') args.push('--no-sandbox');

const countDraws = () =>
  new Promise((done) => {
    const open = indexedDB.open('volante-plus');
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('draws')) return done(0);
      const count = db.transaction('draws').objectStore('draws').count();
      count.onsuccess = () => done(count.result);
    };
  });

async function open() {
  const app = await _electron.launch({ executablePath, args });
  return { app, page: await app.firstWindow() };
}

let { app, page } = await open();
await page.waitForFunction(
  async () => (await indexedDB.databases()).length > 0,
  null,
  { timeout: 30_000 },
);
await page.waitForTimeout(15_000); // as três modalidades são gravadas em sequência
const first = await page.evaluate(countDraws);
assert.ok(first > 3000, `histórico embutido não foi gravado: ${first} sorteios`);

for (const route of ['backtesting', 'analise-avancada', 'placar', 'meus-jogos', 'sobre', 'privacidade']) {
  await page.goto(`app://volante/${route}`);
  await page.locator('main h1').first().waitFor({ timeout: 15_000 });
}
await app.close();

({ app, page } = await open());
await page.locator('main h1').first().waitFor({ timeout: 15_000 });
assert.strictEqual(await page.evaluate(countDraws), first, 'histórico perdido ao reabrir');
await app.close();
console.log(`ok: ${first} sorteios, 5 telas, dados mantidos ao reabrir`);
