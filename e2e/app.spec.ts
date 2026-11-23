import { expect, test } from '@playwright/test';

test('visits the app root url', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mis cuentas' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuevo movimiento' }).click();
  await expect(page.getByRole('heading', { name: 'Nueva cuenta' })).toBeVisible();
});
