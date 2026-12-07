import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureDir,
  escapeHtml,
  hashFile,
  parseArgs,
  readJson,
  writeJson,
  writeRunManifest
} from '../../../lib/common.mjs';
import { renderHtmlPage } from '../../../lib/html-shell.mjs';
import { readImageSize } from '../../../lib/image-meta.mjs';
import { hasFfmpeg } from './doctor.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, '..');

export function computeCropGeometry(srcW, srcH, dstW, dstH) {
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;
  let cropW = srcW;
  let cropH = srcH;
  if (srcRatio > dstRatio) {
    cropW = Math.round(srcH * dstRatio);
  } else {
    cropH = Math.round(srcW / dstRatio);
  }
  const x = Math.round((srcW - cropW) / 2);
  const y = Math.round((srcH - cropH) / 2);
  return { cropW, cropH, x, y };
}

export function buildMatrixPlan(manifest, masterDir) {
  const presets = readJson(path.join(skillRoot, 'presets', 'platforms.json'));
  const slug = manifest.slug || 'creator-release';
  const masterPath = path.resolve(masterDir, manifest.master);
  const ext = path.extname(masterPath).toLowerCase();
  const isImage = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext);

  let srcW = manifest.width || 1920;
  let srcH = manifest.height || 1080;
  if (isImage && fs.existsSync(masterPath)) {
    const meta = readImageSize(masterPath);
    srcW = meta.width;
    srcH = meta.height;
  }

  const targets = Array.isArray(manifest.targets) ? manifest.targets : Object.keys(presets);
  const items = [];

  for (const key of targets) {
    const preset = presets[key];
    if (!preset) continue;
    const geom = computeCropGeometry(srcW, srcH, preset.width, preset.height);
    const outExt = isImage ? '.png' : `.${preset.ext}`;
    const relOut = path.posix.join(slug, key, `${slug}-${key}-${preset.width}x${preset.height}${outExt}`);
    const vf = `crop=${geom.cropW}:${geom.cropH}:${geom.x}:${geom.y},scale=${preset.width}:${preset.height}`;
    const ffmpegCmd = `ffmpeg -y -i "${manifest.master}" -vf "${vf}" "${relOut}"`;

    items.push({
      target: key,
      label: preset.label,
      ratioLabel: preset.ratioLabel,
      width: preset.width,
      height: preset.height,
      safeZone: preset.safeZone,
      crop: geom,
      relativeOutput: relOut,
      ffmpegCmd
    });
  }

  return {
    slug,
    master: manifest.master,
    masterPath,
    sourceSize: { width: srcW, height: srcH },
    isImage,
    items
  };
}

function buildHtmlPreview(plan, ffmpegAvailable, executed) {
  const badge = `<span class="badge ${ffmpegAvailable ? 'ok' : 'warn'}">${ffmpegAvailable ? (executed ? 'FFmpeg Executed' : 'FFmpeg Ready') : 'Plan & Preview Mode (No FFmpeg)'}</span>`;

  const cards = plan.items
    .map((item) => {
      const scaleW = 190;
      const scaleH = Math.round((item.height / item.width) * scaleW);
      const sz = item.safeZone;
      return `<div class="card" style="display:flex;flex-direction:column;align-items:center">
        <div style="font-weight:600;font-size:14px;margin-bottom:4px">${escapeHtml(item.label)}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:10px">${item.width}x${item.height} · ${escapeHtml(item.ratioLabel)}</div>
        <div class="preview-box" style="position:relative;width:${scaleW}px;height:${scaleH}px;background:linear-gradient(135deg,#1e293b,#334155);border:1px solid var(--border);border-radius:8px;overflow:hidden">
          <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:#cbd5e1;text-align:center;padding:8px">
            Crop ${item.crop.cropW}x${item.crop.cropH}
          </div>
          <div class="danger-zone" style="position:absolute;top:0;left:0;right:0;height:${sz.topPct}%;background:rgba(239,68,68,0.28);border-bottom:1px dashed #ef4444"></div>
          <div class="danger-zone" style="position:absolute;bottom:0;left:0;right:0;height:${sz.bottomPct}%;background:rgba(239,68,68,0.28);border-top:1px dashed #ef4444"></div>
          <div class="danger-zone" style="position:absolute;top:${sz.topPct}%;bottom:${sz.bottomPct}%;right:0;width:${sz.rightPct}%;background:rgba(239,68,68,0.22);border-left:1px dashed #ef4444"></div>
        </div>
        <code style="margin-top:10px;font-size:11px;color:var(--muted);word-break:break-all">${escapeHtml(item.relativeOutput)}</code>
      </div>`;
    })
    .join('');

  const cmds = plan.items.map((i) => i.ffmpegCmd).join('\n');

  return renderHtmlPage({
    title: `Social Delivery Matrix — ${plan.slug}`,
    subtitle: `源素材 ${plan.sourceSize.width}x${plan.sourceSize.height} · 红色区域为平台 UI 遮挡危险区`,
    badge,
    body: `
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr));margin-bottom:16px">
        ${cards}
      </div>
      <div class="card">
        <h3>FFmpeg 批量交付命令</h3>
        <pre>${escapeHtml(cmds)}</pre>
      </div>
    `
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  if (!flags.manifest) {
    console.error('Usage: node run.mjs --manifest <manifest.json> --out <dir> [--execute]');
    process.exit(1);
  }
  const manifestPath = path.resolve(String(flags.manifest));
  const manifestDir = path.dirname(manifestPath);
  const outDir = path.resolve(String(flags.out || './matrix-out'));
  ensureDir(outDir);

  const manifest = readJson(manifestPath);
  const plan = buildMatrixPlan(manifest, manifestDir);
  const ffmpegAvailable = hasFfmpeg();
  let executed = false;

  if (flags.execute && ffmpegAvailable && fs.existsSync(plan.masterPath)) {
    for (const item of plan.items) {
      const targetOut = path.join(outDir, item.relativeOutput);
      ensureDir(path.dirname(targetOut));
      const vf = `crop=${item.crop.cropW}:${item.crop.cropH}:${item.crop.x}:${item.crop.y},scale=${item.width}:${item.height}`;
      execFileSync('ffmpeg', ['-y', '-i', plan.masterPath, '-vf', vf, targetOut], { stdio: 'ignore' });
    }
    executed = true;
  }

  const deliveryPath = path.join(outDir, 'delivery-manifest.json');
  const previewPath = path.join(outDir, 'matrix-preview.html');
  const shPath = path.join(outDir, 'commands.sh');
  const ps1Path = path.join(outDir, 'commands.ps1');

  writeJson(deliveryPath, { ...plan, ffmpegAvailable, executed });
  fs.writeFileSync(previewPath, buildHtmlPreview(plan, ffmpegAvailable, executed), 'utf8');
  fs.writeFileSync(shPath, '#!/usr/bin/env bash\n' + plan.items.map((i) => i.ffmpegCmd).join('\n') + '\n', 'utf8');
  fs.writeFileSync(ps1Path, plan.items.map((i) => i.ffmpegCmd).join('\n') + '\n', 'utf8');

  const inputHashes = { manifest: hashFile(manifestPath) };
  if (fs.existsSync(plan.masterPath)) inputHashes.master = hashFile(plan.masterPath);

  const runJsonPath = writeRunManifest(outDir, {
    tool: 'social-delivery-matrix',
    inputHashes,
    summary: { targetCount: plan.items.length, ffmpegAvailable, executed },
    outputs: [deliveryPath, previewPath, shPath, ps1Path]
  });

  console.log(JSON.stringify({ ok: true, outDir, runJsonPath, targetCount: plan.items.length, ffmpegAvailable, executed }, null, 2));
}
