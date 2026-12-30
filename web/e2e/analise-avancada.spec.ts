import { expect, test } from '@playwright/test';

// Sem rede externa, o histórico é o embutido, e o service worker não responde pelo app.
test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
  await page.goto('/analise-avancada');
});

test('benchmark e simulação de banca mostram o resultado', async ({ page }) => {
  await page.getByRole('button', { name: /Comparação de estratégias/ }).click();
  await page.getByRole('button', { name: 'Rodar benchmark' }).click();
  await expect(page.getByText(/Concursos premiados: \d+ reais/).first()).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: /Valor esperado/ }).click();
  await page.getByRole('button', { name: /Simular/ }).click();
  await expect(page.getByText(/Calculando/)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('alert').filter({ hasText: 'R$' }).last()).toBeVisible();
});

test('a tela responde durante os testes, e trocar de modalidade cancela o cálculo', async ({ page }) => {
  await page.getByRole('button', { name: /Aleatoriedade do sorteio/ }).click();
  await page.getByRole('button', { name: 'Rodar testes' }).click();
  await expect(page.getByText(/pode levar alguns minutos/)).toBeVisible();

  // Com o cálculo na thread da tela, estes cliques só responderiam no fim.
  await page.getByRole('button', { name: '+Milionária', exact: true }).click({ timeout: 3_000 });
  await expect(page.getByText(/pode levar alguns minutos/)).toHaveCount(0, { timeout: 3_000 });
  await page.getByRole('button', { name: 'Mega-Sena', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Rodar testes' })).toBeEnabled({ timeout: 3_000 });
});

test('os testes de aleatoriedade terminam e mostram o resultado', async ({ page }) => {
  await page.getByRole('button', { name: 'Quina', exact: true }).click();
  await page.getByRole('button', { name: /Aleatoriedade do sorteio/ }).click();
  await page.getByRole('button', { name: 'Rodar testes' }).click();
  await expect(page.getByText(/z-score/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Calculando/)).toHaveCount(0);
});

test('o site não mostra o teste contra o acaso, que é só do programa do Windows', async ({ page }) => {
  await expect(page.getByRole('button', { name: /Aleatoriedade do sorteio/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Teste contra o acaso/ })).toHaveCount(0);
});
