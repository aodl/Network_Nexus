import { createHash } from 'node:crypto';
import { certifiedLocation, identifier, maxDescriptorBytes, parseDescriptor } from './descriptor.js';

export const indexPath = '/.well-known/network-nexus-widgets.json';
const descriptorPath = id => '/.well-known/network-nexus-widgets/' + id + '.json';
const maxEntries = 16;

function publisherPrincipal(origin) {
  return certifiedLocation(origin, indexPath).hostname.slice(0, -'.icp.net'.length);
}

export function qualifiedWidgetId(origin, widgetId) {
  if (!identifier(widgetId)) throw new Error('Invalid widget identity.');
  return publisherPrincipal(origin) + '/' + widgetId;
}

export function parsePublisherIndex(bytes, origin) {
  if (!(bytes instanceof Uint8Array) || bytes.length > maxDescriptorBytes) throw new Error('Publisher index exceeds the 32 KiB limit.');
  const index = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const publisher = publisherPrincipal(origin);
  if (!index || Object.keys(index).length !== 3 || index.schemaVersion !== 1 || index.publisher !== publisher
      || !Array.isArray(index.widgets) || !index.widgets.length || index.widgets.length > maxEntries) {
    throw new Error('Invalid publisher index.');
  }
  const seen = new Set();
  return index.widgets.map(entry => {
    const id = entry?.widgetId;
    if (!entry || Object.keys(entry).length !== 3 || !identifier(id)
        || seen.has(id) || entry.path !== descriptorPath(id)
        || typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error('Invalid or duplicate publisher index entry.');
    }
    seen.add(id);
    return { ...entry, qualifiedId: qualifiedWidgetId(origin, id) };
  });
}

export function preparePublisherFiles(origin, descriptors) {
  const publisher = publisherPrincipal(origin);
  if (!descriptors.length || descriptors.length > maxEntries) throw new Error('Supply one to 16 publisher descriptors.');
  const files = new Map();
  const widgets = descriptors.map(bytes => {
    const { widgetId, origin: declared } = parseDescriptor(bytes);
    if (declared !== origin) throw new Error('Descriptor belongs to a different publisher.');
    const path = descriptorPath(widgetId);
    if (files.has(path)) throw new Error('Duplicate widget identity.');
    files.set(path, bytes);
    return { widgetId, path, sha256: createHash('sha256').update(bytes).digest('hex') };
  }).sort((a, b) => a.widgetId < b.widgetId ? -1 : Number(a.widgetId > b.widgetId));
  const index = new TextEncoder().encode(JSON.stringify({ schemaVersion: 1, publisher, widgets }, null, 2) + '\n');
  parsePublisherIndex(index, origin);
  files.set(indexPath, index);
  return files;
}
