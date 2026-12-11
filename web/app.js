import { supportsThumbnails } from './presentation.js';
import { mountFrame, validateEmbed } from './bridge.js';
import { createView, widgetContractSignature } from './composition.js';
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
let workspaceOpen = false;
let focused;
const surrounding = [document.querySelector('.workspace'), document.querySelector('.editor')];

function focusWidget(instance, widget, control, exit, heading) {
  if (focused) { returnToView(); return; }
  focused = { instance, widget, control, exit, x: scrollX, y: scrollY };
  instance.root.classList.add('focus-view');
  instance.root.setAttribute('role', 'dialog');
  instance.root.setAttribute('aria-modal', 'true');
  instance.root.setAttribute('aria-label', heading.textContent);
  widget.classList.add('focused-widget');
  document.body.classList.add('widget-focused');
  surrounding.forEach(node => { node.inert = true; });
  exit.hidden = false;
  exit.focus({ preventScroll: true });
  control.hidden = true;
}

function returnToView() {
  const { instance, widget, control, exit, x, y } = focused;
  focused = undefined;
  instance.root.classList.remove('focus-view');
  for (const attribute of ['role', 'aria-modal', 'aria-label']) instance.root.removeAttribute(attribute);
  widget.classList.remove('focused-widget');
  document.body.classList.remove('widget-focused');
  surrounding.forEach(node => { node.inert = false; });
  control.hidden = false;
  control.focus({ preventScroll: true });
  exit.hidden = true;
  scrollTo(x, y);
}

document.addEventListener('keydown', event => {
  if (!focused || event.key !== 'Escape' || event.defaultPrevented) return;
  event.preventDefault();
  returnToView();
});
let dirty = false;
let editRevision = 0;
const owns = row => JSON.stringify([row.definition, widgetContractSignature(row)]);
const viewIdentity = () => dashboard.id + '/' + selected;

function markDirty() {
  editingStatus(true);
  editRevision++;
}

function showWorkspace() {
  const reading = dashboard.id === mainId && dashboard.revision === 0
    && selected === configuration.readingView && view()?.widgets.length === 1 && !editing && !dirty;
  $('workspace-tools').hidden = !reading;
  $('workspace-tools').setAttribute('aria-expanded', String(workspaceOpen));
  document.body.classList.toggle('reading-shell', reading && !workspaceOpen);
}

$('workspace-tools').addEventListener('click', () => {
  workspaceOpen = !workspaceOpen;
  showWorkspace();
});

function editingStatus(changed = dirty) {
  dirty = changed;
  document.body.classList.toggle('editing', editing);
  showWorkspace();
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
const matches = (a, b) => a.profile.id === b.profile.id && a.profile.major === b.profile.major;
const approvedWidget = row => {
  const spec = catalogue.get(row.definition);
  return spec && widgetContractSignature(spec) === widgetContractSignature(row) ? spec : undefined;
};

function bindingEditor(row, port, instance) {
  const definition = view();
  const destination = approvedWidget(row);
  const label = destination?.inputs.find(input => input.id === port.id)?.label ?? port.id;
  const sameSource = (a, b) => !!a && b && a.input === b.input && a.widget === b.widget && a.port === b.port;
  const chosen = definition.bindings.find(binding => binding.to.widget === row.id && binding.to.port === port.id)?.from;
  const viewInputs = definition.inputs.filter(candidate => matches(port, candidate))
    .map(candidate => ({ label: candidate.label ?? candidate.id, from: { input: candidate.id } }));
  const otherWidgets = definition.widgets.filter(candidate => candidate.id !== row.id);
  const outputs = otherWidgets.flatMap(candidate => {
    const source = approvedWidget(candidate);
    return candidate.outputs.filter(output => matches(port, output)).map(output => ({
      label: candidate.title + ' · ' + (source?.outputs.find(item => item.id === output.id)?.label ?? output.id),
      from: { widget: candidate.id, port: output.id }, unavailable: !source,
    }));
  });
  const choices = [...viewInputs, ...outputs];
  const selected = choices.findIndex(choice => sameSource(choice.from, chosen));
  const option = (label, value) => Object.assign(element('option', label), { value });
  const menu = element('select', option('Unbound', ''));
  for (const [group, sources] of [['View inputs', viewInputs], ['Widget outputs', outputs]]) {
    if (!sources.length) continue;
    const groupNode = Object.assign(element('optgroup'), { label: group });
    for (const source of sources) {
      const item = option(source.label + (source.unavailable ? ' (unavailable)' : ''), String(choices.indexOf(source)));
      item.disabled = !!source.unavailable;
      groupNode.append(item);
    }
    menu.append(groupNode);
  }
  menu.append(option('New view input', 'create'));
  const value = selected < 0 ? '' : String(selected);
  menu.value = value;
  const description = element('small');
  description.id = 'binding-' + row.id + '/' + port.id;
  menu.setAttribute('aria-describedby', description.id);
  menu.setAttribute('aria-label', 'Input ' + label);
  menu.addEventListener('change', () => {
    const choice = menu.value;
    menu.value = value;
    mutate(view => {
      view.bindings = view.bindings.filter(binding => binding.to.widget !== row.id || binding.to.port !== port.id);
      if (!choice) return;
      let from = choices[Number(choice)]?.from;
      if (choice === 'create') {
        let id = port.id;
        for (let suffix = 2; view.inputs.some(field => field.id === id); suffix++) {
          id = port.id.slice(0, 75) + '-' + suffix;
        }
        view.inputs.push({ id, profile: port.profile });
        from = { input: id };
      }
      view.bindings.push({ from, to: { widget: row.id, port: port.id } });
    });
  });
  const update = values => {
    if (!destination) description.textContent = 'The destination widget’s approved contract is unavailable.';
    else if (selected < 0) {
      description.textContent = choices.some(source => !source.unavailable) ? 'No source connected.'
        : choices.length ? 'Compatible sources are unavailable.'
        : otherWidgets.some(widget => widget.outputs.length) || definition.inputs.length
          ? 'No source matches this input.' : 'No source connected.';
    } else {
      const state = values[port.id]?.kind;
      const source = instance.cards.get(choices[selected].from.widget);
      description.textContent = choices[selected].unavailable || source?.unavailable() || state === 'unavailable' ? 'Source unavailable.'
        : state === 'ready' ? 'Connected.' : 'Waiting for a value.';
    }
  };
  update(instance.live.snapshot(row.id).values);
  return { field: element('label', 'Input ' + label, menu, description), update };
}

function cardSettings(row, details, reconnect, instance) {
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
  const bindings = row.inputs.map(port => bindingEditor(row, port, instance));
  if (bindings.length) {
    const group = element('fieldset', element('legend', 'Connections'), ...bindings.map(binding => binding.field));
    details.append(group);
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
  return values => bindings.forEach(binding => binding.update(values));
}

function card(row, instance) {
  const heading = element('h3', row.title);
  const status = element('p', 'Waiting for widget');
  status.setAttribute('role', 'status');
  const settings = element('details');
  settings.className = 'edit-only widget-settings';
  const widget = element('article', status, settings);
  let pendingFile;
  const fileName = element('span');
  const save = button('Save file', () => {
    if (!pendingFile) return;
    const { name, file } = pendingFile;
    const url = URL.createObjectURL(file.slice(0, file.size, 'application/octet-stream'));
    Object.assign(element('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    closeFileOffer();
  });
  const dismiss = button('Dismiss file', closeFileOffer);
  const fileOffer = element('div', fileName, save, dismiss);
  fileOffer.className = 'file-offer';
  fileOffer.hidden = true;
  fileName.setAttribute('role', 'status');
  function offerDownload(file) {
    if (file && !widget.getClientRects().length) return;
    pendingFile = file;
    fileOffer.hidden = !file;
    fileName.textContent = file ? 'Ready to save ' + file.name : '';
  }
  function closeFileOffer() {
    offerDownload();
    panel.querySelector('iframe')?.focus({ preventScroll: true });
  }
  widget.append(fileOffer);
  const focus = button('Focus', () => focusWidget(instance, widget, focus, exit, heading));
  const exit = button('Return to dashboard', returnToView);
  focus.className = 'focus-widget';
  exit.className = 'focus-widget';
  exit.hidden = true;
  const header = element('div', heading, focus, exit);
  header.className = 'widget-heading';
  widget.prepend(header);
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
    focus.hidden = mode === 'thumbnail' || focused?.widget === widget;
    focus.setAttribute('aria-label', 'Focus ' + heading.textContent);
    const iframe = panel.querySelector('iframe');
    if (iframe) iframe.tabIndex = mode === 'thumbnail' ? -1 : 0;
    instance.frames.get(row.id)?.setPresentation(mode);
    return mode;
  };
  const unavailable = () => ['Widget did not respond', 'Widget unavailable'].includes(status.textContent);
  const showStatus = label => {
    const previous = unavailable();
    status.textContent = label;
    status.classList.toggle('connected', label === 'Connected');
    retry.hidden = !unavailable();
    if (previous !== unavailable()) {
      for (const [id, item] of instance.cards) item.updateConnections?.(instance.live.snapshot(id).values);
    }
  };
  const mount = () => {
    instance.frames.get(row.id)?.dispose();
    instance.frames.delete(row.id);
    instance.live.reconnect(row.id);
    try {
      const spec = approvedWidget(row);
      if (!spec) {
        throw new Error('Widget contract is unavailable.');
      }
      const entry = validateEmbed(spec.origin, spec.path, { local });
      const iframe = Object.assign(element('iframe'), { title: heading.textContent });
      if (spec.compact === true) iframe.classList.add('compact-frame');
      const frame = mountFrame({ iframe, entry, instance: row.id, local, downloads: spec.downloads === true,
        externalLinks: spec.externalLinks === true, presentation: thumbnail ? updatePresentation() : undefined,
        connect: () => instance.live.reconnect(row.id),
        change: output => instance.live.publish(row.id, output),
        status: showStatus, offerDownload,
      });
      instance.frames.set(row.id, frame);
      panel.append(iframe);
      updatePresentation();
    } catch {
      showStatus('Widget unavailable');
    }
  };
  const retry = button('Retry widget', mount);
  retry.hidden = true;
  widget.append(retry, panel);
  return { widget, heading, settings, mount, signature: owns(row), updatePresentation, unavailable, offerDownload };
}

function dispose(instance) {
  for (const frame of instance.frames.values()) frame.dispose();
  instance.root.remove();
}

function draw() {
  if (focused) returnToView();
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
    instance.live = createView(view(), (id, snapshot) => {
      instance.frames.get(id)?.configure(snapshot);
      instance.cards.get(id)?.updateConnections?.(snapshot.values);
    });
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
  for (const retained of views.values()) {
    retained.root.hidden = retained !== instance;
    if (retained.root.hidden) for (const card of retained.cards.values()) card.offerDownload();
  }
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
  const jumpTargets = view().widgets.length > 1 ? view().widgets : [];
  instance.navigation.replaceChildren(...jumpTargets.map(row => button(row.title, () => {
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
    item.updateConnections = cardSettings(row, item.settings, item.mount, instance);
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
