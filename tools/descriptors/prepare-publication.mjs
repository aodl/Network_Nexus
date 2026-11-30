import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { preparePublisherFiles } from './publisher.js';

const [origin, target, ...paths] = process.argv.slice(2);
if (!origin || !target || !paths.length) throw new Error('Usage: prepare-publication.mjs PUBLISHER_ORIGIN NEW_OUTPUT_DIRECTORY DESCRIPTOR_JSON...');
const files = preparePublisherFiles(origin, await Promise.all(paths.map(path => readFile(path))));
const root = resolve(target);
await mkdir(root);
for (const [path, bytes] of files) {
  const file = resolve(root, '.' + path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes, { flag: 'wx' });
}
