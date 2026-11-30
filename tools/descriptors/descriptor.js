import { supportsThumbnails } from '../../web/presentation.js';
import { protocol, validateEmbed } from '../../web/bridge.js';

export const maxDescriptorBytes = 32768;
const id = /^[a-zA-Z0-9][\w.-]{0,63}$/;
const requestedCaps = new Set(['downloads', 'externalLinks']);
const own = (value, key) => Object.hasOwn(value, key);
const object = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}
function text(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value);
}
function keys(value, required, optional = []) {
  return object(value) && required.every(key => own(value, key))
    && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
}
export function identifier(value) {
  return typeof value === 'string' && id.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value);
}
export function certifiedLocation(origin, path) {
  requireThat(typeof origin === 'string' && typeof path === 'string' && path.length <= 240
    && /^\/(?:\.?[\w-]+[\w.-]*)(?:\/(?:\.?[\w-]+[\w.-]*))*$/.test(path), 'Invalid exact IC origin or path.');
  // Keep the host's canonical principal validation and its normalization rules.
  // A leading dot in a data path permits the standard .well-known directory.
  const originOnly = validateEmbed(origin, '/descriptor-origin');
  const location = new URL(path, originOnly);
  requireThat(location.origin === origin && location.pathname === path, 'Invalid exact IC origin or path.');
  return location;
}
export function qualifiedWidgetId(origin, widgetId) {
  requireThat(identifier(widgetId), 'Invalid widget identity.');
  const publisher = certifiedLocation(origin, '/descriptor-origin').hostname.slice(0, -'.icp.net'.length);
  return publisher + '/' + widgetId;
}
function ports(rows) {
  requireThat(Array.isArray(rows) && rows.length <= 24, 'Invalid or oversized port list.');
  const seen = new Set();
  for (const port of rows) {
    requireThat(keys(port, ['id', 'profile']) && identifier(port.id) && !seen.has(port.id)
      && keys(port.profile, ['id', 'major']) && typeof port.profile.id === 'string'
      && /^urn:[a-zA-Z0-9:.-]{1,150}$/.test(port.profile.id)
      && Number.isSafeInteger(port.profile.major) && port.profile.major > 0, 'Invalid or duplicate typed port.');
    seen.add(port.id);
  }
}
function configSchema(rule, depth) {
  requireThat(depth <= 3 && object(rule), 'Configuration schema is too deep or invalid.');
  switch (rule.type) {
    case 'object':
      requireThat(keys(rule, ['type', 'properties']) && object(rule.properties)
        && Object.keys(rule.properties).length <= 24 && Object.keys(rule.properties).every(identifier), 'Invalid configuration properties.');
      for (const value of Object.values(rule.properties)) configSchema(value, depth + 1);
      break;
    case 'array':
      requireThat(keys(rule, ['type', 'items']) && depth > 0, 'Invalid configuration array.');
      configSchema(rule.items, depth + 1);
      break;
    case 'string': case 'boolean': case 'integer':
      requireThat(keys(rule, ['type']), 'Unsupported configuration schema feature.');
      break;
    default: throw new Error('Unsupported configuration schema type.');
  }
}
function configValue(value, rule) {
  switch (rule.type) {
    case 'object': return object(value) && Object.keys(value).every(key => own(rule.properties, key) && configValue(value[key], rule.properties[key]));
    case 'array': return Array.isArray(value) && value.length <= 32 && value.every(item => configValue(item, rule.items));
    case 'string': return value === '' || text(value, 512);
    case 'boolean': return typeof value === 'boolean';
    case 'integer': return Number.isSafeInteger(value);
    default: return false;
  }
}

export function parseDescriptor(bytes, { source, host } = {}) {
  requireThat(bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= maxDescriptorBytes, 'Descriptor must be at most 32 KiB.');
  let value;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)); }
  catch { throw new Error('Descriptor must be valid UTF-8 JSON.'); }
  requireThat(keys(value, ['schemaVersion', 'widgetId', 'version', 'title', 'origin', 'entryPath', 'protocol', 'embeddingOrigins', 'inputs', 'outputs', 'configuration', 'requestedCapabilities'], ['status', 'compact', 'presentation'])
    && value.schemaVersion === 1 && identifier(value.widgetId) && value.protocol === protocol
    && text(value.title, 120) && text(value.version, 32) && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value.version)
    && (value.status === undefined || ['active', 'deprecated'].includes(value.status))
    && (value.compact === undefined || typeof value.compact === 'boolean'), 'Unsupported or invalid version 1 descriptor.');
  requireThat(value.presentation === undefined || (keys(value.presentation, ['version', 'modes'])
    && supportsThumbnails(value.presentation)), 'Invalid version 1 presentation capability.');
  const entry = validateEmbed(value.origin, value.entryPath);
  requireThat(entry.href === certifiedLocation(value.origin, value.entryPath).href, 'Invalid exact widget entry path.');
  requireThat(Array.isArray(value.embeddingOrigins) && value.embeddingOrigins.length > 0 && value.embeddingOrigins.length <= 8
    && new Set(value.embeddingOrigins).size === value.embeddingOrigins.length, 'Invalid or duplicate embedding origins.');
  for (const origin of value.embeddingOrigins) {
    certifiedLocation(origin, '/descriptor-origin');
    requireThat(origin !== value.origin, 'Widget and host must have separate origins.');
  }
  if (host !== undefined) {
    certifiedLocation(host, '/descriptor-origin');
    requireThat(value.embeddingOrigins.includes(host), 'Descriptor does not list this exact host origin.');
  }
  if (source !== undefined) {
    const location = new URL(source);
    requireThat(location.href === source && source === certifiedLocation(value.origin, location.pathname).href,
      'Descriptor source must match the declared origin and an exact path.');
  }
  for (const direction of ['inputs', 'outputs']) ports(value[direction]);
  requireThat(Array.isArray(value.requestedCapabilities) && value.requestedCapabilities.length <= requestedCaps.size
    && new Set(value.requestedCapabilities).size === value.requestedCapabilities.length
    && value.requestedCapabilities.every(cap => requestedCaps.has(cap)), 'Unsupported or duplicate requested capability.');
  const config = value.configuration;
  requireThat(keys(config, ['version', 'schema', 'defaults']) && Number.isSafeInteger(config.version)
    && config.version > 0 && config.schema?.type === 'object', 'Invalid configuration declaration.');
  configSchema(config.schema, 0);
  requireThat(configValue(config.defaults, config.schema)
    && new TextEncoder().encode(JSON.stringify(config.defaults)).length <= 16384, 'Configuration defaults do not match the bounded schema.');
  return value;
}

export function reviewProposal(descriptor, sha256, verification = { status: 'local-unverified' }) {
  requireThat(typeof sha256 === 'string' && /^[0-9a-f]{64}$/.test(sha256), 'Invalid descriptor digest.');
  const publisher = new URL(descriptor.origin).hostname.slice(0, -'.icp.net'.length);
  return {
    kind: 'network-nexus/catalogue-proposal', version: 1, requiresReview: true,
    descriptor: { publisher, widgetId: descriptor.widgetId, qualifiedId: qualifiedWidgetId(descriptor.origin, descriptor.widgetId), version: descriptor.version, sha256, verification },
    embeddingOrigins: [...descriptor.embeddingOrigins], status: descriptor.status || 'active',
    requestedCapabilities: [...descriptor.requestedCapabilities], approvedCapabilities: [],
    suggestedEntry: {
      definition: descriptor.widgetId, publisherWidgetId: qualifiedWidgetId(descriptor.origin, descriptor.widgetId), title: descriptor.title, origin: descriptor.origin, path: descriptor.entryPath,
      configuration: { version: descriptor.configuration.version, value: structuredClone(descriptor.configuration.defaults) },
      inputs: structuredClone(descriptor.inputs), outputs: structuredClone(descriptor.outputs),
      ...(descriptor.compact && { compact: true }),
      ...(descriptor.presentation && { presentation: structuredClone(descriptor.presentation) }),
    },
  };
}
