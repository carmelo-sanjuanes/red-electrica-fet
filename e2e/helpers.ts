import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

/** Etiquetas axe para WCAG 2.2 AA (incluye los niveles A/AA de 2.0 y 2.1). */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const;

type Impact = 'minor' | 'moderate' | 'serious' | 'critical';

export interface A11yOptions {
  /** Nombre del estado o vista analizada (aparece en el reporte). */
  label?: string;
  /** Limita el análisis a estos selectores (p. ej. un diálogo abierto). */
  include?: string[];
  /** Selectores a excluir del análisis (p. ej. contenido de terceros). */
  exclude?: string[];
  /** Reglas axe a desactivar, con justificación documentada en docs/a11y/. */
  disableRules?: string[];
  /** Impactos que hacen fallar la prueba. Por defecto, todos. */
  failOn?: Impact[];
  /** true: registra el fallo sin detener la prueba (para recorrer varias vistas). */
  soft?: boolean;
}

/** Texto legible de las violaciones: regla, impacto, ayuda y elementos afectados. */
export function formatViolations(violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations']): string {
  return violations
    .map((v) => {
      const nodes = v.nodes
        .slice(0, 8)
        .map(
          (n) =>
            `      - ${n.target.join(' ')}${n.failureSummary ? `\n        ${n.failureSummary.replace(/\n/g, '\n        ')}` : ''}`,
        )
        .join('\n');
      const more = v.nodes.length > 8 ? `\n      … y ${v.nodes.length - 8} elementos más` : '';
      return `  [${v.impact ?? 'n/a'}] ${v.id}: ${v.help}\n    ${v.helpUrl}\n${nodes}${more}`;
    })
    .join('\n');
}

/**
 * Ejecuta axe-core (WCAG 2.2 AA) sobre la página y falla si hay violaciones.
 * Adjunta el resultado completo en JSON al reporte de Playwright.
 */
export async function expectNoA11yViolations(page: Page, options: A11yOptions = {}): Promise<void> {
  const { label = page.url(), include = [], exclude = [], disableRules = [], failOn, soft = false } = options;
  // Cast: @axe-core/playwright tipa `Page` con su propio playwright-core (versión distinta a @playwright/test).
  let builder = new AxeBuilder({
    page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'],
  }).withTags([...WCAG_TAGS]);
  for (const selector of include) builder = builder.include(selector);
  for (const selector of exclude) builder = builder.exclude(selector);
  if (disableRules.length) builder = builder.disableRules(disableRules);

  // Espera a que terminen las animaciones de entrada: con opacidad parcial axe mide colores intermedios.
  await settleAnimations(page);
  const results = await builder.analyze();
  const relevant = failOn
    ? results.violations.filter((v) => v.impact && failOn.includes(v.impact as Impact))
    : results.violations;

  await test.info().attach(`axe-${label.replace(/[^\w-]+/g, '_')}.json`, {
    body: JSON.stringify(results.violations, null, 2),
    contentType: 'application/json',
  });

  const message = `Violaciones de accesibilidad (axe, WCAG 2.2 AA) en «${label}»:\n${formatViolations(relevant)}`;
  const summary = relevant.map((v) => `[${v.impact ?? 'n/a'}] ${v.id} (${v.nodes.length} elementos)`);
  const assertion = soft ? expect.soft(summary, message) : expect(summary, message);
  assertion.toEqual([]);
}

/** Espera a que terminen las animaciones CSS/Web Animations en curso (máx. 3 s). */
export async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const pending = document.getAnimations().map((a) => a.finished.catch(() => undefined));
    await Promise.race([Promise.all(pending), new Promise((r) => setTimeout(r, 3000))]);
  });
}

/** Espera a que la aplicación termine la carga inicial (sin indicadores de carga en main). */
export async function waitForAppReady(page: Page): Promise<Locator> {
  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  await expect(main.getByRole('heading').first()).toBeVisible();
  await expect(main.locator('[aria-busy="true"]')).toHaveCount(0);
  return main;
}

/** Devuelve la navegación principal visible (escritorio: barra lateral; móvil: barra inferior). */
export async function visibleNavigation(page: Page): Promise<Locator> {
  const navs = page.getByRole('navigation');
  const count = await navs.count();
  for (let i = 0; i < count; i++) {
    const nav = navs.nth(i);
    if (await nav.isVisible()) return nav;
  }
  throw new Error('No hay ningún landmark <nav> visible en la página.');
}
