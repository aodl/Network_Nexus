import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { verifyRequestResponsePair } from '@dfinity/response-verification';
import { Cbor, HttpAgent } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';
import { checkCertificate, exactSource } from './certification.mjs';
import { parseDescriptor, reviewProposal } from './descriptor.js';
import { inspectPublisher, approveCatalogueEntry } from './catalogue-approval.mjs';

const read = name => JSON.parse(readFileSync(new URL('./fixtures/' + name + '.json', import.meta.url)));
function fixture(record, rootKey) {
  const source = exactSource(record.source);
  const canister = Principal.fromText(source.hostname.slice(0, -'.icp.net'.length)).toUint8Array();
  return {
    source, response: { status_code: record.status_code, body: Buffer.from(record.body, 'base64'), headers: record.headers },
    trust: { verify: verifyRequestResponsePair, decode: Cbor.decode, canister, rootKey, now: record.capturedAtMs },
  };
}
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';

test('disposable certificate verifies the exact descriptor and exports an inert proposal', () => {
  const record = read('certified-local-descriptor-response');
  const { source, response, trust } = fixture(record, Buffer.from(record.rootKey, 'base64'));
  checkCertificate(source, response, trust);
  const descriptor = parseDescriptor(response.body, { source: source.href, host });
  const digest = createHash('sha256').update(response.body).digest('hex');
  const proposal = reviewProposal(descriptor, digest, { status: 'certified', source: source.href });
  assert.equal(proposal.descriptor.sha256, digest);
  assert.equal(proposal.descriptor.publisher, Principal.fromUint8Array(trust.canister).toText());
  assert.deepEqual(proposal.requestedCapabilities, ['externalLinks']);
  assert.deepEqual(proposal.approvedCapabilities, []);
  assert.throws(() => checkCertificate(source, { ...response, body: Buffer.from('{}') }, trust));
  assert.throws(() => checkCertificate(source, response, { ...trust, now: trust.now + 600_000 }));
  assert.throws(() => checkCertificate(new URL('/other.json', source), response, trust), /exact descriptor path/);
});

test('known IC root verifies a recorded response and detects certificate corruption', async () => {
  const record = read('certified-catalogue-response');
  const rootKey = (await HttpAgent.create({ host: 'https://icp-api.io', shouldFetchRootKey: false })).rootKey;
  const { source, response, trust } = fixture(record, rootKey);
  checkCertificate(source, response, trust);
  assert.throws(() => parseDescriptor(response.body, { source: source.href }), /invalid version 1 descriptor/);
  const headers = response.headers.map(([key, value]) => [key, key === 'ic-certificate'
    ? value.replace(/certificate=:([^:]+):/, (_, base64) => {
      const bytes = Buffer.from(base64, 'base64');
      bytes[Math.floor(bytes.length / 2)] ^= 64;
      return `certificate=:${bytes.toString('base64')}:`;
    }) : value]);
  assert.throws(() => checkCertificate(source, { ...response, headers }, trust));
});

test('disposable IC Widgets index and descriptor certify an explicit alias-preserving approval', async () => {
  const evidence = JSON.parse(readFileSync(new URL('./evidence/disposable-publisher.json', import.meta.url)));
  const rootKey = Buffer.from(evidence.localRootKey, 'base64');
  const entry = evidence.index[0];
  const origin = new URL(evidence.proposal.descriptor.verification.source).origin;
  const read = async source => {
    const record = evidence.proof[new URL(source).pathname];
    assert.equal(record.source, source);
    const exact = fixture(record, rootKey);
    checkCertificate(exact.source, exact.response, exact.trust);
    return { body: exact.response.body, verifiedAt: new Date(record.capturedAtMs).toISOString() };
  };
  const proposal = await inspectPublisher(origin, entry.widgetId, host, read);
  assert.equal(proposal.descriptor.qualifiedId, entry.qualifiedId);
  const { publisherWidgetId, ...legacy } = proposal.suggestedEntry;
  const approved = approveCatalogueEntry({ widgets: [{ ...legacy, definition: 'activity' }] },
    proposal, 'activity', entry.sha256, []);
  assert.equal(approved.catalogueEntry.publisherWidgetId, publisherWidgetId);
  assert.equal(approved.catalogueEntry.definition, 'activity');
  assert.deepEqual(approved.approvedCapabilities, []);
});
