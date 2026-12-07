import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureDir,
  escapeHtml,
  hashFile,
  parseArgs,
  writeJson,
  writeRunManifest
} from '../../../lib/common.mjs';
import { renderHtmlPage } from '../../../lib/html-shell.mjs';

function resolveDraftFile(draftInput) {
  const resolved = path.resolve(draftInput);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Draft path does not exist: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    const candidate = path.join(resolved, 'draft_content.json');
    if (!fs.existsSync(candidate)) {
      throw new Error(`No draft_content.json found inside directory: ${resolved}`);
    }
    return candidate;
  }
  return resolved;
}

export function loadReadableDraft(draftFilePath) {
  const raw = fs.readFileSync(draftFilePath, 'utf8');
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    throw new Error(
      'Encrypted or binary draft detected. jianying-draft-doctor only supports readable unencrypted JSON drafts and never bypasses encryption.'
    );
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new Error(
      'Failed to parse draft_content.json as valid JSON. If this draft is encrypted, export/convert to a readable draft first.'
    );
  }
}

export function inspectDraft(draft, draftDir) {
  const issues = [];
  const materials = draft.materials || {};
  const textById = new Map();

  for (const t of materials.texts || []) {
    textById.set(t.id, t);
  }

  // 1. Missing materials
  for (const groupName of ['videos', 'audios']) {
    const items = materials[groupName] || [];
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const p = item.path;
      if (!p) continue;
      const abs = path.isAbsolute(p) ? p : path.resolve(draftDir, p);
      if (!fs.existsSync(abs)) {
        issues.push({
          code: 'MISSING_MATERIAL',
          severity: 'error',
          trackIndex: null,
          segmentId: item.id || `${groupName}[${idx}]`,
          startMs: 0,
          message: `Missing ${groupName} material file: ${p}`,
          suggestion: 'Relink the missing media file in JianYing or restore it to the expected path.',
          autoFixable: false
        });
      }
    }
  }

  // 2. Track & segment checks
  const tracks = Array.isArray(draft.tracks) ? draft.tracks : [];
  let maxEndUs = 0;

  for (let ti = 0; ti < tracks.length; ti++) {
    const track = tracks[ti];
    const segs = Array.isArray(track.segments) ? track.segments : [];
    const sorted = segs
      .map((s, si) => ({ seg: s, si }))
      .sort((a, b) => (a.seg.target_timerange?.start ?? 0) - (b.seg.target_timerange?.start ?? 0));

    for (let idx = 0; idx < sorted.length; idx++) {
      const { seg, si } = sorted[idx];
      const startUs = seg.target_timerange?.start ?? 0;
      const durUs = seg.target_timerange?.duration ?? 0;
      const endUs = startUs + durUs;
      if (endUs > maxEndUs) maxEndUs = endUs;

      if (durUs <= 0) {
        issues.push({
          code: 'ZERO_OR_NEGATIVE_DURATION',
          severity: 'error',
          trackIndex: ti,
          segmentIndex: si,
          segmentId: seg.id || `track${ti}-seg${si}`,
          startMs: Math.round(startUs / 1000),
          message: `Track #${ti} (${track.type}) segment ${seg.id || si} has duration ${durUs}us.`,
          suggestion: 'Remove broken segment or set a positive duration.',
          autoFixable: false
        });
      }

      if (idx > 0) {
        const prev = sorted[idx - 1].seg;
        const prevEndUs = (prev.target_timerange?.start ?? 0) + (prev.target_timerange?.duration ?? 0);
        if (startUs < prevEndUs) {
          issues.push({
            code: 'TRACK_OVERLAP',
            severity: 'error',
            trackIndex: ti,
            segmentIndex: si,
            segmentId: seg.id || `track${ti}-seg${si}`,
            startMs: Math.round(startUs / 1000),
            overlapUs: prevEndUs - startUs,
            message: `Track #${ti} (${track.type}) segment ${seg.id || si} overlaps previous segment by ${Math.round((prevEndUs - startUs) / 1000)}ms.`,
            suggestion: 'Shift segment start to previous segment end.',
            autoFixable: true
          });
        }
      }

      if (typeof seg.volume === 'number' && seg.volume > 1.5) {
        issues.push({
          code: 'AUDIO_CLIPPING_RISK',
          severity: 'warn',
          trackIndex: ti,
          segmentIndex: si,
          segmentId: seg.id || `track${ti}-seg${si}`,
          startMs: Math.round(startUs / 1000),
          message: `Track #${ti} segment ${seg.id || si} volume is ${seg.volume} (> 1.5), risking audio clipping.`,
          suggestion: 'Clamp volume to 1.0.',
          autoFixable: true
        });
      }

      const ty = seg.clip?.transform?.y;
      if (track.type === 'text' && typeof ty === 'number' && (ty < -0.78 || ty > 0.78)) {
        issues.push({
          code: 'SUBTITLE_OUT_OF_BOUNDS',
          severity: 'warn',
          trackIndex: ti,
          segmentIndex: si,
          segmentId: seg.id || `track${ti}-seg${si}`,
          startMs: Math.round(startUs / 1000),
          message: `Subtitle segment ${seg.id || si} transform.y=${ty} collides with platform top/bottom UI.`,
          suggestion: 'Clamp transform.y into [-0.65, 0.65].',
          autoFixable: true
        });
      }

      if (track.type === 'text' && seg.material_id && textById.has(seg.material_id)) {
        const textMat = textById.get(seg.material_id);
        const content = String(textMat.content || '');
        const lines = content.split('\n');
        const longLine = lines.find((l) => [...l.trim()].length > 16);
        if (longLine) {
          issues.push({
            code: 'SUBTITLE_TOO_LONG',
            severity: 'warn',
            trackIndex: ti,
            segmentIndex: si,
            segmentId: seg.id || `track${ti}-seg${si}`,
            materialId: seg.material_id,
            startMs: Math.round(startUs / 1000),
            message: `Subtitle "${longLine}" has ${[...longLine.trim()].length} chars (> 16) on a single line.`,
            suggestion: 'Wrap subtitle into <= 16 chars per line.',
            autoFixable: true
          });
        }
      }
    }
  }

  return {
    durationMs: Math.round(maxEndUs / 1000),
    trackCount: tracks.length,
    issueCount: issues.length,
    errorCount: issues.filter((i) => i.severity === 'error').length,
    warnCount: issues.filter((i) => i.severity === 'warn').length,
    issues
  };
}

export function patchDraft(draft) {
  const patched = structuredClone(draft);
  const diffs = [];

  const tracks = Array.isArray(patched.tracks) ? patched.tracks : [];
  for (let ti = 0; ti < tracks.length; ti++) {
    const track = tracks[ti];
    const segs = Array.isArray(track.segments) ? track.segments : [];
    segs.sort((a, b) => (a.target_timerange?.start ?? 0) - (b.target_timerange?.start ?? 0));

    for (let si = 0; si < segs.length; si++) {
      const seg = segs[si];
      if (si > 0) {
        const prev = segs[si - 1];
        const prevEnd = (prev.target_timerange?.start ?? 0) + (prev.target_timerange?.duration ?? 0);
        const curStart = seg.target_timerange?.start ?? 0;
        if (curStart < prevEnd) {
          diffs.push({
            path: `tracks[${ti}].segments[${si}].target_timerange.start`,
            before: curStart,
            after: prevEnd,
            reason: 'Resolve TRACK_OVERLAP'
          });
          seg.target_timerange.start = prevEnd;
        }
      }

      if (typeof seg.volume === 'number' && seg.volume > 1.5) {
        diffs.push({
          path: `tracks[${ti}].segments[${si}].volume`,
          before: seg.volume,
          after: 1.0,
          reason: 'Clamp AUDIO_CLIPPING_RISK'
        });
        seg.volume = 1.0;
      }

      if (track.type === 'text' && typeof seg.clip?.transform?.y === 'number') {
        const ty = seg.clip.transform.y;
        if (ty < -0.78 || ty > 0.78) {
          const clamped = ty < 0 ? -0.65 : 0.65;
          diffs.push({
            path: `tracks[${ti}].segments[${si}].clip.transform.y`,
            before: ty,
            after: clamped,
            reason: 'Clamp SUBTITLE_OUT_OF_BOUNDS'
          });
          seg.clip.transform.y = clamped;
        }
      }
    }
  }

  const texts = patched.materials?.texts || [];
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i];
    const content = String(t.content || '');
    const lines = content.split('\n');
    const wrapped = lines.flatMap((line) => {
      const chars = [...line.trim()];
      if (chars.length <= 16) return [line];
      const out = [];
      for (let c = 0; c < chars.length; c += 14) {
        out.push(chars.slice(c, c + 14).join(''));
      }
      return out;
    });
    const nextContent = wrapped.join('\n');
    if (nextContent !== content) {
      diffs.push({
        path: `materials.texts[${i}].content`,
        before: content,
        after: nextContent,
        reason: 'Wrap SUBTITLE_TOO_LONG'
      });
      t.content = nextContent;
    }
  }

  return { patched, diffs };
}

function buildHtmlReport(draft, inspection, patchSummary) {
  const totalMs = Math.max(inspection.durationMs, 1000);
  const tracks = Array.isArray(draft.tracks) ? draft.tracks : [];
  const badgeClass = inspection.errorCount > 0 ? 'err' : inspection.warnCount > 0 ? 'warn' : 'ok';
  const badge = `<span class="badge ${badgeClass}">问题 ${inspection.issueCount} (Error ${inspection.errorCount})</span>`;

  const trackHtml = tracks
    .map((track, ti) => {
      const segsHtml = (track.segments || [])
        .map((seg) => {
          const startPct = ((seg.target_timerange?.start ?? 0) / 1000 / totalMs) * 100;
          const widthPct = Math.max(2, ((seg.target_timerange?.duration ?? 0) / 1000 / totalMs) * 100);
          const hasIssue = inspection.issues.some((i) => i.trackIndex === ti && i.segmentId === seg.id);
          const bg = hasIssue ? 'rgba(239,68,68,0.35)' : 'rgba(91,140,255,0.28)';
          const border = hasIssue ? '#ef4444' : '#5b8cff';
          return `<div title="${escapeHtml(seg.id || '')}" style="position:absolute;left:${startPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%;top:4px;bottom:4px;background:${bg};border:1px solid ${border};border-radius:4px;font-size:11px;padding:2px 4px;overflow:hidden;white-space:nowrap">${escapeHtml(seg.id || 'seg')}</div>`;
        })
        .join('');
      return `<div style="margin-bottom:10px">
        <div style="font-size:12px;color:var(--muted);margin-bottom:4px">Track #${ti} (${escapeHtml(track.type)})</div>
        <div style="position:relative;height:30px;background:#0d1018;border:1px solid var(--border);border-radius:6px;overflow:hidden">${segsHtml}</div>
      </div>`;
    })
    .join('');

  const issueRows = inspection.issues
    .map(
      (i) => `<div style="padding:10px 0;border-bottom:1px solid var(--border)">
      <div style="display:flex;gap:8px;align-items:center">
        <span class="pill ${i.severity}">${escapeHtml(i.severity)}</span>
        <strong>${escapeHtml(i.code)}</strong>
        <span style="color:var(--muted);font-size:12px">@ ${i.startMs}ms</span>
        ${i.autoFixable ? '<span class="pill ok">auto-fixable</span>' : ''}
      </div>
      <div style="font-size:13px;margin-top:4px">${escapeHtml(i.message)}</div>
      <div style="font-size:12px;color:var(--muted)">建议：${escapeHtml(i.suggestion)}</div>
    </div>`
    )
    .join('');

  const patchCard = patchSummary
    ? `<div class="card" style="margin-bottom:16px">
        <h3>增量修复结果 (${patchSummary.dryRun ? 'Dry-Run' : 'Patched'})</h3>
        <p style="font-size:13px">修复前问题数：<strong>${patchSummary.beforeCount}</strong> → 修复后问题数：<strong style="color:var(--ok)">${patchSummary.afterCount}</strong>（共应用 ${patchSummary.diffCount} 处 JSON 变更）</p>
      </div>`
    : '';

  return renderHtmlPage({
    title: 'JianYing Draft Doctor Report',
    subtitle: `可读 JSON 草稿诊断 · 总时长 ${(totalMs / 1000).toFixed(1)}s`,
    badge,
    body: `
      ${patchCard}
      <div class="card" style="margin-bottom:16px">
        <h3>时间轴轨道视图</h3>
        ${trackHtml || '<p style="color:var(--muted)">无轨道数据</p>'}
      </div>
      <div class="card">
        <h3>诊断问题清单 (${inspection.issueCount})</h3>
        ${issueRows || '<p style="color:var(--ok)">草稿健康，未发现问题。</p>'}
      </div>
    `
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  if (!flags.draft) {
    console.error('Usage: node run.mjs --draft <dir-or-draft_content.json> --out <dir> [--patch] [--dry-run]');
    process.exit(1);
  }
  const draftFile = resolveDraftFile(String(flags.draft));
  const draftDir = path.dirname(draftFile);
  const outDir = path.resolve(String(flags.out || './jianying-out'));
  ensureDir(outDir);

  const draft = loadReadableDraft(draftFile);
  const inspection = inspectDraft(draft, draftDir);
  let patchSummary = null;
  const outputs = [];

  if (flags.patch) {
    const { patched, diffs } = patchDraft(draft);
    const afterInspection = inspectDraft(patched, draftDir);
    patchSummary = {
      dryRun: Boolean(flags['dry-run']),
      beforeCount: inspection.issueCount,
      afterCount: afterInspection.issueCount,
      diffCount: diffs.length,
      diffs
    };
    if (!flags['dry-run']) {
      const backupPath = path.join(outDir, 'backup', 'draft_content.json');
      const patchedPath = path.join(outDir, 'patched', 'draft_content.json');
      const diffPath = path.join(outDir, 'patch-diff.json');
      ensureDir(path.dirname(backupPath));
      fs.copyFileSync(draftFile, backupPath);
      writeJson(patchedPath, patched);
      writeJson(diffPath, patchSummary);
      outputs.push(backupPath, patchedPath, diffPath);
    }
  }

  const report = { draftFile, inspection, patchSummary };
  const reportJsonPath = path.join(outDir, 'report.json');
  const reportHtmlPath = path.join(outDir, 'report.html');
  writeJson(reportJsonPath, report);
  fs.writeFileSync(reportHtmlPath, buildHtmlReport(draft, inspection, patchSummary), 'utf8');
  outputs.push(reportJsonPath, reportHtmlPath);

  const runJsonPath = writeRunManifest(outDir, {
    tool: 'jianying-draft-doctor',
    inputHashes: { draft: hashFile(draftFile) },
    summary: {
      beforeCount: inspection.issueCount,
      afterCount: patchSummary?.afterCount ?? inspection.issueCount
    },
    outputs
  });

  console.log(JSON.stringify({ ok: true, outDir, runJsonPath, issueCount: inspection.issueCount, patchSummary }, null, 2));
}
