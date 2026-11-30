import { readFile } from 'node:fs/promises';
import { approveCatalogueEntry, compareCatalogue, inspectPublisher } from './catalogue-approval.mjs';
const [mode, origin, id, host, localCatalogue, alias, digest, ...capabilities] = process.argv.slice(2);
if (!alias || !(mode === 'inspect' && !digest || mode === 'approve' && digest)) {
  throw new Error('Usage: catalogue.mjs inspect|approve PUBLISHER_ORIGIN WIDGET_ID HOST_ORIGIN TRUSTED_CATALOGUE_JSON ALIAS [REVIEWED_SHA256 [PERMISSION...]]');
}
const catalogue = JSON.parse(await readFile(localCatalogue, 'utf8'));
const proposal = await inspectPublisher(origin, id, host);
const result = mode === 'inspect' ? { proposal, comparison: compareCatalogue(catalogue, proposal, alias) }
  : approveCatalogueEntry(catalogue, proposal, alias, digest, capabilities);
console.log(JSON.stringify(result, null, 2));
