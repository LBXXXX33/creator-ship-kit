import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  inspectDraft,
  loadReadableDraft,
  patchDraft
} from '../skills/jianying-draft-doctor/scripts/run.mjs';

test('jianying-draft-doctor inspects and safely patches readable draft', () => {
  const draftDir = path.resolve('skills/jianying-draft-doctor/examples/demo-draft');
  const draft = loadReadableDraft(path.join(draftDir, 'draft_content.json'));

  const before = inspectDraft(draft, draftDir);
  assert.ok(before.issues.some((i) => i.code === 'MISSING_MATERIAL'));
  assert.ok(before.issues.some((i) => i.code === 'TRACK_OVERLAP'));
  assert.ok(before.issues.some((i) => i.code === 'AUDIO_CLIPPING_RISK'));
  assert.ok(before.issues.some((i) => i.code === 'SUBTITLE_OUT_OF_BOUNDS'));
  assert.ok(before.issues.some((i) => i.code === 'SUBTITLE_TOO_LONG'));

  const { patched, diffs } = patchDraft(draft);
  assert.ok(diffs.length >= 4);

  const after = inspectDraft(patched, draftDir);
  assert.ok(after.issueCount < before.issueCount);
  assert.equal(after.issues.filter((i) => i.autoFixable).length, 0);
});

test('jianying-draft-doctor rejects encrypted/non-JSON draft', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csk-jy-'));
  const encPath = path.join(tmpDir, 'draft_content.json');
  fs.writeFileSync(encPath, 'ENCRYPTED_BINARY_HEADER_XYZ', 'utf8');

  assert.throws(() => loadReadableDraft(encPath), /Encrypted or binary draft detected/);
});
