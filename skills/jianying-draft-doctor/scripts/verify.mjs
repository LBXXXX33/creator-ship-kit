import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, readJson } from '../../../lib/common.mjs';

export function verifyJianyingOutput(outDir) {
  for (const file of ['report.json', 'report.html', 'run.json']) {
    const p = path.join(outDir, file);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing expected output: ${p}`);
    }
  }
  const report = readJson(path.join(outDir, 'report.json'));
  if (!report.inspection || typeof report.inspection.issueCount !== 'number') {
    throw new Error('Malformed jianying report.json');
  }
  const patchedPath = path.join(outDir, 'patched', 'draft_content.json');
  if (fs.existsSync(patchedPath)) {
    readJson(patchedPath);
  }
  return {
    ok: true,
    issueCount: report.inspection.issueCount,
    afterCount: report.patchSummary?.afterCount ?? report.inspection.issueCount
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(String(flags.out || './jianying-out'));
  console.log(JSON.stringify(verifyJianyingOutput(outDir), null, 2));
}
