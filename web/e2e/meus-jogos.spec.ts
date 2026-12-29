import { expect, Page, test } from '@playwright/test';

const generated = (page: Page) => page.getByRole('region', { name: 'Jogos gerados' });

async function balls(page: Page): Promise<string> {
  return (await generated(page).getByRole('listitem').allInnerTexts()).join('|');
}

async function generate(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Gerar jogos' });
  await expect(button).toBeEnabled({ timeout: 15_000 });
  await button.click();
  await expect(generated(page).getByRole('listitem').first()).toBeVisible();
  await expect(button).toBeEnabled();
}

test('o lote continua depois de mudar a quantidade, navegar e recarregar', async ({ page }) => {
  await page.goto('/');
  await generate(page);
  const first = await balls(page);

  await page.getByRole('combobox', { name: 'Quantos jogos' }).selectOption('8');
  expect(await balls(page)).toBe(first);

  await page.getByRole('link', { name: 'Backtesting' }).click();
  await expect(page.getByRole('heading', { name: 'Backtesting' })).toBeVisible();
  await page.getByRole('link', { name: 'Volante', exact: true }).click();
  await expect(generated(page)).toBeVisible();
  expect(await balls(page)).toBe(first);
  // Restaurar não puxa a tela nem o foco para os jogos.
  await expect(page.getByRole('heading', { name: 'Jogos gerados' })).not.toBeFocused();

  await page.reload();
  await expect(generated(page)).toBeVisible();
  expect(await balls(page)).toBe(first);
});

test('gerar de novo permite voltar ao lote anterior', async ({ page }) => {
  await page.goto('/');
  await generate(page);
  const first = await balls(page);
  await page.getByRole('combobox', { name: 'Quantos jogos' }).selectOption('5');
  await generate(page);
  await expect(generated(page).getByRole('listitem')).toHaveCount(5);

  await page.getByRole('button', { name: 'Voltar ao lote anterior' }).click();
  await expect(generated(page).getByRole('listitem')).toHaveCount(2);
  expect(await balls(page)).toBe(first);
});

test('guardar, copiar, excluir e desfazer', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await generate(page);
  const numbers = (await generated(page).getByRole('listitem').first().innerText()).match(/\b\d{2}\b/g)!.slice(1, 7);

  await page.getByRole('button', { name: 'Copiar lote' }).click();
  await expect(page.getByText('2 jogos copiados.')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain(`Jogo 01: ${numbers.join(' ')}`);
  expect(text.match(/sem alegação preditiva/g)).toHaveLength(1);

  await page.getByRole('button', { name: 'Guardar lote' }).click();
  const link = page.getByRole('link', { name: 'Ver em Meus jogos' });
  await expect(link).toBeFocused();
  await link.click();

  const card = page.getByRole('article', { name: /2 jogos, R\$\s12,00/ });
  await expect(card).toContainText(numbers.join(' '));
  await card.getByRole('button', { name: /Excluir lote/ }).click();
  await expect(card).toBeHidden();
  const undo = page.getByRole('button', { name: 'Desfazer' });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(card).toBeVisible();

  await page.reload();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: /Excluir lote/ }).click();
  await expect(undo).toBeVisible();
  await page.reload();
  await expect(page.getByText('Nenhum lote de Mega-Sena guardado.')).toBeVisible();
});

test('o fechamento mostra jogos e custo antes de gerar, e a lista longa abre resumida', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Gerar jogos' })).toBeEnabled({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Fechamento' }).click();
  const summary = page.getByTestId('closure-summary');
  const button = page.getByRole('button', { name: 'Gerar fechamento' });
  await expect(summary).toContainText('Marque pelo menos 7 dezenas');

  for (let n = 1; n <= 15; n++) await page.getByRole('button', { name: String(n), exact: true }).click();
  await expect(summary).toContainText(/134 jogos, R\$\s804,00/);

  await page.getByRole('checkbox', { name: /Limitar o fechamento/ }).check();
  await expect(summary).toContainText('Passa do limite de 8 jogos');
  await expect(button).toBeDisabled();
  await page.getByRole('checkbox', { name: /Limitar o fechamento/ }).uncheck();

  await button.click();
  await expect(generated(page).getByRole('listitem')).toHaveCount(10);
  await page.getByRole('button', { name: 'Mostrar todos os 134 jogos' }).click();
  await expect(generated(page).getByRole('listitem')).toHaveCount(134);
  await expect(generated(page).getByRole('listitem').nth(10)).toBeFocused();
});

test('limpar as dezenas, ver o resumo sem rolar e compartilhar o lote', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async (data) => {
      (window as unknown as { shared?: ShareData }).shared = data;
    };
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Gerar jogos' })).toBeEnabled({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Fechamento' }).click();

  const clear = page.getByRole('button', { name: 'Limpar' });
  const summary = page.getByTestId('closure-summary');
  await expect(clear).toBeDisabled();
  for (let n = 1; n <= 7; n++) await page.getByRole('button', { name: String(n), exact: true }).click();
  await clear.click();
  await expect(summary).toContainText('Nenhuma dezena marcada');
  await expect(page.getByRole('button', { name: '1', exact: true })).toBeFocused();

  for (let n = 1; n <= 8; n++) await page.getByRole('button', { name: String(n), exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(summary).toBeInViewport({ ratio: 1 });
  await expect(summary).toContainText('8 dezenas marcadas');

  await page.getByRole('button', { name: 'Gerar fechamento' }).click();
  await page.getByRole('button', { name: 'Compartilhar lote' }).click();
  const shared = await page.evaluate(() => (window as unknown as { shared?: ShareData }).shared);
  expect(shared?.title).toMatch(/Volante\+, Mega-Sena: \d+ jogos?/);
  expect(shared?.text).toContain('Jogo 01:');
});

test('o simulador compara fechamentos antes de marcar e bate com o lote gerado', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Gerar jogos' })).toBeEnabled({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Fechamento' }).click();
  await page.getByRole('button', { name: 'Comparar tamanhos e garantias' }).click();
  const table = page.getByTestId('closure-simulator');
  await expect(table.locator('tbody')).toHaveCount(9);
  await expect(table.locator('tbody').filter({ hasText: '134 jogos' })).toContainText(/^15.*R\$\s804,00/);

  for (let n = 1; n <= 10; n++) await page.getByRole('button', { name: String(n), exact: true }).click();
  const current = table.locator('tbody[aria-current]');
  await expect(current).toContainText('20 jogos');
  await expect(page.getByTestId('closure-summary')).toContainText('20 jogos');
  await page.getByRole('button', { name: 'Gerar fechamento' }).click();
  await expect(page.getByRole('button', { name: 'Mostrar todos os 20 jogos' })).toBeVisible();

  // Quina: total aproximado até as dezenas serem marcadas; depois, o mesmo do resumo.
  await page.getByRole('button', { name: 'Quina', exact: true }).click();
  await expect(table).toContainText('cerca de 82 jogos');
  for (let n = 1; n <= 11; n++) await page.getByRole('button', { name: String(n), exact: true }).click();
  const summary = page.getByTestId('closure-summary');
  await expect(summary).toContainText(/\d+ jogos/);
  const games = (await summary.innerText()).match(/\d+ jogos/)![0];
  await expect(current.getByRole('cell').last()).toContainText(new RegExp(`^${games}`));
});
