import { setIcon } from "obsidian";
import { weekdayShort } from "../i18n";

/* ============================================================
   Life kit — bộ dựng DOM dùng chung cho 18 widget Personal Life
   (life-tools / life-media / life-tracker pack).
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Personal Life).html — card() factory + chip/mono/
   deltaChip. Port Y HỆT: giá trị style chép nguyên từ prototype;
   token prototype thiếu (--pd-text/--pd-muted/--font-mono/
   --pd-img-filter) được khai lại trong phạm vi .pdw-lp (styles.css).
   ============================================================ */

/** Tạo phần tử con với chuỗi style y prototype (KHÔNG dùng innerHTML cho nội dung người dùng). */
export function h<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  style = "",
  text?: string,
  cls?: string
): HTMLElementTagNameMap[K] {
  const el = parent.createEl(tag, { text, cls });
  if (style) el.setAttribute("style", style);
  return el;
}

/** Icon lucide cỡ 15px (như `svg.ic` của prototype); `size` đổi cỡ. */
export function icon(parent: HTMLElement, name: string, size = 15, style = ""): HTMLElement {
  const host = h(parent, "span", `line-height:0;${style}`, undefined, "pdw-lp-ic"); // display ở CSS .pdw-lp-ic để kiểu card ẩn được không cần !important
  setIcon(host, name);
  const svg = host.querySelector("svg");
  if (svg) {
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.style.width = `${size}px`;
    svg.style.height = `${size}px`;
  }
  return host;
}

/** Khung card() của prototype: icon + tiêu đề, tag loại (mono, viết hoa) bên phải, dòng mô tả. Trả về body. */
export function lifeCard(
  el: HTMLElement,
  opts: { title: string; icon: string; type: string; sub: string; cls: string }
): HTMLElement {
  el.addClass("pdw", "pdw-lp", opts.cls);
  // Giá trị .wc-h/.wc-t/.wc-type/.wc-sub của prototype, inline như phần thân (gate spacing chỉ cho token trong CSS).
  // display/margin-bottom của .pdw-lp-h ở CSS: chế độ gọn và ẩn tiêu đề phải đè được.
  const head = h(el, "div", "align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:8px;border-bottom:1px solid var(--pd-hair)", undefined, "pdw-lp-h");
  const t = h(head, "div", "font-size:13.5px;font-weight:600;display:flex;align-items:center;gap:8px", undefined, "pdw-lp-t");
  icon(t, opts.icon, 15, "color:var(--pd-accent)");
  t.createSpan({ text: opts.title });
  // Nhãn loại trùng tiêu đề thì thừa — bỏ.
  if (opts.type.toLowerCase() !== opts.title.toLowerCase()) h(head, "span", "font-size:9.5px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--pd-faint);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-chip);padding:2px 7px;white-space:nowrap", opts.type, "pdw-lp-type");
  if (opts.sub) h(el, "div", "font-size:11px;color:var(--pd-muted);margin:1px 0 14px", opts.sub, "pdw-lp-sub");
  // Flex cột như card() prototype: con là flex item → không có khe baseline dưới svg/iframe.
  return h(el, "div", "display:flex;flex-direction:column", undefined, "pdw-lp-body");
}

const STATUS_TONE = /^var\(--pd-(over|ok|warn|bad)\)$/;

/** `.chip` có màu tông `tone` (nền 16% như prototype). Tông Trạng thái (ok/warn/bad/over) thì KHÔNG pill nền:
 *  hiện chấm + chữ (ADR-0011). */
export function chip(parent: HTMLElement, text: string, tone: string, style = ""): HTMLElement {
  if (STATUS_TONE.test(tone)) {
    const el = h(parent, "span", `display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:600;color:${tone};${style}`, undefined, "pdw-lp-chip pdw-lp-status");
    h(el, "span", `width:6px;height:6px;border-radius:50%;background:${tone};flex:none`);
    if (text) el.appendText(text);
    return el;
  }
  return h(
    parent,
    "span",
    `display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:600;padding:2px 8px;border-radius:var(--pd-radius-chip);background:color-mix(in srgb,var(--pd-chip-fg,${tone}) var(--pd-chip-mix,16%),transparent);color:var(--pd-chip-fg,${tone});${style}`,
    text,
    "pdw-lp-chip"
  );
}

/** deltaChip() của prototype: mũi tên lên/xuống + phần trăm. */
/** `good` = hướng này là tốt (mặc định: lên là tốt; cân nặng, nhịp tim nghỉ thì xuống là tốt). */
export function deltaChip(parent: HTMLElement, text: string, dir: "up" | "down", good = dir === "up"): HTMLElement {
  const tone = good ? "var(--pd-ok)" : "var(--pd-bad)";
  const c = chip(parent, "", tone);
  const ar = dir === "down" ? "M7 7l6 6M13 7v6H7" : "M7 13l6-6M7 7h6v6";
  const svg = c.createSvg("svg", { attr: { viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" } });
  svg.addClass("pd-u-svg-11");
  svg.createSvg("path", { attr: { d: ar } });
  c.appendText(text);
  return c;
}

/** Thêm class mono (font monospace) vào phần tử. */
export function mono(el: HTMLElement): HTMLElement {
  el.addClass("pdw-lp-mono");
  return el;
}

/** Chuỗi config → số hữu hạn, sai → `fallback`. */
export function num(v: unknown, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

/** Chuỗi config đã trim, rỗng → `fallback`. */
export function str(v: unknown, fallback: string): string {
  const s = typeof v === "string" ? v.trim() : "";
  return s || fallback;
}

/** "a, b , c" → ["a","b","c"]. */
export function list(v: unknown): string[] {
  return typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : [];
}

/** Hai chữ số. */
export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

/** Nhãn thứ T2..CN theo `YYYY-MM-DD`. */
export function weekdayLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  return weekdayShort((wd + 6) % 7);
}

/** Tiêu đề card: người dùng (hoặc Gói) đặt `title` thì dùng, không thì giữ chữ mặc định của prototype. */
export function titleOr(inst: { config?: Record<string, unknown> }, fallback: string): string {
  return str(inst.config?.title, fallback);
}
