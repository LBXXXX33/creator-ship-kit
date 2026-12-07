import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, readJson } from '../../../lib/common.mjs';

export function verifyMatrixOutput(outDir) {
  for (const file of ['delivery-manifest.json', 'matrix-preview.html', 'run.json']) {
    const p = path.join(outDir, file);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing expected output: ${p}`);
    }
  }
  const dm = readJson(path.join(outDir, 'delivery-manifest.json'));
  if (!Array.isArray(dm.items) || dm.items.length === 0) {
    throw new Error('delivery-manifest.json has no target items');
  }
  return { ok: true, targetCount: dm.items.length, executed: Boolean(dm.executed) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(String(flags.out || './matrix-out'));
  console.log(JSON.stringify(verifyMatrixOutput(outDir), null, 2));
}
