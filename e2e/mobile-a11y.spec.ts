import { devices, expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { waitForAppReady } from './helpers';

// Regresiones de la auditoría de accesibilidad (nov. 2026): maquetación móvil con texto grande
// y gestión del foco al votar, validar e inscribirse.

const PASSWORD = 'FET-demo-2026';
const PREFS_KEY = 'red-electrica-fet:prefs';

async function openPage(
  browser: Browser,
  baseURL: string | undefined,
  options: BrowserContextOptions,
  { textScale = '100', email }: { textScale?: '100' | '115' | '130'; email?: string } = {},
): Promise<Page> {
  const context = await browser.newContext({
    ...options,
    baseURL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
  });
  await context.addInitScript(
    ([key, value]) => {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* sin almacenamiento: valores por defecto */
      }
    },
    [PREFS_KEY, JSON.stringify({ theme: 'light', textScale, motion: 'reduce' })] as const,
  );
  if (email) {
    const res = await context.request.post('/api/auth/login', {
      data: { email, password: PASSWORD },
      headers: { Origin: new URL(baseURL ?? 'http://localhost').origin },
    });
    expect(res.ok(), `ingreso de ${email}`).toBe(true);
  }
  return context.newPage();
}

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('Móvil: chat y reflujo', () => {
  // Contextos propios con su viewport: basta un proyecto.
  test.beforeEach(() => test.skip(test.info().project.name !== 'mobile-chromium', 'basta un proyecto'));

  const viewports: [string, BrowserContextOptions, '100' | '130'][] = [
    ['Pixel 7, texto 100 %', { ...devices['Pixel 7'] }, '100'],
    ['Pixel 7, texto 130 %', { ...devices['Pixel 7'] }, '130'],
    ['360×740, texto 130 %', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }, '130'],
  ];

  for (const [label, options, textScale] of viewports) {
    test(`el campo del chat y «Enviar» quedan por encima de la barra inferior (${label})`, async ({
      browser,
      baseURL,
    }) => {
      const page = await openPage(browser, baseURL, options, { textScale, email: 'carmelo.ruiz@fet.edu.co' });
      await page.goto('/#/chat');
      await page
        .getByRole('button', { name: /general-fet/ })
        .first()
        .click();
      const draft = page.locator('#chat-draft');
      const send = page.getByRole('button', { name: 'Enviar mensaje' });
      await draft.focus();
      await expect(draft).toBeInViewport({ ratio: 1 });
      await expect(send).toBeInViewport({ ratio: 1 });

      const navTop = await page.locator('.mobile-nav').evaluate((el) => el.getBoundingClientRect().top);
      for (const el of [draft, send]) {
        const box = await el.boundingBox();
        expect(box, 'el control debe tener caja').not.toBeNull();
        expect(box!.y + box!.height, 'el control no debe quedar bajo la barra inferior').toBeLessThanOrEqual(
          navTop + 0.5,
        );
      }
      // El punto central del campo enfocado es el propio campo (no la barra): foco no oculto (2.4.11).
      const hit = await draft.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el;
      });
      expect(hit).toBe(true);
      await page.context().close();
    });
  }

  for (const [hash, email] of [
    ['#/inicio', undefined],
    ['#/chat', 'carmelo.ruiz@fet.edu.co'],
    ['#/directorio', undefined],
  ] as const) {
    test(`sin desplazamiento horizontal a 320 px en ${hash} (texto 100 y 130 %)`, async ({ browser, baseURL }) => {
      for (const textScale of ['100', '130'] as const) {
        const page = await openPage(
          browser,
          baseURL,
          { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true },
          { textScale, email },
        );
        await page.goto(`/${hash}`);
        await waitForAppReady(page);
        expect(await noHorizontalScroll(page), `${hash} a 320 px y ${textScale} %`).toBeLessThanOrEqual(0);
        // Ninguna etiqueta de la barra inferior queda cortada.
        const cut = await page
          .locator('.mobile-nav-item')
          .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
        expect(cut, 'etiquetas cortadas en la barra inferior').toEqual([]);
        await page.context().close();
      }
    });
  }
});

test.describe('Foco tras acciones', () => {
  test.beforeEach(() => test.skip(test.info().project.name !== 'desktop-chromium', 'basta un proyecto'));

  test('votar con el teclado conserva el foco en el mismo botón', async ({ browser, baseURL }) => {
    const page = await openPage(
      browser,
      baseURL,
      { viewport: { width: 1366, height: 900 } },
      { email: 'carmelo.ruiz@fet.edu.co' },
    );
    await page.goto('/#/foros/thread-004');
    await waitForAppReady(page);
    const key = await page
      .locator('.reply-card .vote-btn[data-focus-key$="-up"]:not([disabled])')
      .first()
      .getAttribute('data-focus-key');
    expect(key).toBeTruthy();
    const up = page.locator(`[data-focus-key="${key}"]`);
    await up.focus();
    const before = (await up.getAttribute('aria-pressed')) ?? 'false';
    const after = before === 'true' ? 'false' : 'true';
    await page.keyboard.press('Enter');
    await expect(up).toHaveAttribute('aria-pressed', after);
    // Mientras se guarda el voto el botón no se deshabilita (aria-disabled): el foco no cae a <body>.
    await expect(up).toBeFocused();
    await expect(up).not.toHaveAttribute('aria-disabled', 'true');
    await expect(up).toBeFocused();
    // Deshacer el voto: el foco sigue en el mismo botón.
    await page.keyboard.press('Enter');
    await expect(up).toHaveAttribute('aria-pressed', before);
    await expect(up).not.toHaveAttribute('aria-disabled', 'true');
    await expect(up).toBeFocused();
    await page.context().close();
  });

  test('validar una respuesta conserva el foco aunque la lista se reordene', async ({ browser, baseURL }) => {
    const page = await openPage(
      browser,
      baseURL,
      { viewport: { width: 1366, height: 900 } },
      { email: 'cmendoza@fet.edu.co' },
    );
    await page.goto('/#/foros/thread-002');
    await waitForAppReady(page);
    const btn = page.locator('[data-focus-key^="validate-"]').last();
    const key = await btn.getAttribute('data-focus-key');
    const target = page.locator(`[data-focus-key="${key}"]`);
    const label = (await target.innerText()).trim();
    await target.focus();
    await page.keyboard.press('Enter');
    await expect(target).not.toHaveText(label);
    await expect(target).toBeFocused();
    // Volver al estado inicial.
    await page.keyboard.press('Enter');
    await expect(target).toHaveText(label);
    await expect(target).toBeFocused();
    await page.context().close();
  });

  test('al inscribirse el foco pasa a «Cancelar inscripción» y al cancelar vuelve a «Inscribirme»', async ({
    browser,
    baseURL,
  }) => {
    const page = await openPage(
      browser,
      baseURL,
      { viewport: { width: 1366, height: 900 } },
      { email: 'carmelo.ruiz@fet.edu.co' },
    );
    await page.goto('/#/cursos');
    await waitForAppReady(page);
    const card = page
      .getByRole('main')
      .locator('article.card')
      .filter({ has: page.getByRole('button', { name: 'Inscribirme', exact: true }) })
      .first();
    const cardId = await card.getAttribute('id');
    const enroll = card.getByRole('button', { name: 'Inscribirme', exact: true });
    expect(cardId).toBeTruthy();
    const scoped = page.locator(`[id="${cardId}"]`);
    await enroll.focus();
    await page.keyboard.press('Enter');
    const cancel = scoped.getByRole('button', { name: 'Cancelar inscripción' });
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(scoped.getByRole('button', { name: 'Inscribirme', exact: true })).toBeFocused();
    await page.context().close();
  });

  test('«Hacer una pregunta» lleva el foco al primer campo del formulario', async ({ browser, baseURL }) => {
    const page = await openPage(
      browser,
      baseURL,
      { viewport: { width: 1366, height: 900 } },
      { email: 'carmelo.ruiz@fet.edu.co' },
    );
    await page.goto('/#/foros');
    await waitForAppReady(page);
    await page.getByRole('button', { name: 'Hacer una pregunta' }).click();
    await expect(page.getByRole('combobox', { name: 'Categoría' })).toBeFocused();
    await page.context().close();
  });

  test('Escape cierra el diálogo aunque antes se haya hecho clic en el fondo', async ({ browser, baseURL }) => {
    const page = await openPage(browser, baseURL, { viewport: { width: 1366, height: 900 } });
    await page.goto('/');
    await waitForAppReady(page);
    await page.getByRole('button', { name: 'Ingresar', exact: true }).filter({ visible: true }).first().click();
    const dialog = page.getByRole('dialog', { name: /ingresar/i });
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.context().close();
  });
});
