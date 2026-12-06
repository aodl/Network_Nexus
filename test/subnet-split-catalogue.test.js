import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateView } from '../web/composition.js';
import { validateEmbed } from '../web/bridge.js';

test('the prepared Split Review uses two independent instances of the same Map definition', () => {
  const catalogue = JSON.parse(readFileSync(new URL('../docs/examples/nns-review.json', import.meta.url)));
  const view = catalogue.dashboard.views.find(row => row.id === 'split-review');
  validateView(view);
  const inspector = catalogue.widgets.find(row => row.definition === 'split-inspector');
  const map = catalogue.widgets.find(row => row.definition === 'split-map');
  for (const widget of [inspector, map]) validateEmbed(widget.origin, widget.path);
  const oldInspector = catalogue.widgets.find(row => row.definition === 'boundary-inspector');
  const oldMap = catalogue.widgets.find(row => row.definition === 'boundary-map');
  assert.equal(inspector.origin, oldInspector.origin);
  assert.equal(map.origin, oldMap.origin);
  assert.equal(inspector.downloads, true);
  assert.equal(map.downloads, false);
  assert.deepEqual(view.widgets.filter(row => row.definition === 'split-map').map(row => row.id),
    ['split-remaining', 'split-destination']);
  assert.deepEqual(view.bindings.slice(1).map(({ from, to }) => [from.port, to.widget, to.port]),
    [['remaining', 'split-remaining', 'scene'], ['destination', 'split-destination', 'scene']]);
  assert.deepEqual(inspector.outputs.map(row => row.profile), [map.inputs[0].profile, map.inputs[0].profile]);
});
