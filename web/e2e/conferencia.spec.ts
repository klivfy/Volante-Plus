import { expect, Page, test } from '@playwright/test';

// Conferência, aposta registrada, volante e gasto dos lotes guardados.
test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
});

/** Lote de 12 jogos da Mega-Sena; só o último acerta 4 dezenas do concurso 3099 (28 30 33 43 51 57). */
async function seed(page: Page): Promise<void> {
  await page.goto('/meus-jogos');
  await expect(page.getByText('Nenhum lote de Mega-Sena guardado.')).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('volante-plus');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('savedBatches', 'readwrite');
      const games = Array.from({ length: 11 }, (_, i) => ({ numbers: [1, 2, 3, 4, 5, 10 + i] }));
      games.push({ numbers: [28, 30, 33, 43, 58, 59] });
      transaction.objectStore('savedBatches').put({
        id: 'lote-teste', lottery: 'megasena', requestedGames: 12, contest: 3099,
        createdAt: '2026-12-14T15:00:00.000Z', batch: { lottery: 'megasena', games, strategyLabel: 'x' },
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });
}

test('a tela inicial avisa do resultado, e a conferência põe o jogo premiado primeiro', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await expect(page.getByText('Mega-Sena: saiu o resultado de 1 lote guardado.')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('link', { name: 'Conferir' }).click();

  const card = page.getByRole('article');
  await expect(card.getByTestId('batch-result')).toContainText('1 aposta premiada: Quadra');
  await expect(card.getByRole('listitem')).toHaveCount(10);
  await expect(card.getByRole('listitem').first()).toContainText('Jogo 12');
  await expect(card.getByRole('listitem').first()).toContainText('4 acertos. Premiado: Quadra');

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Gerar jogos' })).toBeEnabled({ timeout: 15_000 });
  await expect(page.getByText(/saiu o resultado/)).toHaveCount(0);
});

test('registrar a aposta soma o gasto, e o limite avisa quando passa', async ({ page }) => {
  await seed(page);
  await page.reload();
  const card = page.getByRole('article');
  await card.getByRole('button', { name: /Registrar aposta/ }).click();
  await expect(card.getByRole('textbox', { name: 'Concurso' })).toBeFocused();
  await expect(card.getByLabel('Pago (R$)')).toHaveValue('72,00');

  await card.getByLabel('Recebido (R$)').fill('abc');
  await card.getByRole('button', { name: 'Salvar aposta' }).click();
  await expect(card.getByText('Digite um valor, como 12,00.')).toBeVisible();
  await card.getByLabel('Recebido (R$)').fill('795,20');
  await card.getByRole('button', { name: 'Salvar aposta' }).click();
  await expect(card.getByTestId('batch-bet')).toContainText(/R\$\s72,00 no concurso 3099.*Recebido: R\$\s795,20/);
  await expect(card.getByRole('button', { name: /Editar aposta/ })).toBeFocused();
  await expect(page.getByTestId('gasto-mes')).toContainText(/Saldo\s*R\$\s723,20/);

  await page.getByRole('button', { name: 'Definir limite mensal' }).click();
  await page.getByLabel('Limite mensal (R$)').fill('50');
  await page.getByRole('button', { name: 'Salvar limite' }).click();
  await expect(page.getByText(/Você passou R\$\s22,00 do limite mensal de R\$\s50,00/)).toBeVisible();

  // Excluir tira da soma; desfazer devolve o lote com a aposta.
  await card.getByRole('button', { name: /Excluir lote/ }).click();
  await expect(page.getByTestId('gasto-mes')).toHaveCount(0);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByTestId('gasto-mes')).toContainText(/R\$\s72,00/);
  await page.reload();
  await expect(card.getByTestId('batch-bet')).toContainText('Recebido');
  await expect(page.getByText(/Você passou/)).toBeVisible();
});

test('o volante marca as dezenas e a impressão leva o lote inteiro, sem o resto da tela', async ({ page }) => {
  await seed(page);
  await page.addInitScript(() => { window.print = () => undefined; });
  await page.reload();
  const card = page.getByRole('article');
  await card.getByRole('button', { name: /Ver no volante/ }).click();
  const slip = card.getByRole('img', { name: 'Dezenas marcadas na grade: 28, 30, 33, 43, 58, 59' });
  await expect(slip.locator('[data-marked]')).toHaveText(['28', '30', '33', '43', '58', '59']);
  await expect(slip.locator('> div > div')).toHaveCount(60);

  await card.getByRole('button', { name: /Imprimir/ }).click();
  await expect(card.getByRole('listitem')).toHaveCount(12);
  await page.emulateMedia({ media: 'print' });
  await expect(slip).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toBeHidden();
  await expect(card.getByRole('button', { name: /Excluir/ })).toBeHidden();
});

test('o gráfico do placar responde ao teclado e traz o limite', async ({ page }) => {
  await page.goto('/placar');
  const chart = page.getByRole('slider', { name: /O limite é 60/ });
  await expect(chart).toBeVisible();
  await expect(chart.getByText('Limite: 60')).toBeVisible();
  const readout = page.getByTestId('evidence-readout');
  const last = await readout.innerText();
  await chart.focus();
  await page.keyboard.press('Home');
  await expect(readout).toContainText('Concurso 3064');
  await page.keyboard.press('End');
  await expect(readout).toHaveText(last);
});
