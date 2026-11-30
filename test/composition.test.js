import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createView, validateView } from '../web/composition.js';
import { dashboards, parseDashboard, portableDashboard } from '../web/storage.js';
import { validateEmbed } from '../web/bridge.js';

const profile = { id: 'urn:example:palette', major: 1 };
const config = { version: 1, value: {} };
const rows = (id, inputs, outputs) => ({ id, title: id, definition: id, configuration: config,
  inputs: inputs.map(id => ({ id, profile })), outputs: outputs.map(id => ({ id, profile })) });
const bind = (source, port, target) => ({ from: { widget: source, port }, to: { widget: target, port } });
const view = () => ({ id: 'one', title: 'One', layout: 'two-column', inputs: [{ id: 'pick', profile }],
  widgets: [rows('producer', ['input'], ['color']), rows('consumer', ['color'], [])],
  bindings: [{ from: { input: 'pick' }, to: { widget: 'producer', port: 'input' } }, bind('producer', 'color', 'consumer')] });

test('a finite ready-empty output differs from pending and stale results stay superseded', () => {
  const delivered = new Map();
  const live = createView(view(), (id, data) => delivered.set(id, data));
  assert.deepEqual(delivered.get('consumer').values.color, { kind: 'waiting' });
  live.setInput('pick', 'first');
  const first = live.snapshot('producer').generation;
  const publication = { generation: first, sequence: 1, values: { color: { kind: 'ready', profile, revision: 'a', value: [] } } };
  assert.ok(live.publish('producer', publication));
  assert.deepEqual(delivered.get('consumer').values.color.value, []);
  assert.equal(live.publish('producer', publication), false);
  live.setInput('pick', 'second');
  assert.deepEqual(delivered.get('consumer').values.color, { kind: 'waiting' });
  assert.equal(live.publish('producer', { ...publication, sequence: 6 }), false);
  const generation = live.reconnect('producer').generation;
  assert.ok(generation > first);
  assert.ok(live.publish('producer', { generation, sequence: 1, values: { color: { kind: 'unavailable', reason: 'test', retryable: true } } }));
  assert.equal(delivered.get('consumer').values.color.kind, 'unavailable');
  assert.equal(Object.keys(live.document()).includes('outputs'), false);
});

test('validates ports by profile, permits zero anchors, and rejects incompatible, duplicate and cyclic connections', () => {
  const local = view();
  assert.doesNotThrow(() => validateView({ ...local, inputs: [], bindings: local.bindings.slice(1) }));
  assert.throws(() => validateView({ ...local, bindings: [...local.bindings, local.bindings[1]] }), /duplicate binding/);
  const branch = view();
  branch.widgets[1].inputs[0] = { id: 'color', profile: { ...profile, major: 2 } };
  assert.throws(() => validateView(branch), /Invalid or duplicate binding/);
  const cycle = { ...local, inputs: [], widgets: [rows('producer', ['color'], ['color']), rows('consumer', ['color'], ['color'])],
    bindings: [bind('producer', 'color', 'consumer'), bind('consumer', 'color', 'producer')] };
  assert.throws(() => validateView(cycle), /acyclic/);
});

test('browser persistence protects a newer revision and saves view inputs without runtime output', async () => {
  const storage = new Map();
  const store = dashboards({ getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    { request: async (_, work) => work() });
  const initial = { version: 1, id: 'guest', title: 'Guest', revision: 0, views: [view()] };
  initial.views[0].columns = 3;
  const latest = await store.save(initial);
  assert.equal(latest.revision, 1);
  assert.equal(store.load('guest').views[0].id, 'one');
  assert.equal(store.load('guest').views[0].columns, 3);
  await assert.rejects(store.save(initial), /newer dashboard/);
});

test('frame validation rejects arbitrary, raw and unchecked redirect destinations', () => {
  for (const [origin, path] of [
    ['https://foreign.example', '/embed'], ['https://raw.icp.net', '/embed'],
    ['http://127.0.0.1:8090', '//127.0.0.1:8091/embed'], ['http://127.0.0.1:8090', '/a/../embed'],
    ['https://name:secret@a.icp.net', '/embed'],
  ]) assert.throws(() => validateEmbed(origin, path, { local: true }), /Invalid/);
  assert.equal(validateEmbed('https://s45ab-wiaaa-aaaar-qcifq-cai.icp.net', '/embed').pathname, '/embed');
  assert.throws(() => validateEmbed('https://t45ab-wiaaa-aaaar-qcifq-cai.icp.net', '/embed'), /Invalid/);
  assert.equal(validateEmbed('http://127.0.0.1:8090', '/embed', { local: true }).pathname, '/embed');
});

test('reconciliation retains accepted values during editing and invalidates only changed connections', () => {
  const deliveries = [];
  const live = createView(view(), (id, snapshot) => deliveries.push({ id, snapshot }));
  live.setInput('pick', 'first');
  const producer = live.snapshot('producer');
  const published = { generation: producer.generation, sequence: 1,
    values: { color: { kind: 'ready', profile, revision: 'accepted', value: [] } } };
  assert.ok(live.publish('producer', published));
  const consumer = live.snapshot('consumer');
  const document = live.document();
  delete document.inputs[0].revision;
  document.title = 'Renamed';
  document.columns = 3;
  document.widgets.reverse();
  document.widgets.push(rows('unrelated', [], []));
  deliveries.length = 0;
  live.reconcile(document);
  assert.deepEqual(deliveries.map(item => item.id), ['unrelated']);
  assert.deepEqual(live.snapshot('producer'), producer);
  assert.deepEqual(live.snapshot('consumer'), consumer);
  document.widgets.pop();
  document.bindings.pop();
  deliveries.length = 0;
  live.reconcile(document);
  assert.deepEqual(deliveries.map(item => item.id), ['consumer']);
  assert.deepEqual(live.snapshot('producer'), producer);
  assert.equal(live.snapshot('consumer').values.color.kind, 'unbound');
  document.bindings.push(bind('producer', 'color', 'consumer'));
  document.widgets.find(row => row.id === 'producer').configuration.value = { hue: 'red' };
  live.reconcile(document);
  assert.equal(live.snapshot('consumer').values.color.kind, 'waiting');
  assert.equal(live.publish('producer', { ...published, sequence: 2 }), false);
});

test('sidebar layout retains existing widget sessions and bindings', () => {
  const config = view();
  const live = createView(config, () => {});
  live.setInput('pick', 'blue');
  const { generation } = live.snapshot('producer');
  const value = { kind: 'ready', profile, revision: 'blue', value: 'blue' };
  assert.ok(live.publish('producer', { generation, sequence: 1, values: { color: value } }));
  const sidebar = { ...live.document(), layout: 'sidebar' };
  validateView(sidebar);
  live.reconcile(sidebar);
  assert.equal(live.snapshot('producer').generation, generation);
  assert.deepEqual(live.snapshot('consumer').values.color, value);
});

test('sidebar dashboards have a supported fallback in saved and exported documents', async () => {
  const storage = new Map();
  const store = dashboards({ getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    { request: async (_, work) => work() });
  const legacyView = { ...view(), id: 'legacy', columns: 3 };
  const sidebar = { ...view(), layout: 'sidebar' };
  const dashboard = { version: 1, id: 'guest', title: 'Guest', revision: 0, views: [sidebar, legacyView] };
  const saved = await store.save(dashboard);
  const bytes = JSON.parse(storage.get('network-nexus.dashboard.v1.guest'));
  assert.equal(bytes.views[0].layout, 'stack');
  assert.equal(bytes.views[0].layoutPreference, 'sidebar');
  assert.deepEqual(bytes.views[1], legacyView);
  assert.deepEqual(store.load('guest'), saved);
  assert.deepEqual(parseDashboard(portableDashboard(saved)), saved);
});

test('prepared gallery has independently configured tracker instances and an unchanged review baseline', async () => {
  const candidate = JSON.parse(await readFile(new URL('../docs/examples/nns-review.json', import.meta.url)));
  const fleet = candidate.dashboard.views.find(view => view.id === 'canister-fleet');
  const tracker = candidate.widgets.find(row => row.definition === 'jupiter-memo-tracker');
  assert.equal(fleet.layout, 'gallery');
  assert.deepEqual(fleet.bindings, []);
  assert.equal(fleet.widgets.length, 7);
  assert.equal(new Set(fleet.widgets.map(widget => widget.title)).size, 7);
  assert.equal(new Set(fleet.widgets.map(widget => widget.configuration.value.initial)).size, 7);
  for (const widget of fleet.widgets) {
    assert.equal(widget.definition, tracker.definition);
    assert.deepEqual(widget.inputs, tracker.inputs);
  }
  assert.equal(candidate.dashboard.views.find(view => view.id === 'canister-tracker-demo').widgets[0]
    .configuration.value.initial, 'ss2fx-dyaaa-aaaar-qacoq-cai');
  assert.equal(portableDashboard(candidate.dashboard).views.find(view => view.id === fleet.id).layout, 'stack');
});
