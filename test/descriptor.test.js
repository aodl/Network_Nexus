import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseDescriptor, maxDescriptorBytes, reviewProposal } from '../tools/descriptors/descriptor.js';
import { exactSource } from '../tools/descriptors/certification.mjs';
import { createView } from '../web/composition.js';
import { parseDashboard, portableDashboard } from '../web/storage.js';

const directory = new URL('../tools/descriptors/fixtures/', import.meta.url);
const read = name => readFileSync(new URL(name + '.json', directory));
const fixture = name => JSON.parse(read(name));
const encode = value => new TextEncoder().encode(JSON.stringify(value));
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';

test('actual accepted widget fixtures keep their ports and defaults while requests stay unapproved', () => {
  for (const filename of readdirSync(directory).filter(name => !/^(saved-|certified-)/.test(name))) {
    const bytes = readFileSync(new URL(filename, directory));
    const descriptor = parseDescriptor(bytes, { host, source: JSON.parse(bytes).origin + '/.well-known/widget.json' });
    const proposal = reviewProposal(descriptor, createHash('sha256').update(bytes).digest('hex'));
    assert.equal(proposal.kind, 'network-nexus/catalogue-proposal');
    assert.equal(proposal.requiresReview, true);
    assert.equal(proposal.descriptor.verification.status, 'local-unverified');
    assert.deepEqual(proposal.requestedCapabilities, descriptor.requestedCapabilities);
    assert.deepEqual(proposal.approvedCapabilities, []);
    assert.equal('widgets' in proposal || 'dashboard' in proposal, false);
    for (const capability of ['externalLinks', 'downloads']) assert.equal(capability in proposal.suggestedEntry, false);
  }
  assert.deepEqual(fixture('jupiter-memo-tracker').requestedCapabilities, ['externalLinks']);
  assert.deepEqual(fixture('inspector').requestedCapabilities, ['downloads']);
});

test('malformed, ambiguous, cross-origin and oversized proposals are rejected', () => {
  const base = fixture('jupiter-watchlist');
  for (const change of [
    { schemaVersion: 2 }, { protocol: 'network-nexus/1.0' }, { widgetId: '__proto__' },
    { origin: 'https://www.jupiter-faucet.com' }, { origin: base.origin.replace('.icp.net', '.raw.icp.net') },
    { entryPath: '/embed?mode=tracker' }, { entryPath: '/routes/../memo-tracker' }, { entryPath: '/embed//nested' },
    { embeddingOrigins: [base.origin] }, { embeddingOrigins: [host, host] },
    { requestedCapabilities: ['allow-top-navigation'] }, { downloads: true },
    { outputs: [base.outputs[0], base.outputs[0]] },
    { configuration: { ...base.configuration, defaults: { watchlist: [{ label:'Canister', canister:123 }] } } },
    { configuration: { ...base.configuration, schema: { type:'object', properties:{ remote: { $ref:'https://bad.invalid/schema' } } } } },
    { configuration: { ...base.configuration, defaults: { extra: true } } },
  ]) assert.throws(() => parseDescriptor(encode({ ...base, ...change }), { host }), undefined, JSON.stringify(change));
  assert.throws(() => parseDescriptor(new Uint8Array(maxDescriptorBytes + 1)), /32 KiB/);
  assert.throws(() => parseDescriptor(Uint8Array.of(0xff)), /valid UTF-8/);
  assert.throws(() => parseDescriptor(encode(base), { source: host + '/descriptor.json' }), /match the declared origin/);
  assert.throws(() => parseDescriptor(encode(base), { host: fixture('map').origin }), /exact host origin/);
  assert.throws(() => exactSource(base.origin + '/descriptor.json#widget'));
  assert.throws(() => exactSource(base.origin + '/descriptor.json?host=' + host));
  assert.equal(exactSource(base.origin + '/.well-known/descriptor.json').origin, base.origin);
});

test('versions, port profile matching and generic values remain compatible with saved dashboards', () => {
  for (const file of ['saved-review', 'saved-with-jupiter']) {
    const original = fixture(file);
    const loaded = parseDashboard(original);
    assert.deepEqual(portableDashboard(loaded), original);
    for (const view of loaded.views) for (const row of view.widgets) {
      const descriptor = parseDescriptor(read(row.definition));
      assert.deepEqual(row.inputs, descriptor.inputs);
      assert.deepEqual(row.outputs, descriptor.outputs);
      assert.deepEqual(row.configuration, { version: descriptor.configuration.version, value: descriptor.configuration.defaults });
    }
  }
  const fleet = parseDashboard(fixture('saved-with-jupiter')).views.find(row => row.id === 'canister-fleet');
  const live = createView(fleet, () => {});
  assert.equal(live.snapshot('tracker').values.canister.kind, 'waiting');
  fleet.widgets.find(row => row.id === 'tracker').inputs[0].profile.major++;
  assert.throws(() => createView(fleet, () => {}), /Invalid or duplicate binding/);
});

test('edited saved configuration cannot introduce sandbox grants or a mounting origin', () => {
  const raw = fixture('saved-with-jupiter');
  const tracker = raw.views.at(-1).widgets.at(-1);
  Object.assign(tracker, { downloads: true, externalLinks: true, origin: 'https://bad.invalid', path: '/read' });
  const restored = parseDashboard(raw).views.at(-1).widgets.at(-1);
  for (const key of ['downloads', 'externalLinks', 'origin', 'path']) assert.equal(key in restored, false);
  assert.throws(() => parseDashboard(reviewProposal(fixture('jupiter-memo-tracker'), '1'.repeat(64))), /Invalid dashboard/);
});
