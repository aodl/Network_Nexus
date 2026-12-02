import { acceptHost } from '/widget-entry.js';

const result = document.querySelector('#result');
const { host, role } = await fetch('/fixture.json', { credentials: 'omit', redirect: 'error' }).then(response => response.json());
if (role !== 'silent') acceptHost(host, (data, publish, active) => {
  result.dataset.session = data.session;
  result.dataset.generation = data.generation;
  result.dataset.configurations = Number(result.dataset.configurations ?? 0) + 1;
  const input = data.values.palette;
  if (input.kind !== 'ready') {
    result.textContent = input.kind;
    return;
  }
  if (role === 'observer') {
    result.textContent = 'Received ' + input.value.length + ' swatches · ' + input.value.join(', ');
    return;
  }
  result.textContent = 'Preparing palette';
  const colors = Array.isArray(input.value) ? input.value : [String(input.value)];
  setTimeout(() => {
    if (!active()) return;
    result.textContent = 'Published ' + colors.length + ' swatches';
    publish({ palette: { kind: 'ready', revision: String(data.generation), profile: input.profile, value: colors } });
  }, colors.includes('slow') ? 400 : 10);
});
