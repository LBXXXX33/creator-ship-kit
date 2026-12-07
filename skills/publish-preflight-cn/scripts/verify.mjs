import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, readJson } from '../../../lib/common.mjs';

export function verifyPreflightOutput(outDir) {
  const required = ['report.json', 'report.html', 'run.json'];
  for (const file of required) {
    const p = path.join(outDir, file);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing expected output: ${p}`);
    }
  }
  const report = readJson(path.join(outDir, 'report.json'));
  if (!['PASS', 'WARN', 'BLOCK'].includes(report.verdict)) {
    throw new Error(`Invalid verdict in report.json: ${report.verdict}`);
  }
  if (typeof report.score !== 'number' || !Array.isArray(report.issues)) {
    throw new Error('Malformed report.json schema');
  }
  return { ok: true, verdict: report.verdict, score: report.score, issueCount: report.issues.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(String(flags.out || './preflight-out'));
  const res = verifyPreflightOutput(outDir);
  console.log(JSON.stringify(res, null, 2));
}
