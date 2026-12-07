function timeToMs(ts) {
  const m = ts.trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!m) return null;
  const [, hh, mm, ss, ms] = m;
  return (
    Number(hh) * 3600000 +
    Number(mm) * 60000 +
    Number(ss) * 1000 +
    Number(ms)
  );
}

export function parseSrt(text) {
  const normalized = String(text ?? '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized.split(/\n{2,}/);
  const entries = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    if (lines.length < 2) continue;
    let timeLineIdx = 0;
    let index = entries.length + 1;
    if (/^\d+$/.test(lines[0].trim())) {
      index = Number(lines[0].trim());
      timeLineIdx = 1;
    }
    const timeLine = lines[timeLineIdx] || '';
    const tm = timeLine.match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if (!tm) continue;
    const startMs = timeToMs(tm[1]);
    const endMs = timeToMs(tm[2]);
    const captionLines = lines.slice(timeLineIdx + 1).filter((l) => l.length > 0);
    const captionText = captionLines.join('\n');
    entries.push({
      index,
      startMs,
      endMs,
      durationMs: endMs - startMs,
      text: captionText,
      lines: captionLines
    });
  }
  return entries;
}

export function auditSrt(entries, opts = {}) {
  const maxCharsPerLine = opts.maxCharsPerLine ?? 16;
  const warnCps = opts.warnCps ?? 6.5;
  const errorCps = opts.errorCps ?? 8.5;
  const maxGapMs = opts.maxGapMs ?? 5000;
  const issues = [];

  for (let i = 0; i < entries.length; i++) {
    const cur = entries[i];
    if (cur.durationMs <= 0) {
      issues.push({
        code: 'SRT_ZERO_OR_NEGATIVE_DURATION',
        severity: 'error',
        index: cur.index,
        message: `Cue #${cur.index} has non-positive duration (${cur.durationMs}ms).`,
        suggestion: 'Ensure end time is strictly greater than start time.'
      });
    }

    for (const line of cur.lines) {
      const charCount = [...line.trim()].length;
      if (charCount > maxCharsPerLine) {
        issues.push({
          code: 'SRT_LINE_TOO_LONG',
          severity: 'warn',
          index: cur.index,
          message: `Cue #${cur.index} line has ${charCount} chars (recommended <= ${maxCharsPerLine}): "${line}"`,
          suggestion: `Wrap into two lines of <= ${maxCharsPerLine} chars for mobile readability.`
        });
      }
    }

    const totalChars = [...cur.text.replace(/\s+/g, '')].length;
    const sec = Math.max(cur.durationMs / 1000, 0.001);
    const cps = Number((totalChars / sec).toFixed(2));
    if (cps > errorCps) {
      issues.push({
        code: 'SRT_CPS_TOO_HIGH',
        severity: 'error',
        index: cur.index,
        message: `Cue #${cur.index} reading speed is ${cps} chars/sec (> ${errorCps}).`,
        suggestion: 'Extend cue duration or trim filler words.'
      });
    } else if (cps > warnCps) {
      issues.push({
        code: 'SRT_CPS_FAST',
        severity: 'warn',
        index: cur.index,
        message: `Cue #${cur.index} reading speed is ${cps} chars/sec (> ${warnCps}).`,
        suggestion: 'Consider tightening phrasing or extending end time slightly.'
      });
    }

    if (i > 0) {
      const prev = entries[i - 1];
      if (cur.startMs < prev.endMs) {
        issues.push({
          code: 'SRT_OVERLAP',
          severity: 'error',
          index: cur.index,
          message: `Cue #${cur.index} (${cur.startMs}ms) overlaps previous cue #${prev.index} (${prev.endMs}ms).`,
          suggestion: `Shift cue #${cur.index} start to >= ${prev.endMs}ms.`
        });
      } else if (cur.startMs - prev.endMs > maxGapMs) {
        issues.push({
          code: 'SRT_LONG_GAP',
          severity: 'info',
          index: cur.index,
          message: `Gap of ${cur.startMs - prev.endMs}ms between cue #${prev.index} and #${cur.index}.`,
          suggestion: 'Verify whether silence/B-roll pause is intentional.'
        });
      }
    }
  }

  return issues;
}
