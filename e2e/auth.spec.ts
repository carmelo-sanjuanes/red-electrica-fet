import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, visibleNavigation, waitForAppReady } from './helpers';

// Cuentas, menú de cuenta, preferencias (tema Campo) y navegación con URL.
// Cada prueba usa su propio contexto (cookies limpias): empieza como visitante.

const DEMO_EMAIL = 'carmelo.ruiz@fet.edu.co';
const DEMO_PASSWORD = 'FET-demo-2026';
const DEMO_NAME = /Carmelo Ruiz/;

/** El botón "Ingresar" visible (barra lateral en escritorio, barra superior en móvil). */
const loginButton = (page: Page) =>
  page.getByRole('button', { name: 'Ingresar', exact: true }).filter({ visible: true }).first();

const accountButton = (page: Page) => page.getByRole('button', { name: DEMO_NAME }).filter({ visible: true }).first();

async function login(page: Page) {
  await loginButton(page).click();
  const dialog = page.getByRole('dialog', { name: /ingresar/i });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Correo electrónico').fill(DEMO_EMAIL);
  await dialog.getByLabel(/^Contraseña/).fill(DEMO_PASSWORD);
  await dialog.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(accountButton(page)).toBeVisible();
}

async function openAccountItem(page: Page, item: RegExp) {
  await accountButton(page).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: item }).click();
}

test.describe('Visitante', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);
  });

  test('lee el inicio sin cuenta y ve cómo ingresar', async ({ page }) => {
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(main.getByRole('article').first()).toBeVisible();
    await expect(loginButton(page)).toBeVisible();
    await expect(page).toHaveTitle('Noticias y actualizaciones · Comunidad Eléctrica FET');
  });

  test('"Me gusta" sin sesión abre el diálogo de ingreso, Escape lo cierra y devuelve el foco', async ({ page }) => {
    const like = page
      .getByRole('main')
      .getByRole('button', { name: /me gusta/i })
      .first();
    await like.click();
    const dialog = page.getByRole('dialog', { name: /ingresar/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog.getByLabel('Correo electrónico')).toBeFocused();
    await expect(dialog).toContainText('FET-demo-2026');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(like).toBeFocused();
  });

  test('el diálogo de ingreso abierto no tiene violaciones axe', async ({ page }) => {
    await loginButton(page).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    // Se acota al diálogo: el fondo queda inerte bajo la capa modal y lo cubre la prueba del inicio.
    await expectNoA11yViolations(page, { label: 'dialogo-ingreso', include: ['.modal'] });
    await page.getByRole('tab', { name: /crear cuenta/i }).click();
    await page.getByRole('button', { name: /leer el aviso de privacidad/i }).click();
    await expectNoA11yViolations(page, { label: 'dialogo-registro', include: ['.modal'] });
  });

  test('los errores del ingreso se anuncian y marcan el campo', async ({ page }) => {
    await loginButton(page).click();
    const dialog = page.getByRole('dialog', { name: /ingresar/i });
    await dialog.getByLabel('Correo electrónico').fill(DEMO_EMAIL);
    await dialog.getByLabel(/^Contraseña/).fill('contraseña-equivocada');
    await dialog.getByRole('button', { name: 'Ingresar', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Correo o contraseña incorrectos');
  });
});

test('ingresar, ver el nombre, tema Campo, foros con Atrás y cerrar sesión', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/#/inicio');
  await waitForAppReady(page);

  await test.step('ingresar con la cuenta demo', async () => {
    await login(page);
    await expect(accountButton(page)).toContainText(/Carmelo/);
  });

  await test.step('cambiar el tema a Campo / Sol', async () => {
    await openAccountItem(page, /preferencias de accesibilidad/i);
    const dialog = page.getByRole('dialog', { name: /preferencias de accesibilidad/i });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('radio', { name: /campo \/ sol/i }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'campo');
    await dialog.getByRole('button', { name: 'Listo' }).click();
    await expect(dialog).toBeHidden();
    // Persiste al recargar (localStorage) y se aplica antes del primer render.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'campo');
    await waitForAppReady(page);
  });

  await test.step('navegar a Foros técnicos y volver con Atrás', async () => {
    const nav = await visibleNavigation(page);
    await nav.getByRole('link', { name: /^Foros/ }).click();
    await expect(page).toHaveURL(/#\/foros$/);
    await expect(page).toHaveTitle('Foros técnicos · Comunidad Eléctrica FET');
    await expect(nav.getByRole('link', { name: /^Foros/ })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('main')).toBeFocused();

    await page.goBack();
    await expect(page).toHaveURL(/#\/inicio$/);
    await expect(page).toHaveTitle('Noticias y actualizaciones · Comunidad Eléctrica FET');
    await expect(nav.getByRole('link', { name: /^(Noticias|Inicio)/ })).toHaveAttribute('aria-current', 'page');

    await page.goForward();
    await expect(page).toHaveURL(/#\/foros$/);
  });

  await test.step('cerrar sesión', async () => {
    await openAccountItem(page, /cerrar sesión/i);
    await expect(loginButton(page)).toBeVisible();
    await expect(page.getByRole('button', { name: DEMO_NAME }).filter({ visible: true })).toHaveCount(0);
  });

  expect(errors, 'No debe haber errores de JavaScript').toEqual([]);
});

test('un enlace directo a un hilo abre #/foros/<id>', async ({ page }) => {
  await page.goto('/#/foros/thread-001');
  await waitForAppReady(page);
  await expect(page).toHaveTitle('Foros técnicos · Comunidad Eléctrica FET');
  const nav = await visibleNavigation(page);
  await expect(nav.getByRole('link', { name: /^Foros/ })).toHaveAttribute('aria-current', 'page');
});

test('la búsqueda global (combobox) encuentra y navega a un hilo del foro', async ({ page }) => {
  await page.goto('/');
  await waitForAppReady(page);
  await page.keyboard.press('/');
  const box = page.getByRole('combobox', { name: /buscar/i });
  await expect(box).toBeFocused();
  await box.fill('puesta a tierra');
  const listbox = page.getByRole('listbox', { name: /resultados/i });
  await expect(listbox).toBeVisible();
  await expect(box).toHaveAttribute('aria-expanded', 'true');
  await expect(listbox.getByRole('group', { name: 'Foros' })).toBeVisible();
  await expectNoA11yViolations(page, { label: 'busqueda-abierta', include: ['.searchbox'] });
  // Flechas hasta la primera opción del grupo Foros.
  const options = listbox.getByRole('option');
  const forumGroupFirst = listbox.getByRole('group', { name: 'Foros' }).getByRole('option').first();
  const target = await forumGroupFirst.getAttribute('id');
  const ids = await options.evaluateAll((els) => els.map((e) => e.id));
  for (let i = 0; i <= ids.indexOf(target ?? ''); i++) await box.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', target ?? '');
  await box.press('Enter');
  await expect(page).toHaveURL(/#\/foros\/[\w-]+$/);
});

test.describe('Temas sin violaciones axe', () => {
  for (const theme of ['light', 'dark', 'campo'] as const) {
    test(`inicio con tema ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => {
        try {
          localStorage.setItem(
            'red-electrica-fet:prefs',
            JSON.stringify({ theme: t, textScale: '100', motion: 'reduce' }),
          );
        } catch {
          /* sin almacenamiento */
        }
      }, theme);
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await waitForAppReady(page);
      await expectNoA11yViolations(page, { label: `inicio-tema-${theme}` });
      await loginButton(page).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoA11yViolations(page, { label: `dialogo-tema-${theme}`, include: ['.modal'] });
    });
  }
});
