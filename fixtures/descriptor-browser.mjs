import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { provision } from './serve.mjs';

const servers = await provision();
let browser;
try {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1150, height: 800 } });
  const outside = [];
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === servers.host) return route.continue();
    outside.push(route.request().url());
    return route.abort();
  });
  await page.goto(servers.host + '/tools/descriptors/index.html');
  const file = page.getByLabel('Descriptor JSON');
  const original = JSON.parse(await readFile(new URL('../tools/descriptors/fixtures/jupiter-memo-tracker.json', import.meta.url)));
  const set = value => file.setInputFiles({ name: 'descriptor.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
  const markup = '<img src="https://example.invalid/img" onerror="alert(1)">';
  await set({ ...original, title: markup });
  await page.getByRole('heading', { name: markup, exact: true }).waitFor();
  assert.equal(await page.locator('img, iframe, object, embed').count(), 0);
  await set(original);
  await page.getByRole('heading', { name: original.title, exact: true }).waitFor();
  await page.getByText(/Certificate verification and catalogue approval are pending/).waitFor();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download catalogue proposal' }).click();
  const downloaded = JSON.parse(await readFile(await (await pending).path()));
  assert.deepEqual(downloaded.requestedCapabilities, ['externalLinks']);
  assert.deepEqual(downloaded.approvedCapabilities, []);
  if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/descriptor-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/descriptor-mobile.png' });
  await set({ ...original, entryPath: '/embed?redirect=true' });
  await page.getByRole('status').getByText(/Invalid widget origin or embed path/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Download catalogue proposal' }).count(), 0);
  assert.deepEqual(outside, []);
  console.log('Verified inert file preview, literal publisher content and proposal download. Outside requests: 0.');
} finally {
  await browser?.close();
  await servers.close();
}
