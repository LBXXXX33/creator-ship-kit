import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { readJson } from '../lib/common.mjs';
import { buildMatrixPlan, computeCropGeometry } from '../skills/social-delivery-matrix/scripts/run.mjs';

test('social-delivery-matrix computes exact crop geometry and delivery plan', () => {
  const geom = computeCropGeometry(1920, 1080, 1080, 1920);
  assert.equal(geom.cropH, 1080);
  assert.equal(geom.cropW, 608);
  assert.equal(geom.x, 656);
  assert.equal(geom.y, 0);

  const manifestDir = path.resolve('skills/social-delivery-matrix/examples/demo-manifest');
  const manifest = readJson(path.join(manifestDir, 'manifest.json'));
  const plan = buildMatrixPlan(manifest, manifestDir);

  assert.equal(plan.sourceSize.width, 1920);
  assert.equal(plan.sourceSize.height, 1080);
  assert.equal(plan.items.length, 5);
  assert.ok(plan.items.every((i) => i.ffmpegCmd.includes('ffmpeg')));
});
