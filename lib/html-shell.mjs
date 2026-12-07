import { escapeHtml } from './common.mjs';

export function renderHtmlPage({ title, subtitle = '', badge = '', styles = '', body = '', script = '' }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --bg: #0b0d12;
      --panel: #131722;
      --panel-2: #191f2e;
      --border: #262e42;
      --text: #e6ebf5;
      --muted: #93a0b8;
      --accent: #5b8cff;
      --ok: #22c55e;
      --warn: #f59e0b;
      --err: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      line-height: 1.55;
    }
    .container { max-width: 1180px; margin: 0 auto; }
    .header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 22px;
    }
    .header h1 { margin: 0; font-size: 22px; letter-spacing: -0.01em; }
    .subtitle { color: var(--muted); font-size: 13px; margin-top: 4px; }
    .badge {
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--panel-2);
    }
    .badge.ok { color: var(--ok); border-color: rgba(34,197,94,0.4); }
    .badge.warn { color: var(--warn); border-color: rgba(245,158,11,0.4); }
    .badge.err { color: var(--err); border-color: rgba(239,68,68,0.4); }
    .grid { display: grid; gap: 16px; }
    .grid-2 { grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
    .grid-4 { grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
    }
    .card h2, .card h3 { margin: 0 0 10px 0; font-size: 15px; }
    .kpi-val { font-size: 26px; font-weight: 700; }
    .kpi-label { font-size: 12px; color: var(--muted); }
    .pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
    }
    .pill.error { background: rgba(239,68,68,0.16); color: #fca5a5; }
    .pill.warn { background: rgba(245,158,11,0.16); color: #fcd34d; }
    .pill.info { background: rgba(91,140,255,0.16); color: #93c5fd; }
    .pill.ok { background: rgba(34,197,94,0.16); color: #86efac; }
    pre, code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
    }
    pre {
      background: #0d1018;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    ${styles}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>${escapeHtml(title)}</h1>
        ${subtitle ? `<div class="subtitle">${escapeHtml(subtitle)}</div>` : ''}
      </div>
      ${badge ? badge : ''}
    </div>
    ${body}
  </div>
  ${script ? `<script>${script}</script>` : ''}
</body>
</html>`;
}
