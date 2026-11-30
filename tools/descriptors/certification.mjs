import { createHash } from 'node:crypto';
import { request } from 'node:https';
import { certifiedLocation, maxDescriptorBytes, parseDescriptor, reviewProposal } from './descriptor.js';

const transport = new Set(['access-control-allow-origin', 'access-control-expose-headers', 'alt-svc', 'connection', 'date',
  'keep-alive', 'set-cookie', 'transfer-encoding', 'vary', 'x-cache-ttl', 'x-ic-canister-id', 'x-request-id']);
const freshnessNs = 300_000_000_000n;

export function exactSource(value) {
  const url = new URL(value);
  const exact = certifiedLocation(url.origin, url.pathname);
  if (url.href !== exact.href || value !== exact.href) throw new Error('Use an exact canonical HTTPS descriptor URL without query or fragment.');
  return exact;
}

export function readResponse(url) {
  return new Promise((resolve, reject) => {
    const call = request(url, { headers: { 'accept-encoding': 'identity' }, signal: AbortSignal.timeout(12000) }, response => {
      const headers = response.rawHeaders.filter((_, i) => i % 2 === 0).map((key, i) => [key.toLowerCase(), response.rawHeaders[i * 2 + 1]]);
      const encoding = response.headers['content-encoding'];
      if (response.statusCode !== 200 || (encoding && encoding !== 'identity')) {
        response.destroy();
        reject(new Error(`Expected an uncompressed HTTP 200 without redirects. HTTP ${response.statusCode}.`));
        return;
      }
      const chunks = [];
      let length = 0;
      response.on('data', chunk => {
        length += chunk.length;
        if (length > maxDescriptorBytes) {
          reject(new Error('Descriptor exceeds the 32 KiB response limit.'));
          response.destroy();
        } else chunks.push(chunk);
      });
      response.on('end', () => resolve({ status_code: response.statusCode, headers, body: Buffer.concat(chunks) }));
      response.on('error', reject);
    });
    call.on('error', reject);
    call.end();
  });
}

export function checkCertificate(url, response, { verify, decode, canister, rootKey, now = Date.now() }) {
  if (response.status_code !== 200 || response.body.length > maxDescriptorBytes) throw new Error('Invalid descriptor HTTP response.');
  const header = response.headers.find(([key]) => key === 'ic-certificate')?.[1];
  const pathExpression = header?.match(/(?:^|,\s*)expr_path=:([A-Za-z0-9+/=]+):/);
  if (!pathExpression || !/(?:^|,\s*)version=2(?:\s*,|$)/.test(header)) throw new Error('Expected a certificate v2 exact path.');
  const path = decode(Buffer.from(pathExpression[1], 'base64'));
  const expected = ['http_expr', ...url.pathname.slice(1).split('/'), '<$>'];
  if (!Array.isArray(path) || path.length !== expected.length || !path.every((part, i) => part === expected[i])) {
    throw new Error('The certificate must cover the exact descriptor path.');
  }
  const proof = verify({ method: 'GET', url: url.pathname, headers: [], body: [], certificate_version: [2] },
    { ...response, headers: response.headers.filter(([name]) => !transport.has(name)) },
    canister, BigInt(now) * 1_000_000n, freshnessNs, rootKey, 2);
  if (proof.verificationVersion !== 2 || proof.response?.statusCode !== 200
      || !Buffer.from(proof.response.body).equals(response.body)) throw new Error('Descriptor response body certificate verification failed.');
  const mime = proof.response.headers.find(([key]) => key.toLowerCase() === 'content-type')?.[1];
  if (!/^application\/json(?:\s*;|$)/i.test(mime ?? '')) throw new Error('Descriptor must have a certified application/json content type.');
}

export async function readCertifiedJson(source) {
  const url = exactSource(source);
  const [{ verifyRequestResponsePair }, { Cbor, HttpAgent }, { Principal }] = await Promise.all([
    import('@dfinity/response-verification'), import('@icp-sdk/core/agent'), import('@icp-sdk/core/principal'),
  ]);
  const rootKey = (await HttpAgent.create({ host: 'https://icp-api.io', shouldFetchRootKey: false })).rootKey;
  const canister = Principal.fromText(url.hostname.slice(0, -'.icp.net'.length)).toUint8Array();
  const response = await readResponse(url);
  const now = Date.now();
  checkCertificate(url, response, { verify: verifyRequestResponsePair, decode: Cbor.decode, rootKey, canister, now });
  return { body: response.body, verifiedAt: new Date(now).toISOString() };
}

export async function certifiedProposal(source, host, expectedSha256) {
  const url = exactSource(source);
  certifiedLocation(host, '/descriptor-origin');
  const { body, verifiedAt } = await readCertifiedJson(source);
  const sha256 = createHash('sha256').update(body).digest('hex');
  if (expectedSha256 !== undefined && expectedSha256 !== sha256) throw new Error('Certified descriptor digest differs from the expected digest.');
  const descriptor = parseDescriptor(body, { source, host });
  return reviewProposal(descriptor, sha256, { status: 'certified', source, verifiedAt });
}
