// Abre o programa sem internet e confere o que ele promete: telas, histórico
// embutido, dados mantidos ao reabrir e WebGPU na página e em worker. Uso: node smoke.mjs <executável>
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

// Roda na página e no worker. Sem adaptador é normal em máquina sem placa de vídeo.
const probeGpu = async () => {
  if (!navigator.gpu) return { api: false };
  const timeout = new Promise((done) => setTimeout(done, 5_000, 'sem resposta'));
  try {
    const adapter = await Promise.race([navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), timeout]);
    if (adapter === 'sem resposta') return { api: true, adapter };
    if (!adapter) return { api: true, adapter: 'nenhum' };
    const { vendor, architecture, description, isFallbackAdapter } = adapter.info;
    return { api: true, adapter: { vendor, architecture, description, software: isFallbackAdapter } };
  } catch (error) {
    return { api: true, adapter: `erro: ${error.message}` };
  }
};

async function open(options) {
  const app = await _electron.launch({ executablePath, args, ...options });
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

// A política do programa não deixa criar worker a partir de texto: ela é ignorada só nesta abertura.
({ app, page } = await open({ bypassCSP: true }));
await page.goto('app://volante/sobre');
const inPage = await page.evaluate(probeGpu);
const inWorker = await page.evaluate(
  (source) =>
    new Promise((done, fail) => {
      const url = URL.createObjectURL(new Blob([`(${source})().then(postMessage)`], { type: 'text/javascript' }));
      const worker = new Worker(url);
      worker.onmessage = ({ data }) => done(data);
      worker.onerror = () => fail(new Error('worker de verificação da GPU não abriu'));
      setTimeout(fail, 15_000, new Error('worker de verificação da GPU sem resposta'));
    }),
  probeGpu.toString(),
);
console.log(`WebGPU na página: ${JSON.stringify(inPage)}`);
console.log(`WebGPU no worker: ${JSON.stringify(inWorker)}`);
assert.ok(inPage.api, 'navigator.gpu ausente na página');
assert.ok(inWorker.api, 'navigator.gpu ausente no worker');
await app.close();

console.log(`ok: ${first} sorteios, 5 telas, dados mantidos ao reabrir`);
