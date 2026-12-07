---
name: social-delivery-matrix
description: Multi-platform aspect-ratio crop planner, UI safe-zone previewer, and FFmpeg delivery matrix for AI creators. Use this skill whenever a creator needs to adapt one master image or video into 9:16 (Douyin), 3:4 (Xiaohongshu), 2.35:1 (WeChat), 16:9 (Bilibili), and 1:1 formats with safe-zone overlays and normalized output paths.
---

# social-delivery-matrix

Plan and render multi-platform creator deliverables from a single `manifest.json`.

## Workflow

1. Check FFmpeg availability:
   ```bash
   node skills/social-delivery-matrix/scripts/doctor.mjs --json
   ```
2. Generate delivery manifest, safe-zone HTML preview, and FFmpeg scripts:
   ```bash
   node skills/social-delivery-matrix/scripts/run.mjs --manifest path/to/manifest.json --out ./matrix-out
   ```
   Pass `--execute` to run FFmpeg transforms automatically when FFmpeg is installed.
3. Verify outputs:
   ```bash
   node skills/social-delivery-matrix/scripts/verify.mjs --out ./matrix-out
   ```

## Graceful Fallback

If `ffmpeg` is not installed locally, `social-delivery-matrix` still generates `delivery-manifest.json`, `matrix-preview.html`, `commands.sh`, and `commands.ps1` without failing.
