import { readCertifiedJson } from './certification.mjs';
import { indexPath, parsePublisherIndex } from './publisher.js';

const [origin, ...other] = process.argv.slice(2);
if (!origin || other.length) throw new Error('Usage: verify-publisher.mjs PUBLISHER_ORIGIN');
const source = origin + indexPath;
const { body, verifiedAt } = await readCertifiedJson(source);
const widgets = parsePublisherIndex(body, origin);
console.log(JSON.stringify({ source, verifiedAt, widgets }, null, 2));
