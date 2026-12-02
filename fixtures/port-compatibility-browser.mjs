import assert from 'node:assert/strict';
import { provision } from './serve.mjs';

const servers = await provision();
let browser;
try {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  const catalogue = await fetch(servers.host + '/catalogue.json').then(response => response.json());
  const extra = { id: 'auxiliary', profile: { id: 'urn:example:auxiliary', major: 1 } };
  const producer = catalogue.widgets.find(row => row.definition === 'source');
  producer.inputs.push(extra);
  producer.outputs.push(extra);
  const saved = structuredClone(catalogue.dashboard);
  for (const view of saved.views) {
    const row = view.widgets.find(item => item.definition === 'source');
    row.inputs = [...producer.inputs].reverse();
    row.outputs = [...producer.outputs].reverse();
  }
  const first = saved.views[0];
  first.widgets.push({
    ...first.widgets[0], id: 'incompatible', title: 'Incompatible configuration',
    configuration: { version: 2, value: {} },
  });
  await page.addInitScript(document => {
    localStorage.setItem('network-nexus.dashboard.v1.' + document.id, JSON.stringify(document));
  }, saved);
  const requests = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === servers.host + '/catalogue.json') return route.fulfill({ json: catalogue });
    if (servers.origins.includes(url.origin)) return route.continue();
    requests.push(url.href);
    return route.abort();
  });
  await page.goto(servers.host);
  const view = page.locator('#current > section:not([hidden])');
  const observer = view.frameLocator('iframe[title="Palette observer"]');
  await observer.getByText('Received 1 swatches · blue', { exact: true }).waitFor();
  const incompatible = view.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Incompatible configuration', exact: true }),
  });
  await incompatible.getByText('Widget unavailable', { exact: true }).waitFor();
  assert.equal(await incompatible.locator('iframe').count(), 0);
  await page.getByRole('button', { name: 'Second view', exact: true }).click();
  await observer.getByText('Received 1 swatches · red', { exact: true }).waitFor();
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log('Reordered saved ports mounted and delivered bindings. The incompatible configuration was refused.');
} finally {
  await browser?.close();
  await servers.close();
}
