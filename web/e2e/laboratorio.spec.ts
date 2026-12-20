import { test, expect } from '@playwright/test';

test('laboratório tátil: interruptor, abas, validação e sobre', async ({ page }) => {
  await page.goto('/laboratorio');
  await expect(page.getByRole('heading', { name: 'Laboratório tátil' })).toBeVisible();
  await expect(page.getByText('Laboratório Estatístico')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '1. Interruptor elástico' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '20. Fluxo de raciocínio' })).toBeVisible();

  const toggle = page.getByRole('switch', { name: 'Ativar retorno tátil' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('tab', { name: 'Validação' }).click();
  await expect(page.getByRole('tab', { name: 'Validação' })).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('button', { name: 'Ações do lote' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);

  await page.getByRole('button', { name: 'Validar' }).click();
  await expect(page.getByText('Use pelo menos 3 caracteres.')).toBeVisible();

  await page.goto('/sobre');
  await page.getByRole('link', { name: 'Abrir laboratório tátil' }).click();
  await expect(page.getByRole('heading', { name: 'Laboratório tátil' })).toBeVisible();
});
