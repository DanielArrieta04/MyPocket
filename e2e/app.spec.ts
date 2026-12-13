import { expect, test, type Page } from '@playwright/test';

async function createAccount(page: Page, name: string, balance: string) {
  await page.getByRole('button', { name: 'Nueva cuenta', exact: true }).click();
  const form = page.locator('ion-modal.movement-sheet');
  await form.getByRole('textbox', { name: 'Nombre', exact: true }).fill(name);
  await form.getByRole('spinbutton', { name: 'Saldo inicial (COP)', exact: true }).fill(balance);
  await form.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(form).toBeHidden();
}

async function selectMovementOption(page: Page, selector: string, option: string) {
  await page.locator(selector).click();
  const options = page.getByRole('radiogroup');
  await options.getByRole('radio', { name: option, exact: true }).click();
  await expect(options).toBeHidden();
}

test('visits the app root url', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mis cuentas' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuevo movimiento' }).click();
  await expect(page.getByRole('heading', { name: 'Nueva cuenta' })).toBeVisible();
});

test('keeps centavos and a transfer after exporting and restoring the ledger', async ({ page }) => {
  page.setDefaultTimeout(8000);
  await page.goto('/');
  await createAccount(page, 'Nequi', '1000.75');
  await createAccount(page, 'Nu', '0');
  const nequi = page.getByRole('button', { name: 'Ajustar saldo de Nequi' });
  const nu = page.getByRole('button', { name: 'Ajustar saldo de Nu' });
  const total = page.getByRole('heading', { level: 1 });

  await page.getByRole('button', { name: 'Nuevo movimiento' }).click();
  await selectMovementOption(page, '#movement-type', 'Transferencia');
  await selectMovementOption(page, '#movement-account', 'Nequi');
  await selectMovementOption(page, '#movement-destination', 'Nu');
  await page.getByLabel('Importe · COP', { exact: true }).fill('123.46');
  await page.getByLabel('Descripción opcional', { exact: true }).fill('Transferencia de prueba');
  await page.getByRole('button', { name: 'Guardar transferencia' }).click();
  await expect(nequi).toContainText('877,29');
  await expect(nu).toContainText('123,46');
  await expect(total).toContainText('1.000,75');

  await page.goto('/tabs/backup');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar JSON' }).click();
  const backupFile = await (await downloadPromise).path();

  await page.goto('/');
  await nequi.click();
  await page.getByLabel('Saldo actual (COP)', { exact: true }).fill('500');
  await page.getByRole('button', { name: 'Guardar saldo' }).click();
  await expect(nequi).toHaveText(/\$\s*500/);
  await expect(total).toContainText('623,46');

  await page.goto('/tabs/backup');
  await page.getByLabel('Archivo de copia de seguridad').setInputFiles(backupFile);
  page.once('dialog', (dialog) => dialog.accept());
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Restaurar copia', exact: true }).click(),
  ]);
  await page.goto('/');
  await expect(nequi).toContainText('877,29');
  await expect(nu).toContainText('123,46');
  await expect(total).toContainText('1.000,75');
  await expect(page.getByText('Transferencia de prueba', { exact: true })).toHaveCount(1);
});
