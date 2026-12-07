# creator-ship-kit

**Pre-publish QA, JianYing draft doctor, and multi-platform delivery matrix for AI creators.**  
Zero API keys · Zero third-party npm dependencies · Deterministic local execution · Editable outputs (`JSON`, `HTML`, `draft_content.json`).

[中文文档](./README.zh-CN.md)

---

## Why `creator-ship-kit`?

AI models are already good at generating first drafts. The real bottleneck is the **last mile before shipping**:
- Avoiding Douyin/Xiaohongshu traffic throttling from missing AI-content disclosures, ad-law extreme words, or off-platform redirects.
- Fixing broken JianYing/CapCut timelines (overlapping segments, out-of-bounds subtitles, audio clipping) without overwriting your draft.
- Adapting one master asset into `9:16`, `3:4`, `2.35:1`, `16:9`, and `1:1` with platform UI safe zones.

---

## Quick Start

### Install as Agent Skills
```bash
npx skills add LBXXXX33/creator-ship-kit
```

### Run Locally (Node.js >= 20)
```bash
git clone https://github.com/LBXXXX33/creator-ship-kit.git
cd creator-ship-kit
npm run doctor
npm test
npm run demo
```

`npm run demo` runs all three skills end-to-end and outputs visual HTML reports under `demo-output/`.

---

## Included Skills

| Skill | Purpose | Key Outputs |
|---|---|---|
| [`publish-preflight-cn`](./skills/publish-preflight-cn/SKILL.md) | Douyin & Xiaohongshu pre-publish compliance, AI-disclosure, SRT & cover audit | `report.json`, `report.html` (Before/After diff), `run.json` |
| [`jianying-draft-doctor`](./skills/jianying-draft-doctor/SKILL.md) | Readable `draft_content.json` diagnostics & backup-first incremental patching | `report.html` (timeline), `backup/`, `patched/`, `patch-diff.json` |
| [`social-delivery-matrix`](./skills/social-delivery-matrix/SKILL.md) | Multi-platform crop geometry, UI danger-zone preview, and FFmpeg batch scripts | `delivery-manifest.json`, `matrix-preview.html`, `commands.sh/.ps1` |

---

## Honest Boundaries

- **`publish-preflight-cn`** is a local heuristic preflight checker. It does not guarantee platform approval and never auto-publishes.
- **`jianying-draft-doctor`** supports **readable, unencrypted JSON drafts only**. It never attempts to decrypt or bypass proprietary draft encryption.
- **`social-delivery-matrix`** works in `plan-and-preview` mode even without FFmpeg installed, and executes transforms when `--execute` is passed with FFmpeg available.

## License

[MIT](./LICENSE)
