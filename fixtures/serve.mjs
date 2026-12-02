import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const profile = { id: 'urn:example:palette', major: 1 };
const palette = { id: 'palette', profile };
const definition = (id, title, origin) =>
  ({ definition: id, title, origin, path: '/embed', configuration: { version: 1, value: {} }, inputs: [palette],
    outputs: id === 'source' ? [palette] : [] });
const origin = port => 'http://127.0.0.1:' + port;

export async function provision() {
  const servers = [];
  let host;
  let main;
  async function listen(handler) {
    const server = createServer(handler);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    servers.push(server);
    return origin(server.address().port);
  }
  const source = await listen((req, res) => serve(req, res, { widget: true, host, role: 'source' }));
  const observer = await listen((req, res) => serve(req, res, { widget: true, host, role: 'observer' }));
  const silent = await listen((req, res) => serve(req, res, { widget: true, host, role: 'silent' }));
  host = await listen((req, res) => serve(req, res, { catalogue: main, frames: [source, observer, silent] }));
  const widgets = [definition('source', 'Palette producer', source), definition('observer', 'Palette observer', observer),
    definition('silent', 'Silent widget', silent)];
  widgets[1].presentation = { version: 1, modes: ['full', 'thumbnail'] };
  const saved = widgets.slice(0, 2).map(({ origin, path, presentation, ...widget }) => ({ ...widget, id: widget.definition }));
  const view = (id, title, values) => ({
    id, title, layout: 'two-column', inputs: [{ ...palette, value: values }], widgets: saved,
    bindings: [
      { from: { input: 'palette' }, to: { widget: 'source', port: 'palette' } },
      { from: { widget: 'source', port: 'palette' }, to: { widget: 'observer', port: 'palette' } },
    ],
  });
  main = { widgets, dashboard: { id: 'guest', title: 'Guest workspace', version: 1, revision: 0,
    views: [view('one', 'First view', ['blue']), view('two', 'Second view', ['red'])] } };
  return { host, origins: [host, source, observer, silent], close: () => Promise.all(servers.map(server =>
    new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }))) };
}

async function serve(req, res, { widget, host, role, catalogue, frames = [] }) {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  const files = new Map(widget ? [
    ['/embed', ['widget.html', 'text/html']], ['/fixture.js', ['widget.js', 'text/javascript']],
    ...['bridge.js', 'composition.js', 'widget-entry.js'].map(name => ['/' + name, ['../web/' + name, 'text/javascript']]),
  ] : [
    ['/', ['../web/index.html', 'text/html']], ['/styles.css', ['../web/styles.css', 'text/css']],
    ...['app.js', 'bridge.js', 'composition.js', 'storage.js', 'presentation.js'].map(name => ['/' + name, ['../web/' + name, 'text/javascript']]),
    ...[['index.html', 'text/html'], ['preview.css', 'text/css'], ['preview.js', 'text/javascript'], ['descriptor.js', 'text/javascript']]
      .map(([name, mime]) => ['/tools/descriptors/' + name, ['../tools/descriptors/' + name, mime]]),
    ...['bridge.js', 'composition.js', 'presentation.js'].map(name => ['/web/' + name, ['../web/' + name, 'text/javascript']]),
  ]);
  const csp = "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; "
    + (widget ? 'frame-ancestors ' + host + "; frame-src 'none'" : "frame-ancestors 'none'; frame-src " + frames.join(' '));
  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('Cache-Control', 'no-store');
  if (widget ? path === '/fixture.json' : path === '/catalogue.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(widget ? { host, role } : catalogue));
    return;
  }
  if (!files.has(path)) { res.writeHead(404).end(); return; }
  const [file, mime] = files.get(path);
  const bytes = await readFile(new URL(file, import.meta.url));
  res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
  res.end(bytes);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const servers = await provision();
  process.on('SIGINT', () => servers.close());
  process.on('SIGTERM', () => servers.close());
  console.log(servers.host);
}
