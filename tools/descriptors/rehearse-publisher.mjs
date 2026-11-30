import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { HttpAgent, Cbor } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';
import { verifyRequestResponsePair } from '@dfinity/response-verification';
import { checkCertificate } from './certification.mjs';
import { approveCatalogueEntry, inspectPublisher, compareCatalogue } from './catalogue-approval.mjs';
import { indexPath, parsePublisherIndex } from './publisher.js';

const [id,port,dir] = process.argv.slice(2);
const origin = 'https://' + Principal.fromText(id).toText() + '.icp.net';
const gateway = 'http://' + id + '.localhost:' + port;
const agent = await HttpAgent.create({host:'http://127.0.0.1:' + port, shouldFetchRootKey:true});
const trust = { verify: verifyRequestResponsePair, decode: Cbor.decode, rootKey: agent.rootKey, canister: Principal.fromText(id).toUint8Array() };
const proof = {};
const read = async source => {
  const url = new URL(source);
  assert.equal(url.origin,origin);
  const actual = await fetch(gateway + url.pathname,{headers:{'accept-encoding':'identity'},redirect:'error',signal:AbortSignal.timeout(12000)});
  const response = {status_code:actual.status,body:Buffer.from(await actual.arrayBuffer()),headers:[...actual.headers]};
  const now = Date.now();
  checkCertificate(url,response,{...trust,now});
  assert.throws(() => checkCertificate(url,{...response,body:Buffer.from('{}')},{...trust,now}));
  proof[url.pathname] = {source: url.href, capturedAtMs: now, status_code:response.status_code,
    headers:response.headers,body:response.body.toString('base64')};
  return {body:response.body,verifiedAt:new Date(now).toISOString()};
};
const index = parsePublisherIndex((await read(origin+indexPath)).body,origin);
assert.equal(index.length,1);
const proposal = await inspectPublisher(origin,index[0].widgetId,'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net',read);
const { publisherWidgetId, ...legacy } = proposal.suggestedEntry;
const catalogue = {widgets:[{...legacy,definition:'activity'}]};
const comparison = compareCatalogue(catalogue,proposal,'activity');
const approval = approveCatalogueEntry(catalogue,proposal,'activity',index[0].sha256,[]);
assert.deepEqual(comparison.changes,['publisherWidgetId']);
assert.equal(approval.catalogueEntry.definition,'activity');
assert.equal(approval.catalogueEntry.publisherWidgetId,proposal.descriptor.qualifiedId);
assert.deepEqual(approval.approvedCapabilities,[]);
await writeFile(join(dir,'disposable-publisher.json'),JSON.stringify({
  localRootKey:Buffer.from(trust.rootKey).toString('base64'),index,proposal,comparison,approval,proof,
},null,2)+'\n');
console.log('Verified exact certified publisher index and descriptor, rejected tampering, compared the existing alias and exported an explicit approval.');
