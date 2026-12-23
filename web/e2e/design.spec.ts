import { expect, test } from '@playwright/test';

// Defeitos que lint, axe e Lighthouse não acusam: tamanho, posição e rótulo na tela.
test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
});

test('as chaves de consentimento mantêm a largura e a bolinha dentro do trilho', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Preferências' }).click();
  for (const control of await page.getByRole('switch').all()) {
    const track = (await control.boundingBox())!;
    const thumb = (await control.locator('.tactile-switch-thumb').boundingBox())!;
    expect(track.width).toBeCloseTo(52, 0);
    expect(thumb.x + thumb.width).toBeLessThanOrEqual(track.x + track.width);
  }
});

test('gerar jogos leva a tela e o foco até o resultado', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rejeitar não essenciais' }).click();
  const generate = page.getByRole('button', { name: 'Gerar jogos' });
  await expect(generate).toBeEnabled({ timeout: 15_000 });
  await generate.click();
  await expect(page.getByRole('heading', { name: 'Jogos gerados' })).toBeFocused();
  await expect(page.getByText('Jogo 01')).toBeInViewport();
});

test('com texto a 200%, seletor e barra inferior cabem na tela', async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0);
  const quina = (await page.getByRole('button', { name: 'Quina', exact: true }).boundingBox())!;
  expect(quina.x + quina.width).toBeLessThanOrEqual(390);
  const label = (await page.getByRole('navigation', { name: 'Navegação principal' }).getByText('Sobre').boundingBox())!;
  expect(label.y + label.height).toBeLessThanOrEqual(844);
});

test('a falta da data de corte aparece no próprio campo', async ({ page }) => {
  await page.goto('/backtesting');
  await page.getByRole('button', { name: 'Executar backtest' }).click();
  const field = page.getByLabel('Data de corte');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(/dd\/mm\/aaaa/);
});
