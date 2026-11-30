import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { indexPath, parsePublisherIndex, preparePublisherFiles, qualifiedWidgetId } from '../tools/descriptors/publisher.js';

const fixture = name => readFileSync(new URL('../tools/descriptors/fixtures/' + name + '.json', import.meta.url));
const tracker = fixture('jupiter-memo-tracker');
const origin = JSON.parse(tracker).origin;
const other = JSON.parse(fixture('activity')).origin;
const encode = value => new TextEncoder().encode(JSON.stringify(value));

test('publisher preparation preserves exact descriptor bytes and binds path, digest and qualified identity', () => {
  const files = preparePublisherFiles(origin, [tracker]);
  const [entry] = parsePublisherIndex(files.get(indexPath), origin);
  assert.deepEqual(files.get(entry.path), tracker);
  assert.equal(entry.qualifiedId, qualifiedWidgetId(origin, 'jupiter-memo-tracker'));
  assert.notEqual(entry.qualifiedId, qualifiedWidgetId(other, 'jupiter-memo-tracker'));
  assert.equal(entry.sha256, createHash('sha256').update(tracker).digest('hex'));
});

test('publisher preparation rejects mixed publishers and duplicate identities', () => {
  assert.throws(() => preparePublisherFiles(origin, [tracker, tracker]), /Duplicate/);
  assert.throws(() => preparePublisherFiles(origin, [tracker, fixture('activity')]), /different publisher/);
  assert.throws(() => preparePublisherFiles(origin, Array(17).fill(tracker)), /16/);
});

test('publisher index rejects cross-origin paths, changed paths, duplicate IDs and permission fields', () => {
  const bytes = (preparePublisherFiles(origin, [tracker])).get(indexPath);
  const base = JSON.parse(new TextDecoder().decode(bytes));
  const entry = base.widgets[0];
  for (const widgets of [[entry, entry], [{ ...entry, downloads: true }],
    [{ ...entry, path: 'https://example.invalid/stolen.json' }], [{ ...entry, path: '/other.json' }],
    [{ ...entry, sha256: 'bad' }]]) {
    assert.throws(() => parsePublisherIndex(encode({ ...base, widgets }), origin), /Invalid or duplicate/);
  }
  assert.throws(() => parsePublisherIndex(bytes, other), /Invalid publisher index/);
});
