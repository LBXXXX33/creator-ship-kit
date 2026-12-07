# creator-ship-kit

**面向 AI 创作者的发布前质检、剪映草稿诊断与多平台交付套件。**  
无需 API Key · 零第三方 npm 依赖 · 本地确定性执行 · 交付可编辑产物（`JSON`、`HTML`、`draft_content.json`）。

[English README](./README.md)

---

## 为什么做 `creator-ship-kit`？

2026 年 AI 创作者真正卡住的不是“再生成一次”，而是**发布前的最后一公里**：
- 抖音 / 小红书发布前漏标 AI 生成声明、误触广告法极限词或站外导流词导致限流。
- 剪映草稿时间轴重叠、字幕撞到手机底部/顶部 UI、音频爆音、素材丢失。
- 同一套主素材要同时交付 `9:16`（抖音）、`3:4`（小红书）、`2.35:1`（公众号）、`16:9`（B站）、`1:1` 方图。

---

## 快速开始

### 作为 Agent Skill 安装
```bash
npx skills add LBXXXX33/creator-ship-kit
```

### 本地直接运行（Node.js >= 20）
```bash
git clone https://github.com/LBXXXX33/creator-ship-kit.git
cd creator-ship-kit
npm run doctor
npm test
npm run demo
```

运行 `npm run demo` 会一次性跑通全部 3 个 Skill，并在 `demo-output/` 下生成可视化 HTML 报告。

---

## 包含的 3 个 Skill

| Skill | 解决什么问题 | 核心交付物 |
|---|---|---|
| [`publish-preflight-cn`](./skills/publish-preflight-cn/SKILL.md) | 抖音/小红书发布前合规、去 AI 味、AI 标识、SRT 字幕与封面比例自检 | `report.json`、`report.html`（原文/改写对比）、`run.json` |
| [`jianying-draft-doctor`](./skills/jianying-draft-doctor/SKILL.md) | 可读剪映草稿诊断、时间轴可视化、自动备份与增量安全修复 | `report.html`（时间轴视图）、`backup/`、`patched/`、`patch-diff.json` |
| [`social-delivery-matrix`](./skills/social-delivery-matrix/SKILL.md) | 多平台裁切计算、UI 遮挡危险区预览与 FFmpeg 批量交付脚本 | `delivery-manifest.json`、`matrix-preview.html`、`commands.sh/.ps1` |

---

## 明确边界

- **`publish-preflight-cn`**：仅做本地规则预检与改写建议，不保证平台过审，也不自动发布。
- **`jianying-draft-doctor`**：仅支持**可读未加密的 JSON 草稿**，绝不触碰任何加密破解。
- **`social-delivery-matrix`**：即使本机未安装 FFmpeg，也能生成完整的裁切方案、危险区预览页和可执行命令；安装 FFmpeg 后加 `--execute` 即可直接出片。

## 开源协议

[MIT](./LICENSE)
