import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, readJson } from '../../../lib/common.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, '..');

export function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export function runDoctor() {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const presetsPath = path.join(skillRoot, 'presets', 'platforms.json');
  let presetsOk = false;
  let presetCount = 0;
  if (fs.existsSync(presetsPath)) {
    const p = readJson(presetsPath);
    presetCount = Object.keys(p).length;
    presetsOk = presetCount > 0;
  }
  const ffmpegAvailable = hasFfmpeg();
  return {
    skill: 'social-delivery-matrix',
    ok: nodeMajor >= 20 && presetsOk,
    nodeVersion: process.versions.node,
    presetCount,
    ffmpegAvailable,
    mode: ffmpegAvailable ? 'full' : 'plan-and-preview'
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const res = runDoctor();
  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`[social-delivery-matrix] ok=${res.ok} mode=${res.mode} ffmpeg=${res.ffmpegAvailable} presets=${res.presetCount}`);
  }
  process.exit(res.ok ? 0 : 1);
}
