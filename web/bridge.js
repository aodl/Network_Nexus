import { jsonWithin } from './composition.js';

export const protocol = 'network-nexus/0.1';

function canisterLabel(label) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  const compact = label.replaceAll('-', '');
  if (!/^[a-z2-7]{8,53}$/.test(compact) || compact.match(/.{1,5}/g).join('-') !== label) return false;
  const bytes = [];
  let bits = 0, carry = 0;
  for (const char of compact) {
    carry = (carry << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((carry >>> bits) & 255);
    }
  }
  if (bits >= 5 || (carry & ((1 << bits) - 1)) || bytes.length < 5 || bytes.length > 33) return false;
  let crc = -1;
  for (const byte of bytes.slice(4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const claimed = bytes.slice(0, 4).reduce((value, byte) => (value << 8) | byte, 0);
  return (crc ^ -1) === claimed && bytes.at(-1) === 1;
}

export function validateEmbed(origin, path, { local = false } = {}) {
  const url = new URL(origin);
  const host = /^([a-z2-7-]+)\.icp\.net$/.exec(url.hostname);
  const validHost = host && canisterLabel(host[1]) && url.protocol === 'https:' && !url.port;
  const loopback = local && (url.hostname === '127.0.0.1' || /^[a-z0-9-]+\.localhost$/.test(url.hostname))
    && url.protocol === 'http:' && !!url.port;
  if ((!validHost && !loopback) || url.origin !== origin || !/^\/[a-zA-Z0-9][\w/.-]*$/.test(path)) {
    throw new Error('Invalid widget origin or embed path.');
  }
  const entry = new URL(path, origin);
  if (entry.pathname !== path) throw new Error('Invalid widget embed path.');
  return entry;
}

// A file offer stays outside the JSON value graph. The host never opens the content.
export function validDownload(name, file) {
  return typeof name === 'string' && /^[a-z0-9][a-z0-9._-]{0,179}\.(zip|png|json|md|didbin|csv|txt)$/i.test(name)
    && file instanceof Blob && file.size > 0 && file.size <= 16 * 1024 * 1024;
}

export function mountFrame({ iframe, entry, instance, connect, change, status, offerDownload, local = false,
  downloads = false, externalLinks = false, presentation }) {
  const url = validateEmbed(entry.origin, entry.pathname, { local });
  if (entry.href !== url.href || location.origin === url.origin) throw new Error('Widget requires a separate exact origin.');
  let session, channel, timer, poll, input, presentationSequence = 0;
  const configure = () => {
    presentationSequence = 0;
    sender('configure', { ...input, ...(downloads && offerDownload && { fileOffers: 1 }),
      ...(presentation && { presentation: { version: 1, mode: presentation } }) });
  };
  const reset = () => {
    channel?.close();
    channel = undefined;
    offerDownload?.();
    clearTimeout(timer);
    clearInterval(poll);
  };
  const sender = (type, value) => channel?.postMessage({ protocol, session, instance, type, ...value });
  const reload = () => {
    reset();
    input = connect();
    session = crypto.randomUUID();
    status('Waiting for widget');
    const hello = () => iframe.contentWindow.postMessage({ protocol, type: 'hello', session, instance }, url.origin);
    timer = setTimeout(() => {
      clearInterval(poll);
      session = undefined;
      status('Widget did not respond');
    }, 6500);
    poll = setInterval(hello, 200);
    hello();
  };
  function handshake(event) {
    const data = event.data;
    if (!session || event.source !== iframe.contentWindow || event.origin !== url.origin || !jsonWithin(data, 4096)
        || data?.protocol !== protocol || data.type !== 'ready' || data.session !== session || data.instance !== instance
        || channel) return;
    reset();
    const { port1, port2 } = new MessageChannel();
    const liveSession = session;
    channel = port1;
    port1.onmessage = frameEvent => {
      const message = frameEvent.data;
      if (port1 !== channel || liveSession !== session || message?.protocol !== protocol || message.session !== liveSession
          || message.instance !== instance || message.generation !== input.generation) return;
      if (message.type === 'file.offer' && downloads && offerDownload && validDownload(message.name, message.file)) {
        offerDownload({ name: message.name, file: message.file });
      } else if (message.type === 'outputs.replace' && jsonWithin(message)) {
        change(message);
      }
    };
    iframe.contentWindow.postMessage({ protocol, type: 'channel', session, instance }, url.origin, [port2]);
    status('Connected');
    configure();
  }
  window.addEventListener('message', handshake);
  iframe.addEventListener('load', reload);
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin' + (downloads ? ' allow-downloads' : '')
    + (externalLinks ? ' allow-popups allow-popups-to-escape-sandbox' : ''));
  iframe.referrerPolicy = 'no-referrer';
  iframe.src = url.href;
  return {
    configure(snapshot) {
      if (input?.generation !== snapshot.generation) offerDownload?.();
      input = snapshot;
      configure();
    },
    setPresentation(mode) {
      if (!presentation || !['full', 'thumbnail'].includes(mode) || presentation === mode) return;
      presentation = mode;
      if (input) sender('presentation', { generation: input.generation, version: 1, mode, sequence: ++presentationSequence });
    },
    dispose() {
      reset();
      session = undefined;
      window.removeEventListener('message', handshake);
      iframe.removeEventListener('load', reload);
      iframe.remove();
    },
  };
}
