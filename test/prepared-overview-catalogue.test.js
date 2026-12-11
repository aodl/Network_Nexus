import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateEmbed } from '../web/bridge.js';
import { parseDashboard, portableDashboard } from '../web/storage.js';

const catalogue = JSON.parse(readFileSync(new URL('../docs/examples/nns-review.json', import.meta.url)));

test('the default proposal overview uses the existing Inspector origin with download-only capability', () => {
  const inspector = catalogue.widgets.find(widget => widget.definition === 'inspector');
  const prepared = catalogue.widgets.find(widget => widget.definition === 'prepared-overview');
  assert.deepEqual(prepared, {
    definition: 'prepared-overview',
    title: 'Proposal overview',
    origin: inspector.origin,
    path: '/proposals',
    configuration: { version: 1, value: {} },
    inputs: [],
    outputs: [],
    downloads: true,
  });
  assert.equal(validateEmbed(prepared.origin, prepared.path).href, inspector.origin + '/proposals');
  const parsed = parseDashboard(catalogue.dashboard);
  assert.equal(catalogue.readingView, parsed.views[0].id);
  assert.deepEqual(parsed.views[0], {
    id: 'proposal-overview',
    title: 'Proposal overview',
    layout: 'stack',
    inputs: [],
    widgets: [{
      id: 'prepared-overview',
      title: 'Proposal overview',
      definition: 'prepared-overview',
      configuration: prepared.configuration,
      inputs: [],
      outputs: [],
    }],
    bindings: [],
  });
  assert.deepEqual(parseDashboard(portableDashboard(parsed)), parsed);
});
