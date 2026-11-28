import assert from 'node:assert/strict';
import { provision } from './serve.mjs';

const servers = await provision();
let browser;
try {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
  const rejected = [], errors = [];
  await page.route('**/*', route => {
    if (servers.origins.includes(new URL(route.request().url()).origin)) return route.continue();
    rejected.push(route.request().url());
    return route.abort();
  });
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(20000);
  await page.goto(servers.host);
  const observation = page.frameLocator('#current > section:not([hidden]) iframe[title="Palette observer"]').locator('#result');
  const see = text => observation.getByText(text, { exact: true }).waitFor();
  try { await see('Received 1 swatches · blue'); } catch (error) {
    console.log({ rejected, errors, body: await page.locator('body').innerText(),
      frames: await Promise.all(page.frames().slice(1).map(async frame => [frame.url(), await frame.locator('body').innerText()])) });
    throw error;
  }
  const frame = page.locator('#current > section:not([hidden]) iframe[title="Palette observer"]');
  await frame.evaluate(node => { node.dataset.reuse = 'first'; });
  await page.getByRole('button', { name: 'First view' }).click();
  assert.equal(await frame.getAttribute('data-reuse'), 'first');
  await page.getByRole('button', { name: 'Second view' }).click();
  await see('Received 1 swatches · red');
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  const change = async values => {
    await page.locator('#current > section:not([hidden])').getByRole('textbox', { name: 'palette' }).fill(JSON.stringify(values));
    await page.getByRole('button', { name: 'Apply palette' }).click();
  };
  await change(['slow']);
  await change([]);
  await see('Received 0 swatches ·');
  await page.getByRole('button', { name: 'First view' }).click();
  await see('Received 1 swatches · blue');
  assert.equal(await frame.getAttribute('data-reuse'), 'first');
  await page.getByRole('button', { name: 'Save dashboard' }).click();
  await page.getByText('Dashboard saved in this browser.').waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Second view' }).click();
  await see('Received 0 swatches ·');
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  await page.locator('#current > section:not([hidden])').getByLabel('Add widget').selectOption('silent');
  const silent = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Silent widget' }) });
  await silent.getByText('Widget did not respond').waitFor();
  await silent.getByText('Widget settings').click();
  await silent.getByRole('button', { name: 'Remove widget' }).click();
  assert.equal(await silent.count(), 0);
  await page.getByText('Dashboard settings', { exact: true }).click();
  await page.getByRole('textbox', { name: 'New dashboard name' }).fill('Colour workspace');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Create dashboard', exact: true }).click();
  await page.getByText('This view is empty. Open Edit dashboard to add widgets.').waitFor();
  await page.getByText('View settings', { exact: true }).click();
  await page.getByRole('textbox', { name: 'New view name' }).fill('Swatches');
  await page.getByRole('button', { name: 'Create view', exact: true }).click();
  for (const id of ['source', 'observer']) await page.locator('#current > section:not([hidden])').getByLabel('Add widget').selectOption(id);
  const settings = async (title, connection) => {
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    await card.getByText('Widget settings', { exact: true }).click();
    await card.getByLabel('Input palette', { exact: true }).selectOption({ label: connection });
  };
  await settings('Palette producer', 'New view input');
  await settings('Palette observer', 'Palette producer · palette');
  await change(['green', 'blue']);
  await see('Received 2 swatches · green, blue');
  await page.getByRole('button', { name: 'Save dashboard' }).click();
  await page.getByText('Dashboard saved in this browser.', { exact: true }).waitFor();
  await page.reload();
  assert.equal(await page.getByRole('button', { name: 'Swatches', exact: true }).getAttribute('aria-pressed'), 'true');
  await see('Received 2 swatches · green, blue');
  assert.deepEqual(rejected, []);
  assert.deepEqual(errors, []);
  console.log('Verified separate widget origins, two isolated views, replaced inputs, empty scope, browser save and recovery. External requests: 0.');
} finally {
  await browser?.close();
  await servers.close();
}
