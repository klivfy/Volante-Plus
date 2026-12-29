import { expect, Page, test } from '@playwright/test';

// Onde cada parte da tela inicial fica, no celular e no computador.
test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
});

async function generate(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rejeitar não essenciais' }).click();
  const button = page.getByRole('button', { name: 'Gerar jogos' });
  await expect(button).toBeEnabled({ timeout: 15_000 });
  await button.click();
  await expect(page.getByText('Jogo 01')).toBeVisible();
}

const box = async (page: Page, name: string) => (await page.getByRole('navigation', { name }).boundingBox())!;

test('no computador, menu à esquerda e jogos ao lado das escolhas, sem rolar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await generate(page);
  const nav = await box(page, 'Navegação principal');
  expect(nav.x).toBe(0);
  expect(nav.height).toBe(900);
  expect(nav.width).toBeLessThan(120);

  const button = (await page.getByRole('button', { name: 'Gerar jogos' }).boundingBox())!;
  const game = (await page.getByRole('listitem').first().boundingBox())!;
  expect(button.x).toBeGreaterThanOrEqual(nav.width);
  expect(button.width).toBeLessThanOrEqual(400);
  expect(game.x).toBeGreaterThan(button.x + button.width);
  // Chance, custo e primeiro jogo na mesma tela.
  await expect(page.getByTestId('batch-odds-panel')).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Jogo 01')).toBeInViewport();
});

test('no celular, a barra fica embaixo e as contas de apoio começam fechadas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await generate(page);
  const nav = await box(page, 'Navegação principal');
  expect(nav.y + nav.height).toBe(844);
  expect(nav.width).toBe(390);

  await expect(page.getByTestId('batch-odds-panel')).toContainText('R$ 12,00');
  const details = page.getByRole('region', { name: 'Entenda a conta' }).getByRole('button');
  await expect(details).toHaveCount(4);
  for (const item of await details.all()) await expect(item).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('period-evidence')).toHaveCount(0);
});

test('com texto a 200% no computador, as colunas se empilham sem cortar o custo', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  const panel = page.getByTestId('batch-odds-panel');
  await expect(panel).toBeVisible({ timeout: 15_000 });
  const controls = (await page.getByRole('combobox', { name: /quantos jogos/i }).boundingBox())!;
  const odds = (await panel.boundingBox())!;
  expect(odds.y).toBeGreaterThan(controls.y);
  expect(odds.width).toBeGreaterThan(700);
});

test('o aviso de privacidade não cobre a navegação', async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const nav = await box(page, 'Navegação principal');
    const banner = (await page.getByRole('complementary').boundingBox())!;
    const overlaps = banner.x < nav.x + nav.width && banner.y + banner.height > nav.y && banner.y < nav.y + nav.height && banner.x + banner.width > nav.x;
    expect(overlaps, `${width}px`).toBe(false);
  }
});
