import { expect, test } from '@playwright/test';
import { expectNoA11yViolations, visibleNavigation, waitForAppReady } from './helpers';

// Pruebas de humo: carga, estructura semántica, teclado y accesibilidad automática.
// Los selectores usan rol y nombre accesible para sobrevivir a cambios visuales.

test.describe('Inicio', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);
  });

  test('tiene título descriptivo e idioma español', async ({ page }) => {
    await expect(page).toHaveTitle(/Comunidad Eléctrica FET/i);
    await expect(page.locator('html')).toHaveAttribute('lang', /^es/);
  });

  test('expone los landmarks main y nav', async ({ page }) => {
    await expect(page.getByRole('main')).toHaveCount(1);
    const nav = await visibleNavigation(page);
    await expect(nav).toBeVisible();
    // Toda navegación debe tener al menos un control operable.
    await expect(nav.locator('a[href], button').first()).toBeVisible();
  });

  test('el enlace "saltar al contenido" funciona con teclado', async ({ page }) => {
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: /saltar|ir al contenido/i }).first();
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();

    await page.keyboard.press('Enter');
    // El foco debe quedar en <main> o dentro de él.
    await expect
      .poll(() => page.evaluate(() => !!document.activeElement?.closest('main')), {
        message: 'Tras activar el skip link el foco debe estar en el contenido principal',
      })
      .toBe(true);
    // Y el siguiente Tab no vuelve a la navegación: avanza dentro del contenido.
    await page.keyboard.press('Tab');
    const inMainOrAfter = await page.evaluate(() => {
      const el = document.activeElement;
      const main = document.querySelector('main');
      if (!el || !main) return false;
      return main.contains(el) || !!(main.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(inMainOrAfter, 'El orden de tabulación tras el skip link debe continuar en el contenido').toBe(true);
  });

  test('no tiene violaciones axe (WCAG 2.2 AA)', async ({ page }) => {
    await expectNoA11yViolations(page, { label: 'inicio' });
  });
});

test('recorre las vistas de la navegación principal sin errores ni violaciones axe', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await waitForAppReady(page);

  const nav = await visibleNavigation(page);
  const items = nav.locator('a[href], button');
  const names = (await items.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  expect(names.length, 'La navegación principal debe ofrecer vistas').toBeGreaterThan(0);

  for (const name of names) {
    await test.step(`vista «${name}»`, async () => {
      const current = await visibleNavigation(page);
      const item = current
        .getByRole('button', { name, exact: true })
        .or(current.getByRole('link', { name, exact: true }));
      await item.first().click();
      const main = await waitForAppReady(page);
      await expect(main).toBeVisible();
      await expect(item.first()).toHaveAttribute('aria-current', 'page');
      // Cada vista tiene su URL (#/…) y un título de documento propio.
      await expect(page).toHaveURL(/#\/[a-z]+/);
      await expect(page).toHaveTitle(/ · Comunidad Eléctrica FET$/);
      await expectNoA11yViolations(page, { label: `vista ${name}`, soft: true });
    });
  }

  expect(errors, 'No debe haber errores de JavaScript al navegar').toEqual([]);
});
