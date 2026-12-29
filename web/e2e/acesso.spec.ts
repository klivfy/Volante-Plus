import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('o foco do teclado não fica sob a barra inferior', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Gerar jogos' })).toBeEnabled({ timeout: 15_000 });
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  const reject = page.getByRole('button', { name: /Rejeitar/ });
  if (await reject.isVisible()) await reject.click();

  for (let step = 0; step < 40; step++) {
    await page.keyboard.press('Tab');
    const covered = await page.evaluate(() => {
      const focused = document.activeElement as HTMLElement | null;
      const bar = document.querySelector('nav[aria-label="Navegação principal"]');
      if (!focused || focused === document.body || !bar || bar.contains(focused)) return null;
      const box = focused.getBoundingClientRect();
      // Só o que ficou inteiro atrás da barra conta (WCAG 2.4.11).
      return box.top >= bar.getBoundingClientRect().top ? focused.textContent || focused.tagName : null;
    });
    expect(covered).toBeNull();
  }
  await expect(nav).toBeVisible();
});

test('antes do JavaScript, o item escolhido do seletor já tem fundo', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  const selected = page.getByRole('button', { name: 'Mega-Sena', exact: true });
  const [background, color] = await selected.evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.color];
  });
  expect(background).not.toBe('rgba(0, 0, 0, 0)');
  expect(background).not.toBe(color);
  await context.close();
});
