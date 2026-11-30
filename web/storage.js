import { jsonWithin, validateView } from './composition.js';
const key = 'network-nexus.dashboard.v1.';
const validId = id => typeof id === 'string' && /^[\w.-]{1,80}$/.test(id);

export function parseDashboard(value) {
  if (!value || !jsonWithin(value, 512 * 1024) || value.version !== 1 || !validId(value.id)
      || typeof value.title !== 'string' || value.title.length > 120 || !Number.isSafeInteger(value.revision)
      || value.revision < 0 || !Array.isArray(value.views) || !value.views.length || value.views.length > 16
      || new Set(value.views.map(view => view.id)).size !== value.views.length) throw new Error('Invalid dashboard.');
  const views = value.views.map(stored => {
    const view = stored.layout === 'stack' && ['sidebar', 'gallery'].includes(stored.layoutPreference)
      ? { ...stored, layout: stored.layoutPreference } : stored;
    validateView(view);
    const { id, title, layout, columns, inputs, widgets, bindings } = view;
    const port = ({ id, profile }) => ({ id, profile: { id: profile.id, major: profile.major } });
    return { id, title, layout, ...(columns === 3 && { columns }), inputs: inputs.map(input => ({
      ...port(input), ...(Object.hasOwn(input, 'value') ? { value: input.value } : {}),
    })), widgets: widgets.map(widget => ({
      id: widget.id, title: widget.title, definition: widget.definition,
      configuration: { version: widget.configuration.version, value: widget.configuration.value },
      inputs: widget.inputs.map(port), outputs: widget.outputs.map(port),
    })), bindings: bindings.map(({ from, to }) => ({
      from: from.input === undefined ? { widget: from.widget, port: from.port } : { input: from.input },
      to: { widget: to.widget, port: to.port },
    })) };
  });
  return structuredClone({ version: value.version, id: value.id, title: value.title, revision: value.revision, views });
}

// Older hosts can still load every dashboard and display these views as a stack.
export function portableDashboard(value) {
  const document = parseDashboard(value);
  for (const view of document.views) {
    if (['sidebar', 'gallery'].includes(view.layout)) {
      view.layoutPreference = view.layout;
      view.layout = 'stack';
    }
  }
  return document;
}

export function dashboards(storage, locks) {
  function load(id) {
    if (!validId(id)) throw new Error('Invalid dashboard ID.');
    const bytes = storage.getItem(key + id);
    return bytes === null ? undefined : parseDashboard(JSON.parse(bytes));
  }

  async function save(value) {
    const document = parseDashboard(value);
    if (!locks) throw new Error('Browser locking unavailable. Export the dashboard to preserve your changes.');
    return locks.request(key + document.id, () => {
      const before = load(document.id);
      if ((before?.revision ?? 0) !== document.revision) {
        throw new Error('A newer dashboard is saved. Export this copy before reloading.');
      }
      document.revision++;
      storage.setItem(key + document.id, JSON.stringify(portableDashboard(document)));
      return document;
    });
  }

  function list() {
    return Array.from({ length: storage.length }, (_, i) => storage.key(i))
      .filter(name => name?.startsWith(key)).map(name => load(name.slice(key.length)));
  }

  return { list, load, save };
}
