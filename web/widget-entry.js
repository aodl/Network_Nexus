import { protocol } from './bridge.js';
import { jsonWithin } from './composition.js';

/** Connect an independently hosted widget to its explicitly allowed host. */
export function acceptHost(hostOrigin, configure) {
  let session, instance, channel;
  function receive(event) {
    const message = event.data;
    if (self === parent || event.origin !== hostOrigin || event.source !== parent || !jsonWithin(message, 4096)
        || message?.protocol !== protocol || typeof message.session !== 'string' || typeof message.instance !== 'string') return;
    if (message.type === 'hello') {
      if (message.session !== session || message.instance !== instance) {
        channel?.close();
        channel = undefined;
        ({ session, instance } = message);
      }
      if (channel) return;
      parent.postMessage({ protocol, type: 'ready', session, instance }, hostOrigin);
    } else if (message.type === 'channel' && !channel && message.session === session && message.instance === instance
        && event.ports.length === 1) {
      channel = event.ports[0];
      let generation = 0;
      let sequence = 0;
      const port = channel;
      port.onmessage = input => {
        const data = input.data;
        if (port !== channel || !jsonWithin(data) || data.protocol !== protocol || data.type !== 'configure'
            || data.session !== session || data.instance !== instance || !Number.isSafeInteger(data.generation)
            || data.generation <= generation) return;
        ({ generation } = data);
        sequence = 0;
        const active = () => port === channel && generation === data.generation;
        configure(data, values => {
          if (active() && jsonWithin(values)) port.postMessage({
            protocol, session, instance, type: 'outputs.replace', generation, sequence: ++sequence, values,
          });
        }, active);
      };
    }
  }
  window.addEventListener('message', receive);
  return () => {
    window.removeEventListener('message', receive);
    channel?.close();
    channel = undefined;
  };
}
