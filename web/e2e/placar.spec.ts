import { expect, test } from '@playwright/test';

// Sem rede externa, o histórico é o embutido, e o service worker não responde pelo app.
test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
});

test('placar abre pela Análise Avançada e traz a ressalva', async ({ page }) => {
  await page.goto('/analise-avancada');
  await page.getByRole('link', { name: 'Ver placar de previsões' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Placar de previsões' })).toBeVisible();
  await expect(page.getByText(/nenhuma regra superou o sorteio ao acaso/)).toBeVisible();
  await expect(page.getByTestId('scoreboard-evidence')).toHaveText(/ de 60$/);
  await expect(page.getByRole('table', { name: 'Concursos contados' })).toBeVisible();
  await expect(page.getByText(/3064 a 3099 já tinham sido sorteados/)).toBeVisible();
  // A contagem da rede neural só existe no programa de Windows.
  await expect(page.getByTestId('network-evidence')).toHaveCount(0);
});

test('painel de evidência compara períodos e trata a pista da Mega-Sena como hipótese', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Testes no histórico' }).click({ timeout: 15_000 });
  const section = page.getByTestId('period-evidence');
  await expect(section.getByText(/Hipótese em teste/)).toBeVisible({ timeout: 15_000 });
  await section.getByRole('button', { name: 'Ver períodos' }).click();
  await expect(section.getByRole('table', { name: 'Desvio por período' }).getByRole('rowheader')).toHaveCount(8);

  await page.getByRole('button', { name: '+Milionária' }).click();
  // A seção pode ter fechado enquanto o histórico da outra modalidade carregava.
  const history = page.getByRole('button', { name: 'Testes no histórico' });
  await expect(async () => {
    if ((await history.getAttribute('aria-expanded', { timeout: 1_000 })) === 'false') await history.click();
    await expect(section).toHaveCount(2, { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByText(/Hipótese em teste/)).toHaveCount(0);
});

test('concurso novo sincronizado atualiza o placar sem recarregar a página', async ({ page }) => {
  await page.goto('/placar');
  const newest = page.getByRole('table', { name: 'Concursos contados' }).getByRole('rowheader').first();
  await expect(newest).toBeVisible();
  const last = Number((await newest.innerText()).match(/\d+/)![0]);

  await page.evaluate(async (contestNumber) => {
    (window as unknown as { samePage: boolean }).samePage = true;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('volante-plus');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('draws', 'readwrite');
      transaction.objectStore('draws').put({
        lottery: 'megasena', contestNumber, date: '2030-01-01', numbers: [1, 2, 3, 4, 5, 6],
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
    window.dispatchEvent(new CustomEvent('volante:history-updated'));
  }, last + 1);

  await expect(newest).toContainText(`${last + 1} · 01/01/2030`);
  expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage)).toBe(true);
});
