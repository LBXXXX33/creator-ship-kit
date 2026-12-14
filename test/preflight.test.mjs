import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createSamplePng } from '../lib/common.mjs';
import { readImageSize } from '../lib/image-meta.mjs';
import { auditSrt, parseSrt } from '../lib/srt.mjs';
import { runPreflight } from '../skills/publish-preflight-cn/scripts/run.mjs';

test('publish-preflight-cn detects compliance, AI disclosure, SRT, and cover issues', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csk-preflight-'));
  const coverPath = path.join(tmpDir, 'cover.png');
  createSamplePng(coverPath, 1600, 900);

  const imgMeta = readImageSize(coverPath);
  assert.equal(imgMeta.width, 1600);
  assert.equal(imgMeta.height, 900);

  const srtText = `1
00:00:00,000 --> 00:00:02,000
这是一句超过十六个字而且非常长的测试字幕

2
00:00:01,500 --> 00:00:02,100
时间码重叠且语速过快`;

  const entries = parseSrt(srtText);
  assert.equal(entries.length, 2);
  const srtIssues = auditSrt(entries);
  assert.ok(srtIssues.some((i) => i.code === 'SRT_OVERLAP'));
  assert.ok(srtIssues.some((i) => i.code === 'SRT_LINE_TOO_LONG'));

  const report = runPreflight({
    platform: 'xiaohongshu',
    title: '全网最好用的AI神器！绝对100%有效',
    text: '今天分享一个工作流，赋能你的闭环，想要模板可以加微。',
    hashtags: ['#AI'],
    hotKeywords: ['AI工作流'],
    aiGenerated: true,
    srtText,
    coverPath
  });

  assert.equal(report.verdict, 'BLOCK');
  assert.ok(report.issues.some((i) => i.code === 'AI_DISCLOSURE_MISSING'));
  assert.ok(report.issues.some((i) => i.code === 'XHS_AD_LAW_EXTREME'));
  assert.ok(report.issues.some((i) => i.code === 'XHS_OFF_PLATFORM_REDIRECT'));
  assert.ok(report.issues.some((i) => i.code === 'COVER_RATIO_MISMATCH'));
  assert.ok(report.diffs.length > 0);
});

test('publish-preflight-cn blocks verified Xiaohongshu OCR/copy redirect phrases', () => {
  const report = runPreflight({
    platform: 'xiaohongshu',
    title: '距圣诞12天3D星空圣诞树',
    text: '发名字+照片 我帮你做好，生成微信直开专属链接。',
    hashtags: ['#圣诞树', '#3D粒子', '#氛围感'],
    aiGenerated: false
  });
  assert.equal(report.verdict, 'BLOCK');
  assert.ok(report.issues.some((i) => i.code === 'XHS_OFF_PLATFORM_REDIRECT'));
});
