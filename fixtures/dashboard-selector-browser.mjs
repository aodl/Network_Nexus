import assert from 'node:assert/strict';
import { join } from 'node:path';
import { provision } from './serve.mjs';

const servers = await provision();
let browser;
try {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const title = 'Previously saved review dashboard for cross-origin widget operations and Governance proposal review records';
  await page.addInitScript(({ origin, title }) => {
    if (location.origin !== origin) return;
    localStorage.setItem('network-nexus.dashboard.v1.long', JSON.stringify({
      version: 1, revision: 1, id: 'long', title,
      views: [{ id: 'saved', title: 'Saved view', layout: 'stack', widgets: [], inputs: [], bindings: [] }],
    }));
    localStorage.setItem('network-nexus.last-dashboard', 'long');
  }, { origin: servers.host, title });
  await page.goto(servers.host);
  const selector = page.getByRole('combobox', { name: 'Dashboard' });
  for (const width of [320, 390, 1360]) {
    await page.setViewportSize({ width, height: 844 });
    await selector.selectOption('long');
    await page.getByRole('button', { name: 'Saved view' }).waitFor();
    assert.equal(await selector.getAttribute('title'), title);
    assert.equal(await selector.locator('option:checked').textContent(), title);
    const dimensions = await selector.evaluate(node => ({
      page: document.documentElement.scrollWidth,
      right: node.getBoundingClientRect().right,
    }));
    assert.equal(dimensions.page, width);
    assert.ok(dimensions.right <= width);
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.SCREENSHOT_DIR, 'selector-' + width + '.png') });
    await selector.selectOption('guest');
    await page.getByRole('button', { name: 'First view' }).waitFor();
    console.log(width, 'px - full title retained; dashboard switching verified; document width', dimensions.page);
  }
} finally {
  await browser?.close();
  await servers.close();
}
