import { expect, test as base, type Page } from '@playwright/test';

const test = base.extend<{ firstRun: boolean }>({ firstRun: [false, { option: true }] });

test.beforeEach(async ({ page, firstRun }) => {
  if (!firstRun) await page.addInitScript(() => localStorage.setItem('onboarding_completed', 'true'));
});

async function createAccount(page: Page, name: string, balance: string) {
  await page.getByRole('button', { name: /^(Agregar mi primera cuenta|Nueva cuenta)$/ }).click();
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

test.describe('first use', () => {
  test.use({ firstRun: true });

  test('creates the first account from Inicio without taking the tour', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.getByRole('button', { name: 'Entrar a MyPocket', exact: true }).click();
    await expect(page.locator('app-tour-overlay')).toHaveCount(0);
    const firstAccount = page.getByRole('button', { name: 'Agregar mi primera cuenta', exact: true });
    await expect(firstAccount).toBeVisible();
    await createAccount(page, 'Nequi de prueba', '1000.75');
    const balance = page.getByRole('button', { name: 'Ajustar saldo de Nequi de prueba' });
    await expect(balance).toContainText('1.000,75');
    await expect(firstAccount).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Nueva cuenta', exact: true })).toBeVisible();
    await page.reload();
    await expect(balance).toContainText('1.000,75');
    await expect(firstAccount).toHaveCount(0);
  });

  test('guides a new user through all eight live targets and can restart from settings', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Te damos la bienvenida a MyPocket' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Registro automático de bancos' })).toBeVisible();
    await page.getByRole('button', { name: 'Ver guía rápida', exact: true }).click();
    const tour = page.getByRole('dialog');
    const stops = [
      'Saldo disponible',
      'Mis cuentas',
      'Por revisar',
      'Actividad reciente',
      'Acciones rápidas',
      'Historial',
      'Resumen',
      'Ajustes',
    ];
    for (const [index, title] of stops.entries()) {
      await expect(tour.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(tour.getByText(`${index + 1}/8`, { exact: true })).toBeVisible();
      await expect(page.locator('app-tour-overlay .spotlight')).toBeVisible();
      if (title === 'Historial') await expect(page).toHaveURL(/\/tabs\/history$/);
      if (title === 'Resumen') await expect(page).toHaveURL(/\/tabs\/tab2$/);
      if (title === 'Ajustes') await expect(page).toHaveURL(/\/tabs\/settings$/);
      await tour.getByRole('button', { name: index === 7 ? '¡Listo, empezar!' : 'Siguiente', exact: true }).click();
    }
    await expect(page).toHaveURL(/\/tabs\/tab1$/);
    await expect(tour).toHaveCount(0);
    await page.reload();
    await expect(page.locator('app-onboarding')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Ajustes', exact: true }).click();
    await expect(page.getByText('Disponible en la app de Android.')).toBeVisible();
    await expect(page.getByText('Opciones de diagnóstico')).toHaveCount(0);
    const title = page.getByRole('button', { name: 'Ajustes', exact: true });
    for (let i = 0; i < 5; i++) await title.click();
    await expect(page.getByText('Opciones de diagnóstico')).toBeVisible();
    await page.getByRole('button', { name: 'Repetir bienvenida y tutorial' }).click();
    await expect(page.getByRole('heading', { name: 'Te damos la bienvenida a MyPocket' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.getByRole('button', { name: 'Ver guía rápida', exact: true }).click();
    await expect(tour.getByRole('heading', { name: 'Saldo disponible' })).toBeVisible();
    await expect(page).toHaveURL(/\/tabs\/tab1$/);
    await tour.getByRole('button', { name: 'Saltar', exact: true }).click();
    await expect(tour).toHaveCount(0);
  });
});

test('visits the app root url', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mis cuentas' })).toBeVisible();
  await page.getByRole('button', { name: 'Abrir acciones rápidas' }).click();
  await page.getByRole('button', { name: 'Nuevo Gasto' }).click();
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

  await page.getByRole('button', { name: 'Abrir acciones rápidas' }).click();
  await page.getByRole('button', { name: 'Nuevo Gasto' }).click();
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

test('loads history in batches while searching across the full ledger', async ({ page }) => {
  await page.goto('/tabs/backup');
  const date = '2026-12-01';
  const restored = {
    format: 'mypocket-backup',
    version: 4,
    tables: {
      accounts: [['cash', 'Efectivo', 'cash', 1000, date]],
      categories: [],
      archived_categories: [],
      transactions: Array.from({ length: 35 }, (_, index) => [
        `expense-${index}`,
        'cash',
        null,
        'expense',
        1,
        date,
        index === 0 ? 'Compra especial antigua' : `Compra ${index}`,
        'manual',
        null,
        null,
        `${date}T12:${String(index).padStart(2, '0')}:00Z`,
      ]),
      monthly_budgets: [],
      recurring_movements: [],
      recurring_confirmations: [],
      paused_recurring_movements: [],
      savings_goals: [],
      expense_favorites: [],
    },
  };

  await page.getByLabel('Archivo de copia de seguridad').setInputFiles({
    name: 'historial.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(restored)),
  });
  page.once('dialog', (dialog) => dialog.accept());
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Restaurar copia', exact: true }).click(),
  ]);
  await page.getByRole('tab', { name: 'Historial' }).click();

  const rows = page.locator('app-tab1:not(.ion-page-hidden) .history-row');
  const more = page.getByRole('button', { name: 'Ver más movimientos' });
  await expect(rows).toHaveCount(16);
  await expect(page.locator('#history-from')).toHaveCount(0);
  await page.getByText('Filtros', { exact: true }).click();
  await page.locator('#history-from').getByRole('button', { name: 'Elegir fecha' }).click();
  const datePicker = page.locator('ion-modal.ios-datetime-modal.show-modal');
  await datePicker.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(datePicker).toBeHidden();
  await page.getByText('Filtros', { exact: true }).click();
  await more.click();
  await expect(rows).toHaveCount(32);
  await expect(page.getByText('Compra especial antigua')).toBeHidden();

  await page.getByRole('searchbox', { name: 'Buscar por descripción' }).fill('especial');
  await expect(rows).toHaveCount(1);
  await expect(page.getByText('Compra especial antigua')).toBeVisible();
  await expect(more).toBeHidden();

  await page.getByRole('tab', { name: 'Resumen' }).click();
  const chart = page.getByRole('heading', { name: '¿A dónde va tu dinero?' });
  await expect(chart).toHaveCount(0);
  await page.getByText('En qué gastaste', { exact: true }).click();
  await expect(chart).toBeVisible();
});

test('animates the startup mark and opens the selected quick movement form', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    let centeredAt: number | undefined;
    new MutationObserver(() => {
      if (centeredAt === undefined && document.querySelector('.intro-mark-flight')) centeredAt = performance.now();
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class'],
    });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args: Parameters<Element['animate']>) {
      const motion = animate.apply(this, args);
      const data = document.documentElement.dataset;
      const timing = motion.effect?.getTiming();
      if (this.matches('[data-pocket-brand]')) {
        const first = (motion.effect as KeyframeEffect).getKeyframes()[0];
        data.launchMark = [timing?.duration, first.transform, first.opacity].join(':');
        data.launchRuns = String(Number(data.launchRuns ?? 0) + 1);
        data.launchHold = String(performance.now() - (centeredAt ?? performance.now()) >= 1500);
        this.setAttribute('data-animated-brand', '');
      }
      if (this.matches('[data-pocket-brand-title]')) data.launchTitle = [timing?.delay, timing?.duration].join(':');
      if (this.matches('[data-launch-entry]')) {
        data.launchCards = (data.launchCards ?? '') + [timing?.delay, timing?.duration].join(':') + ',';
      }
      return motion;
    };
  });
  await page.goto('/');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-launch-mark', '650:translate3d(0px, 0px, 0px) scale(1):');
  await expect(root).toHaveAttribute('data-launch-cards', '400:450,400:450,400:450,');
  await expect(root).toHaveAttribute('data-launch-hold', 'true');
  await expect(root).toHaveAttribute('data-launch-title', '400:250');
  await expect(page.locator('.page-brand-anchor > [data-animated-brand]')).toBeVisible();
  await createAccount(page, 'Nequi', '1000');
  await page.getByRole('tab', { name: 'Historial' }).click();
  await page.getByRole('button', { name: 'Abrir acciones rápidas' }).click();
  await page.getByRole('button', { name: 'Nuevo Ingreso', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Guardar ingreso', exact: true })).toBeVisible();
  await expect(root).toHaveAttribute('data-launch-runs', '1');
  await expect(root).toHaveAttribute('data-launch-cards', '400:450,400:450,400:450,');
});
test('applies the selected accent and hides amounts across the main screens', async ({ page }) => {
  await page.goto('/');
  await createAccount(page, 'Nequi', '1000.75');
  const card = page.locator('.summary').first();
  await expect(card).toContainText('1.000,75');
  const jadeGradient = await card.evaluate((element) => getComputedStyle(element).backgroundImage);
  await page.getByRole('button', { name: 'Ocultar saldo' }).click();
  await expect(card).toContainText('$ ••••••');
  await expect(page.getByRole('button', { name: 'Ajustar saldo de Nequi' })).toContainText('$ ••••••');
  await page.getByRole('tab', { name: 'Resumen' }).click();
  await expect(page.locator('.totals')).toContainText('$ ••••••');
  await page.getByRole('tab', { name: 'Ajustes' }).click();
  await page.locator('#app-accent').click();
  await page.getByRole('radio', { name: 'Azul', exact: true }).click();
  await page.getByRole('tab', { name: 'Inicio' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue');
  expect(await card.evaluate((element) => getComputedStyle(element).backgroundImage)).not.toBe(jadeGradient);
  await expect(card).toContainText('$ ••••••');
  await page.getByRole('button', { name: 'Mostrar saldo' }).click();
  await expect(card).toContainText('1.000,75');
});
