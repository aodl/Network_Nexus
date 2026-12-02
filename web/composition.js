const identifier = value => typeof value === 'string' && /^[\w.-]{1,80}$/.test(value);
const profile = value => typeof value?.id === 'string' && /^urn:[a-zA-Z0-9:.-]{1,150}$/.test(value.id)
  && Number.isSafeInteger(value.major) && value.major > 0;
const compatible = (a, b) => a?.id === b?.id && a?.major === b?.major;
const text = value => typeof value === 'string' && value.length <= 240;
const copy = value => structuredClone(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function jsonWithin(value, limit = 131072) {
  const seen = new Set();
  let remaining = limit;
  function valid(item, depth) {
    if (depth > 32 || --remaining < 0) return false;
    if (typeof item === 'string') return (remaining -= item.length) >= 0;
    if (item === null || typeof item === 'boolean') return true;
    if (typeof item === 'number') return Number.isFinite(item);
    if (typeof item !== 'object' || seen.has(item)) return false;
    if (!Array.isArray(item) && ![Object.prototype, null].includes(Object.getPrototypeOf(item))) return false;
    seen.add(item);
    const ok = Object.entries(item).every(([key, value]) => (remaining -= key.length) >= 0 && valid(value, depth + 1));
    seen.delete(item);
    return ok;
  }
  return valid(value, 0) && new TextEncoder().encode(JSON.stringify(value)).length <= limit;
}

function ports(rows) {
  if (!Array.isArray(rows) || rows.length > 24) throw new Error('Invalid port list.');
  const entries = new Map();
  for (const row of rows) {
    if (!identifier(row.id) || !profile(row.profile) || entries.has(row.id)) throw new Error('Invalid port declaration.');
    entries.set(row.id, row.profile);
  }
  return entries;
}

export function widgetContractSignature(widget) {
  const version = widget.configuration?.version;
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('Invalid widget configuration version.');
  const signature = rows => [...ports(rows)].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([id, profile]) => [id, profile.id, profile.major]);
  return JSON.stringify([version, signature(widget.inputs), signature(widget.outputs)]);
}

function widgetSpec(row) {
  if (!text(row.title) || !identifier(row.id) || !identifier(row.definition)
      || !Number.isSafeInteger(row.configuration?.version) || row.configuration.version < 1
      || !jsonWithin(row.configuration.value, 16384)) throw new Error('Invalid widget configuration.');
  return { inputs: ports(row.inputs), outputs: ports(row.outputs) };
}

export function validateView(view) {
  if (!jsonWithin(view) || !identifier(view.id) || !text(view.title) || !['stack', 'two-column', 'sidebar', 'gallery'].includes(view.layout)
      || (view.columns !== undefined && view.columns !== 3)
      || !Array.isArray(view.widgets) || view.widgets.length > 16 || !Array.isArray(view.bindings) || view.bindings.length > 96) {
    throw new Error('Invalid view document.');
  }
  const inputs = ports(view.inputs);
  const widgets = new Map();
  for (const row of view.widgets) {
    if (widgets.has(row.id)) throw new Error('Duplicate widget instance.');
    widgets.set(row.id, widgetSpec(row));
  }
  for (const input of view.inputs) {
    if (Object.hasOwn(input, 'value') && !jsonWithin(input.value, 16384)) throw new Error('Invalid view input value.');
  }
  const bindings = new Map();
  const graph = new Map(view.widgets.map(widget => [widget.id, new Set()]));
  for (const { from, to } of view.bindings) {
    const target = widgets.get(to?.widget)?.inputs.get(to.port);
    const source = from?.input === undefined ? widgets.get(from?.widget)?.outputs.get(from?.port) : inputs.get(from.input);
    const key = to?.widget + '/' + to?.port;
    if (!target || !source || !compatible(target, source) || bindings.has(key)) throw new Error('Invalid or duplicate binding.');
    bindings.set(key, from);
    if (from.input === undefined) graph.get(to.widget).add(from.widget);
  }
  const order = [];
  const visiting = new Set();
  function visit(id) {
    if (visiting.has(id)) throw new Error('Bindings must be acyclic.');
    if (order.includes(id)) return;
    visiting.add(id);
    for (const upstream of graph.get(id)) visit(upstream);
    visiting.delete(id);
    order.push(id);
  }
  for (const id of graph.keys()) visit(id);
  return { widgets, bindings, order };
}

const waiting = Object.freeze({ kind: 'waiting' });

function validValue(value, expected) {
  switch (value?.kind) {
    case 'ready':
      return compatible(expected, value.profile) && text(value.revision) && Object.hasOwn(value, 'value');
    case 'loading':
    case 'waiting':
      return value.message === undefined || text(value.message);
    case 'unavailable':
      return text(value.reason) && typeof value.retryable === 'boolean';
    default:
      return false;
  }
}

/**
 * A live instance of one view. The persisted definition contains only deliberate
 * input values and widget configuration. Accepted outputs live in this instance.
 */
export function createView(document, deliver) {
  let definition, widgets, bindings, order, inputs;
  const running = new Map();
  let generation = 0;

  function reconcile(document) {
    const next = copy(document);
    ({ widgets, bindings, order } = validateView(next));
    definition = next;
    const previousInputs = inputs;
    inputs = new Map(next.inputs.map(row => {
      const previous = previousInputs?.get(row.id);
      // Dashboard storage strips runtime revisions. Retain them if the
      // declared input still carries the same value after an edit.
      if (previous && compatible(previous.profile, row.profile) && same(previous.value, row.value)) {
        row.revision = previous.revision ?? 0;
      }
      return [row.id, row];
    }));
    for (const id of running.keys()) if (!widgets.has(id)) running.delete(id);
    for (const id of order) if (!running.has(id)) running.set(id, { outputs: {}, sequence: 0 });
    refresh();
  }

  function refresh() {
    for (const id of order) {
      const instance = running.get(id);
      const values = Object.fromEntries([...widgets.get(id).inputs].map(([name]) => {
        const binding = bindings.get(id + '/' + name);
        if (!binding) return [name, { kind: 'unbound' }];
        if (binding.input === undefined) {
          const values = running.get(binding.widget).outputs;
          return [name, Object.hasOwn(values, binding.port) ? values[binding.port] : waiting];
        }
        const input = inputs.get(binding.input);
        return [name, Object.hasOwn(input, 'value')
          ? { kind: 'ready', profile: input.profile, value: input.value, revision: String(input.revision ?? 0) } : waiting];
      }));
      const row = definition.widgets.find(row => row.id === id);
      const semantics = [row.definition, row.inputs, row.outputs, row.configuration,
        [...widgets.get(id).inputs.keys()].map(name => bindings.get(id + '/' + name))];
      if (same(instance.values, values) && same(instance.semantics, semantics)) continue;
      instance.semantics = semantics;
      instance.values = values;
      instance.outputs = {};
      instance.sequence = 0;
      instance.generation = ++generation;
      deliver(id, snapshot(id));
    }
  }

  function snapshot(id) {
    const instance = running.get(id);
    const configuration = definition.widgets.find(row => row.id === id)?.configuration;
    return copy({ generation: instance.generation, values: instance.values, configuration });
  }

  function setInput(id, value) {
    const input = inputs.get(id);
    if (!input || (value !== undefined && !jsonWithin(value, 16384))) throw new Error('Invalid view input.');
    if (same(input.value, value)) return;
    if (value === undefined) delete input.value;
    else input.value = copy(value);
    input.revision = (input.revision ?? 0) + 1;
    refresh();
  }

  function reconnect(id) {
    const instance = running.get(id);
    instance.generation = ++generation;
    instance.sequence = 0;
    instance.outputs = {};
    refresh();
    return snapshot(id);
  }

  function publish(id, message) {
    const instance = running.get(id);
    if (!instance || !jsonWithin(message) || message.generation !== instance.generation
        || !Number.isSafeInteger(message.sequence) || message.sequence <= instance.sequence
        || !message.values || Array.isArray(message.values) || typeof message.values !== 'object') return false;
    const allowed = widgets.get(id).outputs;
    for (const [port, value] of Object.entries(message.values)) {
      if (!allowed.has(port) || !validValue(value, allowed.get(port))) return false;
    }
    instance.outputs = copy(message.values);
    instance.sequence = message.sequence;
    refresh();
    return true;
  }

  reconcile(document);
  return { snapshot, setInput, reconnect, publish, reconcile, document: () => copy(definition) };
}
