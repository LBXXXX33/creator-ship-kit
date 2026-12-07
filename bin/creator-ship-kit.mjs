#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../lib/common.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function runScript(relPath, args = []) {
  const full = path.join(rootDir, relPath);
  execFileSync(process.execPath, [full, ...args], { stdio: 'inherit' });
}

const [, , cmd, ...rest] = process.argv;

switch (cmd) {
  case 'doctor': {
    runScript('skills/publish-preflight-cn/scripts/doctor.mjs', rest);
    runScript('skills/jianying-draft-doctor/scripts/doctor.mjs', rest);
    runScript('skills/social-delivery-matrix/scripts/doctor.mjs', rest);
    break;
  }
  case 'preflight':
    runScript('skills/publish-preflight-cn/scripts/run.mjs', rest);
    break;
  case 'jianying':
    runScript('skills/jianying-draft-doctor/scripts/run.mjs', rest);
    break;
  case 'matrix':
    runScript('skills/social-delivery-matrix/scripts/run.mjs', rest);
    break;
  case 'demo': {
    const { flags } = parseArgs(rest);
    const outBase = path.resolve(String(flags.out || path.join(rootDir, 'demo-output')));
    const preflightOut = path.join(outBase, 'preflight');
    const jianyingOut = path.join(outBase, 'jianying');
    const matrixOut = path.join(outBase, 'matrix');

    runScript('skills/publish-preflight-cn/scripts/run.mjs', [
      '--input',
      path.join(rootDir, 'skills/publish-preflight-cn/examples/demo-input/input.json'),
      '--out',
      preflightOut
    ]);
    runScript('skills/publish-preflight-cn/scripts/verify.mjs', ['--out', preflightOut]);

    runScript('skills/jianying-draft-doctor/scripts/run.mjs', [
      '--draft',
      path.join(rootDir, 'skills/jianying-draft-doctor/examples/demo-draft'),
      '--out',
      jianyingOut,
      '--patch'
    ]);
    runScript('skills/jianying-draft-doctor/scripts/verify.mjs', ['--out', jianyingOut]);

    runScript('skills/social-delivery-matrix/scripts/run.mjs', [
      '--manifest',
      path.join(rootDir, 'skills/social-delivery-matrix/examples/demo-manifest/manifest.json'),
      '--out',
      matrixOut
    ]);
    runScript('skills/social-delivery-matrix/scripts/verify.mjs', ['--out', matrixOut]);

    console.log('\nDemo reports ready:');
    console.log(`- Preflight: ${path.join(preflightOut, 'report.html')}`);
    console.log(`- JianYing:  ${path.join(jianyingOut, 'report.html')}`);
    console.log(`- Matrix:    ${path.join(matrixOut, 'matrix-preview.html')}`);
    break;
  }
  default:
    console.log(`creator-ship-kit CLI

Usage:
  creator-ship-kit doctor [--json]
  creator-ship-kit preflight --input <input.json> --out <dir>
  creator-ship-kit jianying --draft <dir> --out <dir> [--patch] [--dry-run]
  creator-ship-kit matrix --manifest <manifest.json> --out <dir> [--execute]
  creator-ship-kit demo [--out <dir>]`);
    process.exit(cmd ? 1 : 0);
}
