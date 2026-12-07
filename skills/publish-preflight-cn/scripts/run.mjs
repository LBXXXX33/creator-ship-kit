import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureDir,
  escapeHtml,
  hashFile,
  parseArgs,
  readJson,
  sha256,
  writeJson,
  writeRunManifest
} from '../../../lib/common.mjs';
import { renderHtmlPage } from '../../../lib/html-shell.mjs';
import { readImageSize } from '../../../lib/image-meta.mjs';
import { auditSrt, parseSrt } from '../../../lib/srt.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, '..');

function scanRules(text, field, ruleSet, issues, diffs) {
  let rewritten = text;
  for (const rule of ruleSet.rules) {
    for (const pattern of rule.patterns) {
      const idx = text.toLowerCase().indexOf(pattern.toLowerCase());
      if (idx !== -1) {
        const start = Math.max(0, idx - 12);
        const end = Math.min(text.length, idx + pattern.length + 12);
        const snippet = text.slice(start, end);
        const replacement = rule.replacements?.[pattern] ?? null;
        issues.push({
          code: rule.id,
          category: rule.category,
          severity: rule.severity,
          field,
          match: pattern,
          snippet,
          reason: rule.reason,
          suggestion: rule.suggestion,
          replacement
        });
        if (replacement !== null) {
          const re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          if (re.test(rewritten)) {
            rewritten = rewritten.replace(re, replacement);
            diffs.push({ field, from: pattern, to: replacement, ruleId: rule.id });
          }
        }
      }
    }
  }
  return rewritten;
}

export function runPreflight(options) {
  const platform = (options.platform || 'xiaohongshu').toLowerCase();
  const rulePath = path.join(skillRoot, 'rules', `${platform}.json`);
  if (!fs.existsSync(rulePath)) {
    throw new Error(`Unsupported platform "${platform}". Expected douyin or xiaohongshu.`);
  }
  const ruleSet = readJson(rulePath);

  const title = String(options.title || '');
  const body = String(options.text || '');
  const hashtags = Array.isArray(options.hashtags) ? options.hashtags : [];
  const hotKeywords = Array.isArray(options.hotKeywords) ? options.hotKeywords : [];
  const aiGenerated = Boolean(options.aiGenerated);
  const issues = [];
  const diffs = [];

  const titleLen = [...title.trim()].length;
  if (titleLen === 0) {
    issues.push({
      code: 'TITLE_MISSING',
      category: 'platform_spec',
      severity: 'error',
      field: 'title',
      reason: '缺少标题，无法完成平台发布检查。',
      suggestion: `补充不超过 ${ruleSet.titleMaxChars} 字的标题。`
    });
  } else if (titleLen > ruleSet.titleMaxChars) {
    issues.push({
      code: 'TITLE_TOO_LONG',
      category: 'platform_spec',
      severity: 'warn',
      field: 'title',
      reason: `标题共 ${titleLen} 字，超出 ${ruleSet.displayName} 建议上限（${ruleSet.titleMaxChars} 字），移动端易被截断。`,
      suggestion: `精简至 ${ruleSet.titleMaxChars} 字以内，把核心关键词放在前 12 字。`
    });
  }

  const bodyLen = [...body.trim()].length;
  const [minBody, maxBody] = ruleSet.bodyRecommendedRange;
  if (bodyLen < minBody) {
    issues.push({
      code: 'BODY_TOO_SHORT',
      category: 'platform_spec',
      severity: 'info',
      field: 'body',
      reason: `正文共 ${bodyLen} 字，低于常见推荐区间 (${minBody}-${maxBody} 字)。`,
      suggestion: '可补充 1-2 条具体场景或操作步骤，提升收藏/完播意愿。'
    });
  } else if (bodyLen > maxBody) {
    issues.push({
      code: 'BODY_TOO_LONG',
      category: 'platform_spec',
      severity: 'info',
      field: 'body',
      reason: `正文共 ${bodyLen} 字，超过常见推荐区间 (${minBody}-${maxBody} 字)。`,
      suggestion: '拆成短段落或精简冗余过渡句。'
    });
  }

  const [minTags, maxTags] = ruleSet.hashtagCountRange;
  if (hashtags.length < minTags || hashtags.length > maxTags) {
    issues.push({
      code: 'HASHTAG_COUNT',
      category: 'platform_spec',
      severity: 'warn',
      field: 'hashtags',
      reason: `当前话题数 ${hashtags.length} 个，建议控制在 ${minTags}-${maxTags} 个。`,
      suggestion: '保留 1-2 个大类词 + 2-3 个精准长尾词。'
    });
  }

  for (const kw of hotKeywords) {
    const inTitle = title.includes(kw);
    const inBody = body.includes(kw);
    const inTags = hashtags.some((t) => t.includes(kw));
    if (!inTitle || !inBody || !inTags) {
      issues.push({
        code: 'KEYWORD_ALIGNMENT_GAP',
        category: 'seo',
        severity: 'info',
        field: 'keywords',
        match: kw,
        reason: `核心热词 "${kw}" 未同时覆盖标题(${inTitle ? '✓' : '✗'})、正文(${inBody ? '✓' : '✗'})、话题(${inTags ? '✓' : '✗'})。`,
        suggestion: `建议让 "${kw}" 自然出现在标题、正文首段和话题中。`
      });
    }
  }

  const suggestedTitle = scanRules(title, 'title', ruleSet, issues, diffs);
  let suggestedBody = scanRules(body, 'body', ruleSet, issues, diffs);

  // AI Disclosure check
  const combined = `${title}\n${body}`;
  const hasDisclosure = ruleSet.aiDisclosureKeywords.some((k) => combined.includes(k));
  if (aiGenerated && !hasDisclosure) {
    issues.push({
      code: 'AI_DISCLOSURE_MISSING',
      category: 'compliance',
      severity: 'error',
      field: 'body',
      reason: '内容标记为 AI 生成/辅助，但正文未见 AI 标识声明，存在平台限流或补标风险。',
      suggestion: '发布时勾选平台“AI 生成内容”声明，并在文末补充“注：部分画面/文案由 AI 辅助生成”。'
    });
    suggestedBody = `${suggestedBody.trim()}\n\n注：部分内容由 AI 辅助生成，请结合自身情况参考。`;
  }

  // Optional SRT audit
  let srtSummary = null;
  if (options.srtText) {
    const entries = parseSrt(options.srtText);
    const srtIssues = auditSrt(entries);
    srtSummary = { cueCount: entries.length, issueCount: srtIssues.length };
    for (const si of srtIssues) {
      issues.push({
        code: si.code,
        category: 'srt',
        severity: si.severity,
        field: `srt#${si.index}`,
        reason: si.message,
        suggestion: si.suggestion
      });
    }
    scanRules(entries.map((e) => e.text).join('\n'), 'srt', ruleSet, issues, diffs);
  }

  // Optional cover image audit
  let coverMeta = null;
  if (options.coverPath && fs.existsSync(options.coverPath)) {
    coverMeta = readImageSize(options.coverPath);
    const matchedRatio = ruleSet.coverRatios.some(
      (r) => Math.abs(coverMeta.aspectRatio - r.ratio) <= r.tolerance
    );
    if (!matchedRatio) {
      const expected = ruleSet.coverRatios.map((r) => r.label).join(' 或 ');
      issues.push({
        code: 'COVER_RATIO_MISMATCH',
        category: 'visual',
        severity: 'warn',
        field: 'cover',
        reason: `封面尺寸 ${coverMeta.width}x${coverMeta.height} (比例 ${coverMeta.aspectRatio}) 不符合 ${ruleSet.displayName} 推荐比例 (${expected})。`,
        suggestion: `使用 social-delivery-matrix 裁切为 ${expected}，避免首图被平台强行裁切。`
      });
    }
    if (coverMeta.width < ruleSet.minCoverWidth) {
      issues.push({
        code: 'COVER_LOW_RES',
        category: 'visual',
        severity: 'warn',
        field: 'cover',
        reason: `封面宽度 ${coverMeta.width}px 低于建议最小宽度 ${ruleSet.minCoverWidth}px，移动端易模糊。`,
        suggestion: `导出宽度 >= ${ruleSet.minCoverWidth}px 的高清封面。`
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const penalty = errorCount * 20 + warnCount * 8 + infoCount * 2;
  const score = Math.max(0, 100 - penalty);
  const verdict = errorCount > 0 ? 'BLOCK' : warnCount > 0 ? 'WARN' : 'PASS';

  return {
    platform,
    displayName: ruleSet.displayName,
    verdict,
    score,
    counts: { error: errorCount, warn: warnCount, info: infoCount, total: issues.length },
    issues,
    diffs,
    suggestedCopy: {
      title: suggestedTitle,
      body: suggestedBody,
      hashtags
    },
    srtSummary,
    coverMeta
  };
}

function buildHtmlReport(report, original) {
  const badgeClass = report.verdict === 'PASS' ? 'ok' : report.verdict === 'WARN' ? 'warn' : 'err';
  const badge = `<span class="badge ${badgeClass}">${report.verdict} · 分数 ${report.score}/100</span>`;

  const issueRows = report.issues.length
    ? report.issues
        .map(
          (i) => `<div style="padding:10px 0;border-bottom:1px solid var(--border)">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:4px">
          <span class="pill ${i.severity}">${escapeHtml(i.severity)}</span>
          <strong>${escapeHtml(i.code)}</strong>
          <span style="color:var(--muted);font-size:12px">[${escapeHtml(i.field)}]</span>
        </div>
        <div style="font-size:13px">${escapeHtml(i.reason)}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:3px">建议：${escapeHtml(i.suggestion)}</div>
      </div>`
        )
        .join('')
    : '<p style="color:var(--ok)">未发现风险项，可直接进入发布流程。</p>';

  const body = `
    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="card"><div class="kpi-label">平台</div><div class="kpi-val" style="font-size:18px">${escapeHtml(report.displayName)}</div></div>
      <div class="card"><div class="kpi-label">阻断项 (Error)</div><div class="kpi-val" style="color:var(--err)">${report.counts.error}</div></div>
      <div class="card"><div class="kpi-label">警告项 (Warn)</div><div class="kpi-val" style="color:var(--warn)">${report.counts.warn}</div></div>
      <div class="card"><div class="kpi-label">自动替换建议</div><div class="kpi-val" style="color:var(--accent)">${report.diffs.length}</div></div>
    </div>
    <div class="grid grid-2" style="margin-bottom:16px">
      <div class="card">
        <h3>原文 (Before)</h3>
        <pre>${escapeHtml(original.title)}\n\n${escapeHtml(original.text)}</pre>
      </div>
      <div class="card">
        <h3>安全改写建议 (After)</h3>
        <pre>${escapeHtml(report.suggestedCopy.title)}\n\n${escapeHtml(report.suggestedCopy.body)}</pre>
      </div>
    </div>
    <div class="card">
      <h3>逐条诊断清单 (${report.counts.total})</h3>
      ${issueRows}
    </div>
  `;

  return renderHtmlPage({
    title: `Publish Preflight Report — ${report.displayName}`,
    subtitle: '本地合规与交付预检报告（不联网、不自动发布）',
    badge,
    body
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { flags } = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(String(flags.out || './preflight-out'));
  ensureDir(outDir);

  let inputData = {};
  const inputHashes = {};
  if (flags.input) {
    const inputPath = path.resolve(String(flags.input));
    inputData = readJson(inputPath);
    inputHashes.input = hashFile(inputPath);
  }

  const baseDir = flags.input ? path.dirname(path.resolve(String(flags.input))) : process.cwd();
  const srtPath = flags.srt ? path.resolve(String(flags.srt)) : inputData.srt ? path.resolve(baseDir, inputData.srt) : null;
  const coverPath = flags.cover ? path.resolve(String(flags.cover)) : inputData.cover ? path.resolve(baseDir, inputData.cover) : null;

  let srtText = '';
  if (srtPath && fs.existsSync(srtPath)) {
    srtText = fs.readFileSync(srtPath, 'utf8');
    inputHashes.srt = sha256(srtText);
  }
  if (coverPath && fs.existsSync(coverPath)) {
    inputHashes.cover = hashFile(coverPath);
  }

  const options = {
    platform: flags.platform || inputData.platform || 'xiaohongshu',
    title: flags.title ?? inputData.title ?? '',
    text: flags.text ?? inputData.text ?? '',
    hashtags: inputData.hashtags || [],
    hotKeywords: inputData.hotKeywords || [],
    aiGenerated: flags['ai-generated'] !== undefined ? Boolean(flags['ai-generated']) : Boolean(inputData.aiGenerated),
    srtText,
    coverPath
  };

  const report = runPreflight(options);
  const reportJsonPath = path.join(outDir, 'report.json');
  const reportHtmlPath = path.join(outDir, 'report.html');

  writeJson(reportJsonPath, report);
  fs.writeFileSync(reportHtmlPath, buildHtmlReport(report, options), 'utf8');

  const runJsonPath = writeRunManifest(outDir, {
    tool: 'publish-preflight-cn',
    inputHashes,
    summary: { verdict: report.verdict, score: report.score, counts: report.counts },
    outputs: [reportJsonPath, reportHtmlPath]
  });

  console.log(JSON.stringify({ ok: true, verdict: report.verdict, score: report.score, outDir, runJsonPath }, null, 2));
}
