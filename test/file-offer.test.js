import assert from 'node:assert/strict';
import test from 'node:test';
import { mountFrame, protocol, validDownload } from '../web/bridge.js';

test('file offers require a simple supported name and a bounded Blob', () => {
  const file = new Blob(['test']);
  assert.equal(validDownload('review-42.zip', file), true);
  for (const name of ['../review.zip', 'review.exe', 'https://example.net/file.zip', '\u202Eevil.zip']) {
    assert.equal(validDownload(name, file), false);
  }
  assert.equal(validDownload('review.zip', new Uint8Array(4)), false);
  assert.equal(validDownload('review.zip', new Blob()), false);
  assert.equal(validDownload('review.zip', new Blob([new Uint8Array(16 * 1024 * 1024 + 1)])), false);
});

test('a file offer uses the approved port, live generation and explicit descriptor permission', async t => {
  const host = new EventTarget();
  t.mock.method(globalThis, 'setInterval', () => 0);
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('http://nexus.localhost:9000') });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
    if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation);
    else delete globalThis.location;
  });
  const entry = new URL('http://127.0.0.1:9001/widget');
  for (const downloads of [false, true]) {
    const iframe = new EventTarget();
    let port, hello;
    iframe.setAttribute = iframe.remove = () => {};
    iframe.contentWindow = { postMessage(message, origin, ports) {
      assert.equal(origin, entry.origin);
      if (message.type === 'hello') hello = message;
      if (message.type === 'channel') [port] = ports;
    } };
    const files = [];
    let finish;
    const confirmed = new Promise(resolve => { finish = resolve; });
    const frame = mountFrame({ iframe, entry, instance: 'widget', local: true, downloads,
      connect: () => ({ generation: 1, values: {} }), status() {}, change: finish,
      offerDownload: value => { if (value) files.push(value.name); },
    });
    try {
      iframe.dispatchEvent(new Event('load'));
      const ready = origin => host.dispatchEvent(Object.assign(new Event('message'), {
        source: iframe.contentWindow, origin, data: { ...hello, type: 'ready' },
      }));
      ready('http://other.localhost:9001');
      assert.equal(port, undefined);
      ready(entry.origin);
      const configured = await new Promise(resolve => { port.onmessage = event => resolve(event.data); });
      assert.equal(configured.fileOffers, downloads ? 1 : undefined);
      const send = (type, generation, extras = {}) => port.postMessage({
        protocol, type, generation, instance: hello.instance, session: hello.session, ...extras,
      });
      const file = new Blob(['example']);
      send('file.offer', 0, { name: 'stale.zip', file });
      send('file.offer', 1, { name: 'wrong.zip', file, session: 'wrong' });
      send('file.offer', 1, { name: '../unsafe.zip', file });
      send('file.offer', 1, { name: 'review.zip', file });
      send('outputs.replace', 1, { sequence: 1, values: {} });
      await confirmed;
      assert.deepEqual(files, downloads ? ['review.zip'] : []);
    } finally {
      frame.dispose();
      port?.close();
    }
  }
});
