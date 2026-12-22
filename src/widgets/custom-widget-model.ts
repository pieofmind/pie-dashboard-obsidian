import { vt } from "../i18n";
// Phần thuần của widget Tuỳ chỉnh (không import obsidian) — đọc JSON khối, dựng CSS cho iframe hộp cát.

export type Block =
  | { type: "stat"; label?: string; value?: unknown; trend?: string }
  | { type: "progress"; label?: string; value?: number; max?: number }
  | { type: "list"; title?: string; items?: unknown[] }
  | { type: "table"; columns?: unknown[]; rows?: unknown[][] }
  | { type: "heading" | "text"; text?: string };

/** Đọc JSON người dùng → danh sách khối. Nhận `{blocks:[…]}`, mảng, hoặc một khối. Lỗi → ném Error tiếng Việt. */
export function parseBlocks(src: string): Block[] {
  let data: unknown;
  try { data = JSON.parse(src); } catch (e) { throw new Error(vt("JSON sai cú pháp: {message}", { message: (e as Error).message })); }
  const raw = Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { blocks?: unknown }).blocks) ? (data as { blocks: unknown[] }).blocks : [data];
  return raw.map((b, i) => {
    if (!b || typeof b !== "object" || typeof (b as { type?: unknown }).type !== "string") throw new Error(vt("Khối thứ {v0} thiếu \"type\"", { v0: i + 1 }));
    const t = (b as { type: string }).type;
    if (!["stat", "progress", "list", "table", "heading", "text"].includes(t)) throw new Error(vt("Khối thứ {v0}: \"type\" không biết \"{t}\" (dùng stat, progress, list, table, heading, text)", { v0: i + 1, t }));
    return b as Block;
  });
}

/** CSS bơm vào iframe: biến theme đã tính ra từ widget + vài class mẫu. Export để kiểm. */
export function sandboxCss(vars: Record<string, string>, font: string): string {
  const decl = Object.entries(vars).filter(([, v]) => v).map(([k, v]) => `${k}:${v};`).join("");
  return `:root{${decl}color-scheme:light dark}
html,body{margin:0;background:transparent;color:var(--pd-text);font:14px/1.5 ${font}}
*{box-sizing:border-box}a{color:var(--pd-accent)}
.pd-card{background:var(--pd-card-2);border-radius:var(--pd-radius-ctl);padding:14px}
.pd-muted{color:var(--pd-muted)}.pd-faint{color:var(--pd-faint)}.pd-accent{color:var(--pd-accent)}
.pd-stat{font-size:32px;font-weight:700;letter-spacing:-.02em;line-height:1.2}
.pd-btn{font:inherit;border:0;border-radius:var(--pd-radius-ctl);padding:6px 14px;background:var(--pd-accent);color:var(--text-on-accent);cursor:pointer}
.pd-row{display:flex;gap:10px;align-items:center}.pd-grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr))}`;
}

/** Script trong iframe: nhận biến theme mới từ widget (postMessage) và đặt lên :root. Chỉ nhận từ trang cha. */
export const THEME_LISTENER = `addEventListener("message",function(e){if(e.source!==parent||!e.data||!e.data.pdTheme)return;var t=e.data.pdTheme,r=document.documentElement.style;for(var k in t.vars)if(t.vars[k])r.setProperty(k,t.vars[k]);document.body&&(document.body.style.fontFamily=t.font)})`;
