import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { approveCatalogueEntry, compareCatalogue, inspectPublisher } from '../tools/descriptors/catalogue-approval.mjs';
import { widgetContractSignature } from '../web/composition.js';
import { preparePublisherFiles } from '../tools/descriptors/publisher.js';

const bytes = readFileSync(new URL('../tools/descriptors/fixtures/jupiter-memo-tracker.json', import.meta.url));
const { origin, widgetId, embeddingOrigins: [host] } = JSON.parse(bytes);
const files = preparePublisherFiles(origin, [bytes]);
const read = async url => ({ body: files.get(new URL(url).pathname), verifiedAt: 'test' });

test('approval pins the certified digest, preserves existing alias, and grants explicit permissions only', async () => {
  const proposal = await inspectPublisher(origin, widgetId, host, read);
  const alias = 'existing-tracker';
  const { publisherWidgetId, ...legacy } = structuredClone(proposal.suggestedEntry);
  const catalogue = { widgets: [{ ...legacy, definition: alias }] };
  assert.equal(publisherWidgetId, proposal.descriptor.qualifiedId);
  assert.deepEqual(compareCatalogue(catalogue, proposal, alias).changes, ['publisherWidgetId']);
  const digest = proposal.descriptor.sha256;
  const result = approveCatalogueEntry(catalogue, proposal, alias, digest, []);
  assert.equal(result.catalogueEntry.definition, alias);
  assert.equal(result.catalogueEntry.publisherWidgetId, publisherWidgetId);
  assert.equal('externalLinks' in result.catalogueEntry, false);
  assert.equal(approveCatalogueEntry(catalogue, proposal, alias, digest, ['externalLinks']).catalogueEntry.externalLinks, true);
  assert.throws(() => approveCatalogueEntry(catalogue, proposal, alias, digest, ['downloads']), /explicitly requested/);
  assert.throws(() => approveCatalogueEntry(catalogue, proposal, alias, '1'.repeat(64), []), /exact certified/);
  assert.throws(() => approveCatalogueEntry(catalogue, {
    ...proposal, descriptor: { ...proposal.descriptor, verification: { status: 'local-unverified' } },
  }, alias, digest, []), /exact certified/);
  assert.throws(() => compareCatalogue({ widgets: [result.catalogueEntry] }, proposal, 'collision'), /bound elsewhere/);
  legacy.inputs[0].profile = { ...legacy.inputs[0].profile, major: 99 };
  assert.throws(() => approveCatalogueEntry(catalogue, proposal, alias, digest, []), /separate migration/);
});

test('inspection rejects index digest drift, missing identity, and unsupported embedding host', async () => {
  await assert.rejects(inspectPublisher(origin, widgetId, host, async url => {
    const response = await read(url);
    if (new URL(url).pathname.endsWith('/' + widgetId + '.json')) return { ...response, body: Buffer.concat([response.body, Buffer.from(' ')]) };
    return response;
  }), /index digest/);
  await assert.rejects(inspectPublisher(origin, 'unknown', host, read), /absent/);
  await assert.rejects(inspectPublisher(origin, widgetId, 'https://s34gv-3qaaa-aaaar-qcifa-cai.icp.net', read), /exact host/);
});

test('approval and runtime recognise the same reordered contract and reject real changes', async () => {
  const original = await inspectPublisher(origin, widgetId, host, read);
  const alias = 'existing-tracker';
  const port = id => ({ id, profile: { id: 'urn:example:typed-value', major: 1 } });
  const stored = { ...original.suggestedEntry, definition: alias,
    inputs: [port('a'), port('b')], outputs: [port('c'), port('d')] };
  const candidate = { ...stored, inputs: [...stored.inputs].reverse(), outputs: [...stored.outputs].reverse(),
    configuration: { ...stored.configuration, value: { otherDefault: true } } };
  const catalogue = { widgets: [stored] };
  const compare = suggestedEntry => compareCatalogue(catalogue, { ...original, suggestedEntry }, alias).compatible;
  assert.equal(compare(candidate), true);
  assert.equal(widgetContractSignature(candidate), widgetContractSignature(stored));
  const changed = [
    { ...candidate, inputs: candidate.outputs, outputs: candidate.inputs },
    { ...candidate, inputs: [port('another-id'), port('a')] },
    { ...candidate, outputs: [{ id: 'd', profile: { id: 'urn:example:different', major: 1 } }, port('c')] },
    { ...candidate, outputs: [{ id: 'd', profile: { id: 'urn:example:typed-value', major: 2 } }, port('c')] },
    { ...candidate, configuration: { ...candidate.configuration, version: 2 } },
  ];
  for (const mismatch of changed) {
    assert.equal(compare(mismatch), false);
    assert.notEqual(widgetContractSignature(mismatch), widgetContractSignature(stored));
  }
  assert.throws(() => widgetContractSignature({ ...stored, inputs: [port('a'), port('a')] }), /Invalid port declaration/);
});
