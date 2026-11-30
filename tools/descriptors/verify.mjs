import { certifiedProposal } from './certification.mjs';

try {
  const [, , source, host, sha256, ...extra] = process.argv;
  if (!source || !host || extra.length || (sha256 !== undefined && !/^[0-9a-f]{64}$/.test(sha256))) {
    throw new Error('Usage: node tools/descriptors/verify.mjs DESCRIPTOR_URL HOST_ORIGIN [EXPECTED_SHA256]');
  }
  const proposal = await certifiedProposal(source, host, sha256);
  process.stdout.write(JSON.stringify(proposal, null, 2) + '\n');
} catch (error) {
  process.stderr.write((error.message || String(error)) + '\n');
  process.exitCode = 1;
}
