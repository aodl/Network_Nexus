import { createHash } from 'node:crypto';
import { certifiedLocation, identifier, parseDescriptor, qualifiedWidgetId, reviewProposal } from './descriptor.js';
import { readCertifiedJson } from './certification.mjs';
import { indexPath, parsePublisherIndex } from './publisher.js';

export async function inspectPublisher(origin, widgetId, host, read = readCertifiedJson) {
  certifiedLocation(host, '/descriptor-origin');
  const index = await read(certifiedLocation(origin, indexPath).href);
  const identity = qualifiedWidgetId(origin, widgetId);
  const selected = parsePublisherIndex(index.body, origin).find(row => row.qualifiedId === identity);
  if (!selected) throw new Error('Widget identity is absent from the certified publisher index.');
  const source = certifiedLocation(origin, selected.path).href;
  const { body, verifiedAt } = await read(source);
  const sha256 = createHash('sha256').update(body).digest('hex');
  if (sha256 !== selected.sha256) throw new Error('Descriptor bytes do not match the certified index digest.');
  const descriptor = parseDescriptor(body, { source, host });
  if (descriptor.widgetId !== widgetId) throw new Error('Descriptor does not match the selected publisher identity.');
  return reviewProposal(descriptor, sha256, { status: 'certified', source, verifiedAt });
}

export function compareCatalogue(catalogue, proposal, alias) {
  if (!identifier(alias) || !Array.isArray(catalogue.widgets)) throw new Error('Expected a valid catalogue and definition alias.');
  const candidate = proposal.suggestedEntry;
  const matches = catalogue.widgets.filter(row => row.definition === alias || row.publisherWidgetId === candidate.publisherWidgetId);
  if (matches.length > 1 || matches.some(row => row.definition !== alias
      || (row.publisherWidgetId ? row.publisherWidgetId !== candidate.publisherWidgetId
        : row.origin !== candidate.origin || row.path !== candidate.path))) {
    throw new Error('The definition alias or publisher identity is already bound elsewhere.');
  }
  const previous = matches[0];
  const ports = entry => ['inputs', 'outputs'].map(direction =>
    entry[direction].map(({id, profile}) => [id, profile.id, profile.major]).sort());
  const compatible = !previous || JSON.stringify(ports(previous)) === JSON.stringify(ports(candidate))
    && previous.configuration.version === candidate.configuration.version;
  const keys = ['publisherWidgetId', 'title', 'origin', 'path', 'inputs', 'outputs', 'configuration', 'presentation', 'compact'];
  return {
    alias, compatible, previous: previous ?? null,
    changes: keys.filter(key => JSON.stringify(previous?.[key]) !== JSON.stringify(candidate[key])),
    previousPermissions: ['downloads', 'externalLinks'].filter(key => previous?.[key] === true),
    requestedPermissions: proposal.requestedCapabilities,
  };
}

export function approveCatalogueEntry(catalogue, proposal, alias, expectedDigest, capabilities) {
  if (proposal.descriptor.verification.status !== 'certified' || proposal.descriptor.sha256 !== expectedDigest
      || !/^[a-f0-9]{64}$/.test(expectedDigest)) throw new Error('Explicit approval requires the exact certified descriptor digest.');
  if (proposal.status !== 'active') throw new Error('Only active descriptors can be approved.');
  const comparison = compareCatalogue(catalogue, proposal, alias);
  if (!comparison.compatible) throw new Error('Existing dashboard bindings or configuration require a separate migration.');
  if (new Set(capabilities).size !== capabilities.length || !capabilities.every(cap => ['downloads', 'externalLinks'].includes(cap) && proposal.requestedCapabilities.includes(cap))) {
    throw new Error('Approval can only grant explicitly requested permissions.');
  }
  const entry = { ...proposal.suggestedEntry, definition: alias };
  for (const cap of capabilities) entry[cap] = true;
  return { kind: 'network-nexus/catalogue-approval', version: 1, descriptor: proposal.descriptor,
    comparison, approvedCapabilities: [...capabilities], catalogueEntry: entry };
}
