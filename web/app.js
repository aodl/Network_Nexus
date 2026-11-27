import { mountFrame, validateEmbed } from './bridge.js';
import { createView } from './composition.js';
import { dashboards, parseDashboard } from './storage.js';

const $ = id => document.getElementById(id);
const element = (tag, ...children) => {
  const node = document.createElement(tag);
  node.append(...children);
  return node;
};
function button(label, handler) {
  const node = element('button', label);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}
function select(label, options, value, handler) {
  const input = element('select', ...options.map(([key, label]) => Object.assign(element('option', label), { value: key })));
  input.value = value;
  input.addEventListener('change', () => handler(input.value));
  return element('label', label, input);
}
const local = location.hostname === '127.0.0.1' || location.hostname.endsWith('.localhost');
const store = dashboards(localStorage, navigator.locks);
const configuration = await fetch('./catalogue.json', { credentials: 'omit', redirect: 'error' }).then(res => res.json());
const catalogue = new Map(configuration.widgets.map(widget => [widget.definition, widget]));
const mainId = configuration.dashboard.id;
const recentKey = 'network-nexus.last-dashboard';
const initial = () => parseDashboard(configuration.dashboard);
let dashboard;
try { dashboard = store.load(localStorage.getItem(recentKey) ?? mainId); } catch (error) { $('status').textContent = error.message; }
dashboard ??= initial();
let selected = dashboard.views[0].id;
let current;
const frames = new Map();

function view() { return dashboard.views.find(row => row.id === selected); }
function sync() {
  if (current) dashboard.views[dashboard.views.findIndex(row => row.id === selected)] = current.document();
}
function mutate(edit) {
  sync();
  const before = structuredClone(dashboard);
  try {
    edit(view());
    dashboard = parseDashboard(dashboard);
    draw();
  } catch (error) {
    dashboard = before;
    $('status').textContent = error.message;
  }
}
function widgetOptions(row, input) {
  const choices = [
    ...view().inputs.filter(candidate => matches(input, candidate)).map(candidate => [candidate.id, { input: candidate.id }]),
    ...view().widgets.filter(candidate => candidate.id !== row.id).flatMap(candidate => candidate.outputs
      .filter(output => matches(input, output)).map(output => [candidate.title + ' · ' + output.id, { widget: candidate.id, port: output.id }])),
  ];
  return choices;
}
const matches = (a, b) => a.profile.id === b.profile.id && a.profile.major === b.profile.major;

function card(row) {
  const heading = element('h3', row.title);
  const status = element('p', 'Waiting for widget');
  status.setAttribute('role', 'status');
  const widget = element('article', heading, status);
  const details = element('details', element('summary', 'Widget settings'));
  widget.append(details);
  const settings = Object.assign(element('input'), { value: JSON.stringify(row.configuration.value) });
  details.append(element('label', 'Configuration (JSON)', settings), button('Apply configuration', () => mutate(view => {
    view.widgets.find(widget => widget.id === row.id).configuration.value = JSON.parse(settings.value);
  })));
  for (const input of row.inputs) {
    const choices = widgetOptions(row, input);
    const chosen = view().bindings.find(binding => binding.to.widget === row.id && binding.to.port === input.id);
    const index = choices.findIndex(([, from]) => JSON.stringify(from) === JSON.stringify(chosen?.from));
    details.append(select('Input ' + input.id, [['', 'Unbound'], ...choices.map(([label], i) => [String(i), label])],
      index === -1 ? '' : String(index), choice => mutate(view => {
        view.bindings = view.bindings.filter(binding => binding.to.widget !== row.id || binding.to.port !== input.id);
        if (choice !== '') view.bindings.push({ from: choices[Number(choice)][1], to: { widget: row.id, port: input.id } });
      })));
  }
  details.append(button('Move earlier', () => mutate(view => {
    const index = view.widgets.findIndex(widget => widget.id === row.id);
    if (index > 0) [view.widgets[index - 1], view.widgets[index]] = [view.widgets[index], view.widgets[index - 1]];
  })));
  details.append(button('Remove widget', () => mutate(view => {
    view.widgets = view.widgets.filter(widget => widget.id !== row.id);
    view.bindings = view.bindings.filter(binding => binding.from.widget !== row.id && binding.to.widget !== row.id);
  })));
  const mount = () => {
    frames.get(row.id)?.dispose();
    try {
      const spec = catalogue.get(row.definition);
      const entry = validateEmbed(spec.origin, spec.path, { local });
      const iframe = Object.assign(element('iframe'), { title: row.title });
      const frame = mountFrame({ iframe, entry, instance: row.id, local, downloads: spec.downloads === true,
        connect: () => current.reconnect(row.id),
        change: output => current.publish(row.id, output),
        status: label => { status.textContent = label; },
      });
      frames.set(row.id, frame);
      widget.append(iframe);
    } catch {
      status.textContent = 'Widget unavailable';
    }
  };
  details.append(button('Retry widget', mount));
  return { widget, mount };
}

function draw() {
  for (const frame of frames.values()) frame.dispose();
  frames.clear();
  $('dashboard-title').textContent = dashboard.title;
  try {
    const choices = new Map([...store.list(), dashboard].map(row => [row.id, row.title]));
    if (!choices.has(mainId)) choices.set(mainId, configuration.dashboard.title);
    $('dashboards').replaceChildren(select('Dashboard', [...choices], dashboard.id, id => {
      dashboard = store.load(id) ?? initial();
      selected = dashboard.views[0].id;
      draw();
    }));
  } catch (error) { $('status').textContent = error.message; }
  $('views').replaceChildren(...dashboard.views.map(row => {
    const control = button(row.title, () => {
      sync();
      selected = row.id;
      draw();
    });
    control.setAttribute('aria-pressed', String(row.id === selected));
    return control;
  }));
  current = createView(view(), (id, snapshot) => frames.get(id)?.configure(snapshot));
  const controls = element('div', select('Layout', [['stack', 'Stacked'], ['two-column', 'Two columns']], view().layout,
    layout => mutate(view => { view.layout = layout; })));
  controls.className = 'controls';
  for (const field of view().inputs) {
    const input = element('input');
    input.value = Object.hasOwn(field, 'value') ? JSON.stringify(field.value) : '';
    controls.append(element('label', field.id, input), button('Apply ' + field.id, () => {
      try { current.setInput(field.id, input.value.trim() ? JSON.parse(input.value) : undefined); }
      catch (error) { $('status').textContent = error.message; }
    }));
  }
  controls.append(select('Add widget', [['', 'Choose a widget'], ...[...catalogue].map(([id, spec]) => [id, spec.title])],
    '', id => {
      if (!id) return;
      mutate(view => {
        const { origin, path, ...spec } = structuredClone(catalogue.get(id));
        const row = { ...spec, id: crypto.randomUUID() };
        for (const input of row.inputs) {
          const choices = widgetOptions(row, input);
          if (choices.length === 1) view.bindings.push({ from: choices[0][1], to: { widget: row.id, port: input.id } });
        }
        view.widgets.push(row);
      });
    }));
  const cards = view().widgets.map(card);
  const widgets = element('div', ...cards.map(item => item.widget));
  widgets.className = 'widgets ' + view().layout;
  $('current').replaceChildren(controls, widgets);
  for (const item of cards) item.mount();
}

$('duplicate').addEventListener('click', () => {
  sync();
  const copy = structuredClone(view());
  copy.id = crypto.randomUUID();
  copy.title = (copy.title + ' copy').slice(0, 240);
  dashboard.views.push(copy);
  selected = copy.id;
  draw();
});
$('save').addEventListener('click', async () => {
  sync();
  try {
    const saved = await store.save(dashboard);
    dashboard.revision = saved.revision;
    localStorage.setItem(recentKey, dashboard.id);
    $('status').textContent = 'Dashboard saved in this browser.';
  } catch (error) { $('status').textContent = error.message; }
});
$('export').addEventListener('click', () => {
  sync();
  const url = URL.createObjectURL(new Blob([JSON.stringify(dashboard, null, 2)], { type: 'application/json' }));
  Object.assign(element('a'), { href: url, download: 'dashboard.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('import').addEventListener('change', async event => {
  try {
    const file = event.target.files[0];
    if (file.size > 512 * 1024) throw new Error('Dashboard file is too large.');
    const imported = parseDashboard(JSON.parse(await file.text()));
    imported.id = crypto.randomUUID();
    imported.revision = 0;
    dashboard = imported;
    selected = dashboard.views[0].id;
    draw();
  } catch (error) { $('status').textContent = error.message; }
});
draw();
