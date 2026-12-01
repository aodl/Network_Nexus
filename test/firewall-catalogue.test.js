import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateEmbed } from '../web/bridge.js';
import { parseDashboard } from '../web/storage.js';

const catalogue = JSON.parse(readFileSync(new URL('../docs/examples/nns-review.json', import.meta.url)));
test('the trusted Firewall view uses one proposal binding and download-only optional capability', () => {
  const profile = { id: 'urn:ic-widgets:proposal-ids', major: 1 };
  const port = { id: 'proposals', profile };
  const definition = catalogue.widgets.find(row => row.definition === 'firewall-review');
  assert.deepEqual(definition, {
    definition: 'firewall-review', title: 'Firewall Review',
    origin: 'https://s45ab-wiaaa-aaaar-qcifq-cai.icp.net', path: '/firewall', inputs: [port], outputs: [],
    configuration: { version: 1, value: {} }, downloads: true,
  });
  assert.equal(validateEmbed(definition.origin, definition.path).href, definition.origin + definition.path);
  const view = parseDashboard(catalogue.dashboard).views.find(row => row.id === 'firewall-review');
  assert.deepEqual(view.inputs, [{ ...port, value: ['145100'] }]);
  assert.equal(view.widgets.length, 1);
  assert.deepEqual(view.bindings, [{ from: { input: 'proposals' }, to: { widget: view.widgets[0].id, port: 'proposals' } }]);
});
