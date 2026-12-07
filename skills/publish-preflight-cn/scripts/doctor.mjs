import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, readJson } from '../../../lib/common.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, '..');

export function runDoctor() {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const ruleFiles = ['douyin.json', 'xiaohongshu.json'];
  const rulesStatus = {};
  let ok = nodeMajor >= 20;

  for (const file of ruleFiles) {
    const p = path.join(skillRoot, 'rules', file);
    if (!fs.existsSync(p)) {
      rulesStatus[file] = { ok: false, error: 'Missing rule file' };
      ok = false;
      continue;
    }
    try {
      const data = readJson(p);
      rulesStatus[file] = {
        ok: Array.isArray(data.rules) && data.rules.length > 0,
        ruleCount: data.rules?.length ?? 0
      };
    } catch (err) {
      rulesStatus[file] = { ok: false, error: err.message };
      ok = false;
    }
  }

  return {
    skill: 'publish-preflight-cn',
    ok,
    nodeVersion: process.versions.node,
    rules: rulesStatus
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const res = runDoctor();
  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`[publish-preflight-cn] ok=${res.ok} node=${res.nodeVersion}`);
    for (const [k, v] of Object.entries(res.rules)) {
      console.log(`  - ${k}: ${v.ok ? `OK (${v.ruleCount} rules)` : `FAIL (${v.error})`}`);
    }
  }
  process.exit(res.ok ? 0 : 1);
}
