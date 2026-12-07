import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../../../lib/common.mjs';

export function runDoctor() {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  return {
    skill: 'jianying-draft-doctor',
    ok: nodeMajor >= 20,
    nodeVersion: process.versions.node,
    supportedFormat: 'unencrypted readable draft_content.json'
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const res = runDoctor();
  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`[jianying-draft-doctor] ok=${res.ok} node=${res.nodeVersion}`);
  }
  process.exit(res.ok ? 0 : 1);
}
