---
name: jianying-draft-doctor
description: Diagnostic and safe incremental patcher for readable (unencrypted) JianYing / CapCut draft_content.json files. Use this skill whenever a creator needs to inspect a JianYing draft for missing media, overlapping track segments, out-of-bounds subtitles, overly long subtitle lines, or audio clipping, and generate a visual timeline HTML report with backup-first incremental patches.
---

# jianying-draft-doctor

Inspect readable `draft_content.json` files, visualize timeline issues in HTML, and apply safe, minimal JSON patches with automatic backup.

## What It Checks

- `MISSING_MATERIAL`: Local video/audio paths that no longer exist on disk (manual relink required).
- `TRACK_OVERLAP`: Overlapping segments on the same track.
- `SUBTITLE_OUT_OF_BOUNDS`: Text `transform.y` outside `[-0.78, 0.78]` (collides with mobile top/bottom UI).
- `SUBTITLE_TOO_LONG`: Single subtitle lines exceeding 16 characters.
- `AUDIO_CLIPPING_RISK`: Segment `volume > 1.5`.
- `ZERO_OR_NEGATIVE_DURATION`: Broken segments with `duration <= 0`.

## Workflow

1. Doctor check:
   ```bash
   node skills/jianying-draft-doctor/scripts/doctor.mjs --json
   ```
2. Inspect & preview patch (`--dry-run`):
   ```bash
   node skills/jianying-draft-doctor/scripts/run.mjs --draft path/to/draft_dir --out ./jianying-out --patch --dry-run
   ```
3. Apply safe incremental patch (creates `backup/draft_content.json` and `patched/draft_content.json`):
   ```bash
   node skills/jianying-draft-doctor/scripts/run.mjs --draft path/to/draft_dir --out ./jianying-out --patch
   ```
4. Verify:
   ```bash
   node skills/jianying-draft-doctor/scripts/verify.mjs --out ./jianying-out
   ```

## Boundaries

- Supports **readable unencrypted JSON drafts only**. Never attempts to decrypt or bypass proprietary draft encryption.
- Never overwrites the original `draft_content.json` in place.
