import { supportsThumbnails } from './presentation.js';
import { mountFrame, validateEmbed } from './bridge.js';
import { createView } from './composition.js';
import { dashboards, parseDashboard, portableDashboard } from './storage.js';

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
  input.setAttribute('aria-label', label);
  input.addEventListener('change', () => handler(input.value));
  return element('label', label, input);
}
const local = location.hostname === '127.0.0.1' || location.hostname.endsWith('.localhost');
const store = dashboards(localStorage, navigator.locks);
const configuration = await fetch('./catalogue.json', { credentials: 'omit', redirect: 'error' }).then(res => res.json());
const catalogue = new Map(configuration.widgets.map(widget => [widget.definition, widget]));
const mainId = configuration.dashboard.id;
const recentKey = 'network-nexus.last-dashboard';
const viewKey = id => 'network-nexus.last-view.' + id;
const blankView = title => ({ id: crypto.randomUUID(), title, layout: 'stack', inputs: [], widgets: [], bindings: [] });
const initial = () => parseDashboard(configuration.dashboard);
let dashboard;
try { dashboard = store.load(localStorage.getItem(recentKey) ?? mainId); } catch (error) { $('status').textContent = error.message; }
dashboard ??= initial();
function savedView() {
  const previous = localStorage.getItem(viewKey(dashboard.id));
  return dashboard.views.find(row => row.id === previous)?.id ?? dashboard.views[0].id;
}
let selected = savedView();
let current;
const views = new Map();
let editing = false;
let dirty = false;
let editRevision = 0;
const owns = row => JSON.stringify([row.definition, row.inputs, row.outputs]);
const viewIdentity = () => dashboard.id + '/' + selected;

function markDirty() {
  editingStatus(true);
  editRevision++;
}

function editingStatus(changed = dirty) {
  dirty = changed;
  document.body.classList.toggle('editing', editing);
  $('edit').textContent = editing ? 'Done editing' : 'Edit dashboard';
  $('edit').setAttribute('aria-pressed', String(editing));
  $('unsaved').textContent = dirty ? 'Unsaved changes' : '';
}

$('edit').addEventListener('click', () => {
  editing = !editing;
  editingStatus();
});

function view() { return dashboard.views.find(row => row.id === selected); }
function sync() {
  if (current) dashboard.views[dashboard.views.findIndex(row => row.id === selected)] = current.document();
}
function mutate(edit) {
  sync();
  const before = structuredClone(dashboard);
  const previous = selected;
  try {
    edit(view());
    dashboard = parseDashboard(dashboard);
    if (JSON.stringify(before) !== JSON.stringify(dashboard)) markDirty();
    draw();
  } catch (error) {
    dashboard = before;
    selected = previous;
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

function cardSettings(row, details, reconnect) {
  details.replaceChildren(element('summary', 'Widget settings'));
  const title = Object.assign(element('input'), { value: row.title, maxLength: 120 });
  details.append(element('label', 'Widget title', title), button('Apply title', () => mutate(view => {
    const name = title.value.trim();
    if (!name) throw new Error('Enter a widget title.');
    view.widgets.find(widget => widget.id === row.id).title = name;
  })));
  const settings = Object.assign(element('input'), { value: JSON.stringify(row.configuration.value) });
  details.append(element('label', 'Configuration (JSON)', settings), button('Apply configuration', () => mutate(view => {
    view.widgets.find(widget => widget.id === row.id).configuration.value = JSON.parse(settings.value);
  })));
  for (const input of row.inputs) {
    const choices = widgetOptions(row, input);
    const chosen = view().bindings.find(binding => binding.to.widget === row.id && binding.to.port === input.id);
    const index = choices.findIndex(([, from]) => JSON.stringify(from) === JSON.stringify(chosen?.from));
    details.append(select('Input ' + input.id, [['', 'Unbound'], ...choices.map(([label], i) => [String(i), label]), ['create', 'New view input']],
      index === -1 ? '' : String(index), choice => mutate(view => {
        view.bindings = view.bindings.filter(binding => binding.to.widget !== row.id || binding.to.port !== input.id);
        if (choice === '') return;
        let from;
        if (choice === 'create') {
          let id = input.id;
          if (view.inputs.some(field => field.id === id)) id = id.slice(0, 70) + '-' + crypto.randomUUID().slice(0, 8);
          view.inputs.push({ id, profile: input.profile });
          from = { input: id };
        } else from = choices[Number(choice)][1];
        view.bindings.push({ from, to: { widget: row.id, port: input.id } });
      })));
  }
  details.append(button('Move earlier', () => mutate(view => {
    const index = view.widgets.findIndex(widget => widget.id === row.id);
    if (index > 0) [view.widgets[index - 1], view.widgets[index]] = [view.widgets[index], view.widgets[index - 1]];
  })));
  details.append(button('Reconnect widget', reconnect));
  details.append(button('Remove widget', () => mutate(view => {
    view.widgets = view.widgets.filter(widget => widget.id !== row.id);
    view.bindings = view.bindings.filter(binding => binding.from.widget !== row.id && binding.to.widget !== row.id);
  })));
}

function card(row, instance) {
  const heading = element('h3', row.title);
  const status = element('p', 'Waiting for widget');
  status.setAttribute('role', 'status');
  const settings = element('details');
  settings.className = 'edit-only widget-settings';
  const widget = element('article', heading, status, settings);
  const thumbnail = supportsThumbnails(catalogue.get(row.definition)?.presentation);
  const panel = element('div');
  panel.className = 'widget-panel';
  const toggle = button('Expand widget', () => {
    instance.expanded = instance.expanded === row.id ? undefined : row.id;
    for (const item of instance.cards.values()) item.updatePresentation();
    widget.scrollIntoView({ block: 'nearest' });
    toggle.focus({ preventScroll: true });
  });
  toggle.className = 'presentation-toggle';
  toggle.hidden = true;
  panel.append(toggle);
  const updatePresentation = () => {
    const inGallery = thumbnail && instance.widgets.classList.contains('gallery');
    const expanded = instance.expanded === row.id;
    const mode = inGallery && !expanded ? 'thumbnail' : 'full';
    widget.classList.toggle('is-thumbnail', mode === 'thumbnail');
    widget.classList.toggle('gallery-expanded', inGallery && expanded);
    toggle.hidden = !inGallery;
    toggle.textContent = expanded ? 'Return to gallery' : 'Expand widget';
    toggle.setAttribute('aria-label', expanded ? 'Return to gallery from ' + heading.textContent : 'Expand ' + heading.textContent);
    toggle.setAttribute('aria-expanded', String(expanded));
    const iframe = panel.querySelector('iframe');
    if (iframe) iframe.tabIndex = mode === 'thumbnail' ? -1 : 0;
    instance.frames.get(row.id)?.setPresentation(mode);
    return mode;
  };
  const mount = () => {
    instance.frames.get(row.id)?.dispose();
    instance.frames.delete(row.id);
    instance.live.reconnect(row.id);
    try {
      const spec = catalogue.get(row.definition);
      const signature = ports => ports.map(({ id, profile }) => [id, profile.id, profile.major]);
      if (!spec || !['inputs', 'outputs'].every(key => JSON.stringify(signature(spec[key])) === JSON.stringify(signature(row[key])))) {
        throw new Error('Widget contract is unavailable.');
      }
      const entry = validateEmbed(spec.origin, spec.path, { local });
      const iframe = Object.assign(element('iframe'), { title: heading.textContent });
      if (spec.compact === true) iframe.classList.add('compact-frame');
      const frame = mountFrame({ iframe, entry, instance: row.id, local, downloads: spec.downloads === true,
        externalLinks: spec.externalLinks === true, presentation: thumbnail ? updatePresentation() : undefined,
        connect: () => instance.live.reconnect(row.id),
        change: output => instance.live.publish(row.id, output),
        status: label => {
          status.textContent = label;
          status.classList.toggle('connected', label === 'Connected');
          retry.hidden = !['Widget did not respond', 'Widget unavailable'].includes(label);
        },
      });
      instance.frames.set(row.id, frame);
      panel.append(iframe);
      updatePresentation();
    } catch {
      status.textContent = 'Widget unavailable';
      status.classList.remove('connected');
      retry.hidden = false;
    }
  };
  const retry = button('Retry widget', mount);
  retry.hidden = true;
  widget.append(retry, panel);
  return { widget, heading, settings, mount, signature: owns(row), updatePresentation };
}

function dispose(instance) {
  for (const frame of instance.frames.values()) frame.dispose();
  instance.root.remove();
}

function draw() {
  editingStatus();
  $('rename-dashboard').elements.title.value = dashboard.title;
  $('rename-view').elements.title.value = view().title;
  try {
    const choices = new Map([...store.list(), dashboard].map(row => [row.id, row.title]));
    if (!choices.has(mainId)) choices.set(mainId, configuration.dashboard.title);
    const chooser = select('Dashboard', [...choices], dashboard.id, id => {
      if (id === dashboard.id) return;
      if (dirty && !confirm('Switch dashboards and discard unsaved changes?')) { draw(); return; }
      clearViews();
      dirty = false;
      dashboard = store.load(id) ?? initial();
      selected = savedView();
      draw();
    });
    chooser.querySelector('select').title = dashboard.title;
    $('dashboards').replaceChildren(chooser);
  } catch (error) { $('status').textContent = error.message; }
  $('views').replaceChildren(...dashboard.views.map(row => {
    const control = button(row.title, () => {
      if (selected === row.id) return;
      sync();
      selected = row.id;
      draw();
    });
    control.setAttribute('aria-pressed', String(row.id === selected));
    return control;
  }));
  const key = viewIdentity();
  let instance = views.get(key);
  if (!instance) {
    instance = { root: element('section'), controls: element('div'), navigation: element('nav'),
      widgets: element('div'), frames: new Map(), cards: new Map() };
    instance.root.append(instance.controls, instance.navigation, instance.widgets);
    instance.navigation.className = 'widget-jump';
    instance.navigation.setAttribute('aria-label', 'Jump to widget');
    $('current').append(instance.root);
    instance.live = createView(view(), (id, snapshot) => instance.frames.get(id)?.configure(snapshot));
  }
  for (const [id, item] of instance.cards) {
    const row = view().widgets.find(row => row.id === id);
    if (row && owns(row) === item.signature) continue;
    instance.frames.get(id)?.dispose();
    instance.frames.delete(id);
    item.widget.remove();
    instance.cards.delete(id);
  }
  views.delete(key);
  views.set(key, instance);
  for (const retained of views.values()) retained.root.hidden = retained !== instance;
  if (views.size > 2) {
    const oldest = views.keys().next().value;
    dispose(views.get(oldest));
    views.delete(oldest);
  }
  current = instance.live;
  current.reconcile(view());
  const layoutChoice = view().layout === 'two-column' && view().columns === 3 ? 'three-column' : view().layout;
  const controls = element('div', select('Layout', [['stack', 'Stacked'], ['two-column', 'Two columns'], ['three-column', 'Three columns'], ['sidebar', 'Sidebar and stack'], ['gallery', 'Gallery']], layoutChoice,
    choice => mutate(view => {
      view.layout = choice === 'three-column' ? 'two-column' : choice;
      if (choice === 'three-column') view.columns = 3;
      else delete view.columns;
    })));
  controls.className = 'controls edit-only';
  for (const field of view().inputs) {
    const input = element('input');
    input.value = Object.hasOwn(field, 'value') ? JSON.stringify(field.value) : '';
    controls.append(element('label', field.id, input), button('Apply ' + field.id, () => {
      try {
        const previous = current.document().inputs;
        current.setInput(field.id, input.value.trim() ? JSON.parse(input.value) : undefined);
        if (JSON.stringify(previous) !== JSON.stringify(current.document().inputs)) markDirty();
      }
      catch (error) { $('status').textContent = error.message; }
    }));
  }
  controls.append(select('Add widget', [['', 'Choose a widget'], ...[...catalogue].map(([id, spec]) => [id, spec.title])],
    '', id => {
      if (!id) return;
      mutate(view => {
        const { origin, path, ...spec } = structuredClone(catalogue.get(id));
        view.widgets.push({ ...spec, id: crypto.randomUUID() });
      });
    }));
  instance.controls.replaceChildren(controls);
  instance.widgets.className = 'widgets ' + layoutChoice;
  if (layoutChoice !== 'gallery' || !view().widgets.some(row => row.id === instance.expanded)) instance.expanded = undefined;
  instance.widgets.style.setProperty('--sidebar-rows', Math.max(1, view().widgets.length - 1));
  instance.navigation.replaceChildren(...view().widgets.map(row => button(row.title, () => {
    const target = instance.cards.get(row.id)?.widget;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  })));
  instance.empty?.remove();
  for (const [index, row] of view().widgets.entries()) {
    let item = instance.cards.get(row.id);
    if (!item) {
      item = card(row, instance);
      item.widget.tabIndex = -1;
      instance.cards.set(row.id, item);
      instance.widgets.append(item.widget);
      item.mount();
    }
    item.heading.textContent = row.title;
    item.updatePresentation();
    const iframe = item.widget.querySelector('iframe');
    if (iframe) iframe.title = row.title;
    cardSettings(row, item.settings, item.mount);
    item.widget.style.order = index;
    const at = instance.widgets.children[index];
    if (at !== item.widget && instance.widgets.moveBefore) instance.widgets.moveBefore(item.widget, at ?? null);
  }
  if (!view().widgets.length) {
    instance.empty = element('p', 'This view is empty. Open Edit dashboard to add widgets.');
    instance.widgets.append(instance.empty);
  }
}

function clearViews() {
  for (const instance of views.values()) dispose(instance);
  views.clear();
  current = undefined;
}

function titleForm(id, submit) {
  const form = $(id);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const title = form.elements.title.value.trim();
    if (!title) { $('status').textContent = 'Enter a name.'; return; }
    submit(title);
  });
}

titleForm('new-dashboard', title => {
  if (dirty && !confirm('Create a dashboard and discard unsaved changes?')) return;
  clearViews();
  markDirty();
  const home = blankView('Home');
  dashboard = parseDashboard({ version: 1, id: crypto.randomUUID(), title, revision: 0, views: [home] });
  selected = home.id;
  $('new-dashboard').reset();
  draw();
});
titleForm('rename-dashboard', title => mutate(() => { dashboard.title = title; }));
titleForm('new-view', title => {
  mutate(() => {
    const next = blankView(title);
    dashboard.views.push(next);
    selected = next.id;
  });
  $('new-view').reset();
});
titleForm('rename-view', title => mutate(view => { view.title = title; }));
$('duplicate').addEventListener('click', () => mutate(view => {
  const copy = structuredClone(view);
  copy.id = crypto.randomUUID();
  copy.title = (copy.title + ' copy').slice(0, 240);
  dashboard.views.push(copy);
  selected = copy.id;
}));
$('save').addEventListener('click', async () => {
  sync();
  const savedViewId = selected;
  const savedEditRevision = editRevision;
  try {
    const saved = await store.save(dashboard);
    if (dashboard.id === saved.id) {
      dashboard.revision = saved.revision;
      if (savedEditRevision === editRevision) editingStatus(false);
    }
    localStorage.setItem(recentKey, saved.id);
    localStorage.setItem(viewKey(saved.id), savedViewId);
    $('status').textContent = 'Dashboard saved in this browser.';
  } catch (error) { $('status').textContent = error.message; }
});
const example = $('prepared-example');
example.hidden = !configuration.dashboard.views.some(view => view.widgets.length);
example.addEventListener('click', () => {
  if (dirty && !confirm('Open the prepared example and discard unsaved changes?')) return;
  clearViews();
  dashboard = initial();
  dashboard.id = crypto.randomUUID();
  dashboard.revision = 0;
  selected = dashboard.views[0].id;
  markDirty();
  draw();
});
$('export').addEventListener('click', () => {
  sync();
  const url = URL.createObjectURL(new Blob([JSON.stringify(portableDashboard(dashboard), null, 2)], { type: 'application/json' }));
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
    clearViews();
    markDirty();
    dashboard = imported;
    selected = dashboard.views[0].id;
    draw();
  } catch (error) { $('status').textContent = error.message; }
});
draw();
