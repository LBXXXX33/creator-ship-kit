---
name: publish-preflight-cn
description: Pre-publish compliance, copy, SRT caption, AI-disclosure, and cover-dimension preflight checker for Douyin (抖音) and Xiaohongshu (小红书). Use this skill whenever a creator wants to check copy before posting, remove AI clichés, detect advertising-law or off-platform redirect words, verify AI-generated content labeling, or audit SRT subtitles and cover aspect ratios.
---

# publish-preflight-cn

Run deterministic, local-only preflight checks before publishing to **Douyin (抖音)** or **Xiaohongshu (小红书)**.

## What It Checks

1. **Platform Specs**: Title length (`<= 20` Xiaohongshu / `<= 30` Douyin), body length range, hashtag count, and hot-keyword alignment across title/body/tags.
2. **Compliance & Risk Words**: Advertising-law extreme words (`第一`, `绝对`, `100%有效`), off-platform redirects (`加微`, `vx`, `私信领`), exaggerated income claims, and AI clichés (`赋能`, `闭环`, `总而言之`).
3. **AI Content Disclosure**: Flags `error` if `aiGenerated: true` but no AI-generation disclosure is present.
4. **SRT Captions (Optional)**: Checks line length (`<= 16` chars), reading speed (CPS), and overlapping timecodes.
5. **Cover Image (Optional)**: Checks resolution (`>= 720px` width) and platform aspect ratio (`3:4` / `1:1` for Xiaohongshu, `9:16` / `3:4` for Douyin).

## Workflow

1. Check environment:
   ```bash
   node skills/publish-preflight-cn/scripts/doctor.mjs --json
   ```
2. Run preflight:
   ```bash
   node skills/publish-preflight-cn/scripts/run.mjs --input path/to/input.json --out ./preflight-out
   ```
   Or pass inline flags:
   ```bash
   node skills/publish-preflight-cn/scripts/run.mjs --platform douyin --title "..." --text "..." --ai-generated true --out ./preflight-out
   ```
3. Verify outputs:
   ```bash
   node skills/publish-preflight-cn/scripts/verify.mjs --out ./preflight-out
   ```

## Outputs

- `report.json`: Machine-readable verdict (`PASS` | `WARN` | `BLOCK`), score (`0-100`), issues, and `suggestedCopy`.
- `report.html`: Side-by-side Before/After rewrite view and prioritized checklist.
- `run.json`: Execution manifest with input SHA-256 hashes.

## Boundaries

- Local heuristic preflight only. It does **not** guarantee platform approval and does **not** auto-publish to any account.
