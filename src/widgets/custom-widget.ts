import type { WidgetDef } from "../registry";
import { isOffline } from "../data/net-gate";
import { kpiTile } from "./workspace-render";
import { THEME_LISTENER, parseBlocks, sandboxCss, type Block } from "./custom-widget-model";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/* ============================================================
   Widget Tuỳ chỉnh — người dùng dán JSON hoặc HTML khi Pie chưa có widget họ cần.
   - JSON: khai các khối dựng sẵn, Pie vẽ bằng component của mình → luôn đúng style.
   - HTML: chạy trong iframe sandbox="allow-scripts" (KHÔNG allow-same-origin) → JS không chạm
     được vault/Obsidian/cookie. Pie bơm sẵn biến màu + class mẫu để code tự theo style.
   ============================================================ */

export const CUSTOM_JSON_SAMPLE = vt("{\n  \"blocks\": [\n    { \"type\": \"stat\", \"label\": \"Doanh thu tháng\", \"value\": \"1.24B\", \"trend\": \"+12% so tháng trước\" },\n    { \"type\": \"progress\", \"label\": \"Mục tiêu quý\", \"value\": 68, \"max\": 100 },\n    { \"type\": \"list\", \"title\": \"Việc chính\", \"items\": [\"Chốt hợp đồng A\", \"Gửi báo giá B\"] },\n    { \"type\": \"table\", \"columns\": [\"Kênh\", \"Lead\"], \"rows\": [[\"Facebook\", 42], [\"Zalo\", 17]] }\n  ]\n}");

export const CUSTOM_HTML_SAMPLE = vt("<div class=\"pd-card\">\n  <div class=\"pd-muted\">Khách mới hôm nay</div>\n  <div class=\"pd-stat\" id=\"n\">0</div>\n  <button class=\"pd-btn\" onclick=\"n.textContent = +n.textContent + 1\">+1</button>\n</div>");

const s = (v: unknown) => toText(v);

function renderBlocks(el: HTMLElement, blocks: Block[]): void {
  for (const b of blocks) {
    const box = el.createDiv({ cls: "pdw-cw-b" });
    if (b.type === "stat") kpiTile(box, { label: s(b.label), value: s(b.value), trend: b.trend, accent: "accent" });
    else if (b.type === "progress") {
      const max = Number(b.max) > 0 ? Number(b.max) : 100;
      const pct = Math.max(0, Math.min(100, (Number(b.value) || 0) / max * 100));
      const head = box.createDiv({ cls: "pdw-cw-ph" });
      head.createSpan({ text: s(b.label) });
      head.createSpan({ cls: "pdw-cw-pv", text: `${Math.round(pct)}%` });
      box.createDiv({ cls: "pdw-cw-bar" }).createDiv({ cls: "pdw-cw-fill" }).style.width = `${pct}%`;
    } else if (b.type === "list") {
      if (b.title) box.createDiv({ cls: "pdw-cw-h", text: b.title });
      const ul = box.createEl("ul", { cls: "pdw-cw-ul" });
      for (const it of b.items ?? []) ul.createEl("li", { text: s(it) });
    } else if (b.type === "table") {
      const t = box.createEl("table", { cls: "pdw-cw-tb" });
      if (b.columns?.length) { const tr = t.createEl("thead").createEl("tr"); for (const c of b.columns) tr.createEl("th", { text: s(c) }); }
      const tb = t.createEl("tbody");
      for (const r of b.rows ?? []) { const tr = tb.createEl("tr"); for (const c of Array.isArray(r) ? r : [r]) tr.createEl("td", { text: s(c) }); }
    } else box.createDiv({ cls: b.type === "heading" ? "pdw-cw-h" : "pdw-cw-t", text: s(b.text) });
  }
}

const TOKENS = ["--pd-text", "--pd-muted", "--pd-faint", "--pd-accent", "--pd-card-bg", "--pd-card-2", "--pd-radius-ctl", "--pd-bad", "--text-on-accent"];

function renderHtml(el: HTMLElement, html: string): () => void {
  const read = () => {
    const cs = getComputedStyle(el);
    return { vars: Object.fromEntries(TOKENS.map((k) => [k, cs.getPropertyValue(k).trim()])), font: cs.fontFamily };
  };
  const first = read();
  const frame = el.createEl("iframe", { cls: "pdw-cw-frame", attr: { sandbox: "allow-scripts", title: vt("Widget tuỳ chỉnh") } });
  // Chế độ riêng tư: CSP chặn mọi tải mạng của code trong hộp cát (fetch, ảnh/script ngoài).
  const csp = isOffline() ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: app:">` : "";
  frame.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8">${csp}<style>${sandboxCss(first.vars, first.font)}</style><script>${THEME_LISTENER}</script></head><body>${html}</body></html>`;
  // Đổi theme/Kiểu thẻ/sáng-tối chỉ đổi thuộc tính trên .pd-root và body, KHÔNG vẽ lại widget → gửi biến mới vào iframe
  // (không nạp lại srcdoc để giữ state JS của người dùng).
  let last = JSON.stringify(first);
  const push = () => {
    const now = read();
    const key = JSON.stringify(now);
    if (key === last) return;
    last = key;
    frame.contentWindow?.postMessage({ pdTheme: now }, "*");
  };
  const mo = new MutationObserver(push);
  const root = el.closest(".pd-root");
  if (root) mo.observe(root, { attributes: true });
  mo.observe(activeDocument.body, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

export const customWidget: WidgetDef = {
  type: "custom",
  title: vt("Tuỳ chỉnh (JSON / HTML)"),
  icon: "code",
  desc: vt("Dán JSON khối dựng sẵn hoặc HTML/CSS/JS để tự làm widget Pie chưa có"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  fields: [
    { key: "mode", label: vt("Chế độ"), type: "select", options: ["json", "html"], optionLabels: { json: vt("Khối dựng sẵn (JSON)"), html: "Code HTML/CSS/JS" } },
    { key: "json", label: vt("JSON (khối: stat, progress, list, table, heading, text)"), type: "textarea", placeholder: CUSTOM_JSON_SAMPLE, dependsOn: { key: "mode", values: ["json"] } },
    { key: "html", label: vt("HTML (chạy trong hộp cát; class mẫu: pd-card, pd-stat, pd-muted, pd-btn, pd-grid)"), type: "textarea", placeholder: CUSTOM_HTML_SAMPLE, dependsOn: { key: "mode", values: ["html"] } },
  ],
  render(el, inst) {
    el.addClass("pdw", "pdw-cw");
    const c = inst.config;
    if (c.mode === "html") return renderHtml(el, s(c.html).trim() || CUSTOM_HTML_SAMPLE);
    try { renderBlocks(el, parseBlocks(s(c.json).trim() || CUSTOM_JSON_SAMPLE)); }
    catch (e) { el.empty(); el.createDiv({ cls: "pdw-empty", text: (e as Error).message }); }
  },
};
