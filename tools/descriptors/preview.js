import { maxDescriptorBytes, parseDescriptor, reviewProposal } from './descriptor.js';

const $ = name => document.getElementById(name);
const status = $('status');
const review = $('review');
let proposal;
let generation = 0;
$('descriptor').addEventListener('change', async event => {
  const selection = ++generation;
  const [file] = event.target.files;
  proposal = undefined;
  review.hidden = true;
  if (!file) { status.textContent = 'Choose a descriptor.'; return; }
  try {
    if (file.size > maxDescriptorBytes) throw new Error('Descriptor must be at most 32 KiB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const descriptor = parseDescriptor(bytes);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (selection !== generation) return;
    proposal = reviewProposal(descriptor, Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join(''));
    $('title').textContent = descriptor.title;
    const rows = {
      Publisher: proposal.descriptor.publisher,
      Widget: `${proposal.descriptor.qualifiedId} ${descriptor.version}`,
      Entry: descriptor.origin + descriptor.entryPath,
      Protocol: descriptor.protocol,
      'Publisher status': descriptor.status || 'active',
      Presentation: descriptor.presentation?.modes.join(', ') || 'full',
      'Embedding origins': descriptor.embeddingOrigins.join(', '),
      'Requested capabilities': descriptor.requestedCapabilities.join(', ') || 'None',
      'Approved capabilities': 'None',
      'Descriptor SHA-256': proposal.descriptor.sha256,
    };
    $('identity').replaceChildren(...Object.entries(rows).flatMap(([term, value]) => {
      const dt = document.createElement('dt'); dt.textContent = term;
      const dd = document.createElement('dd'); dd.textContent = value;
      return [dt, dd];
    }));
    $('details').textContent = JSON.stringify({ inputs: descriptor.inputs, outputs: descriptor.outputs, configuration: descriptor.configuration }, null, 2);
    status.textContent = 'Local descriptor. Certificate verification and catalogue approval are pending.';
    review.hidden = false;
  } catch (error) {
    if (selection === generation) status.textContent = error.message;
  }
});
$('export').addEventListener('click', () => {
  if (!proposal) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(proposal, null, 2) + '\n'], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'widget-catalogue-proposal.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
