import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(import.meta.dirname, '../../../docs/report/screenshots');
const WIDTHS = [360, 768, 1024, 1440] as const;

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

for (const width of WIDTHS) {
  test(`Landing page at ${width}px has zero console errors and zero axe violations`, async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /Teach what you know\. Learn what you need\./i }),
    ).toBeVisible();

    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations).toEqual([]);
    expect(consoleErrors).toEqual([]);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `landing-${width}.png`),
      fullPage: true,
    });
  });

  test(`/design gallery at ${width}px has zero console errors and zero axe violations`, async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width, height: 900 });
    await page.goto('/design');
    await expect(
      page.getByRole('heading', { name: /The Exchange — Component Gallery/i }),
    ).toBeVisible();

    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations).toEqual([]);
    expect(consoleErrors).toEqual([]);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `design-${width}.png`),
      fullPage: true,
    });
  });
}
