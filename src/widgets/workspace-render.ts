import { setIcon } from "obsidian";
import { hueRole } from "./chart-models";
import { h, icon, lifeCard, mono } from "./life-kit";
import { asArr, str as toText } from "../data/json-read";
import { vt } from "../i18n";

/* ============================================================
   Workspace render — phần vẽ của các widget board theo thiết kế
   đã duyệt docs/design-handoff/Pie Dashboard - Widget Gallery
   (Workspace).html (wKpi/wList/wLinkList/wNavRail/wTimetable/
   wSticker/wClockRail). WidgetDef vẫn nằm ở builtin-widgets.ts;
   file này chỉ dựng DOM (style inline chép từ thiết kế).
   ============================================================ */

/** Màu trang trí theo tên sắc → ô Phân loại (không bao giờ ra Trạng thái). */
const tone = (name: unknown, fallback = "accent") => hueRole(name || undefined, fallback);
const INSET = "var(--pd-card-2)";
const MLAB = "font-size:9.5px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;color:var(--pd-faint)";

/* ---------- KPI: nhãn thường + số to + câu phụ cạnh số ---------- */
export function kpiTile(el: HTMLElement, o: { label: string; value: string; trend?: string; accent: string }): HTMLElement {
  el.addClass("pdw", "pdw-kpi");
  // Nhãn chữ thường, không chấm màu; số to; câu phụ (ô "Xu hướng") đứng cạnh số. Màu chỉ dùng khi mang nghĩa (accent đỏ = số đỏ).
  el.createDiv({ cls: "pdw-kpi-label", text: o.label });
  const row = el.createDiv({ cls: "pdw-kpi-row" });
  // Số + đơn vị chữ ("1.24B" → số lớn "1.24", đơn vị nhỏ "B").
  const valueEl = row.createSpan({ cls: "pdw-kpi-value" });
  const unitEl = row.createSpan({ cls: "pdw-kpi-unit" });
  const setValue = (v: string) => {
    const m = /^(.*?[\d.,]+)\s*([^\d\s].*)?$/.exec(v.trim());
    valueEl.setText(m ? m[1] : v);
    unitEl.setText(m && m[2] ? m[2] : "");
  };
  setValue(o.value);
  (valueEl as HTMLElement & { setValue?: (v: string) => void }).setValue = setValue;
  if (o.trend) row.createSpan({ cls: "pdw-kpi-trend", text: o.trend });
  return valueEl;
}

/* ---------- List thường (wList) ---------- */
export function plainList(el: HTMLElement, c: Record<string, unknown>): void {
  const body = c.title ? lifeCard(el, { title: toText(c.title), icon: (c.icon || "list") as string, type: vt("Danh sách"), sub: "", cls: "pdw-list" }) : el;
  el.addClass("pdw", "pdw-list");
  if (c.footer) {
    const add = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--pd-faint);padding:7px 10px;border:1px dashed var(--pd-hair);border-radius:var(--pd-radius-sm);margin-bottom:6px", undefined, "pdw-list-add");
    icon(add, "plus", 13);
    add.appendText(toText(c.footer));
  }
  const box = h(body, "div", "display:flex;flex-direction:column", undefined, "pdw-list-items");
  const items = asArr(c.items) as Record<string, unknown>[];
  const hasWhen = items.some((it) => it.when);
  items.forEach((it, i) => {
    const done = it.done === true;
    const row = h(box, "div", `display:flex;align-items:center;gap:10px;padding:8px 0;${i ? "border-top:1px solid var(--pd-hair)" : ""}`, undefined, "pdw-list-row" + (done ? " done" : ""));
    if (hasWhen) mono(h(row, "span", "width:40px;font-size:11.5px;color:var(--pd-accent);flex:0 0 auto", toText(it.when || "—"), "pdw-list-when"));
    h(row, "span", `width:5px;height:5px;border-radius:99px;background:${done ? "var(--pd-faint)" : "var(--pd-accent)"};flex:0 0 auto`);
    h(row, "span", `font-size:12.5px;${done ? "color:var(--pd-faint);text-decoration:line-through" : ""}`, toText(it.text || ""), "pdw-list-text");
  });
}

/* ---------- Link list: lưới thẻ (wLinkList) / bản rail gọn (wNavRail) ---------- */
export interface LinkRow { label: string; icon: string; desc: string; kind: string; onClick?: () => void }
export function linkList(el: HTMLElement, c: Record<string, unknown>, rows: LinkRow[], compact: boolean): void {
  el.addClass("pdw", "pdw-linklist");
  if (compact) {
    if (c.title) {
      // .sb-title của "Pie Dashboard - Student Life OS.html": eyebrow mono in hoa + gạch phân cách với danh sách.
      // margin-bottom 4px + gap 4px của .pdw-linklist = 8px của prototype.
      const t = h(el, "div", "display:flex;align-items:center;gap:6px;font-family:var(--pd-head,var(--font-monospace));font-size:10.5px;font-weight:400;color:var(--pd-muted,var(--text-muted));padding-bottom:9px;margin-bottom:4px;border-bottom:1px solid var(--pd-hair)", undefined, "pdw-list-title pdw-list-title--eyebrow");
      icon(t, (c.icon || "link") as string, 12, "color:var(--pd-accent)");
      t.appendText(toText(c.title));
    }
    rows.forEach((r) => {
      const row = h(el, "div", "display:flex;align-items:center;gap:7px;padding:5px 6px;border-radius:calc(6 * var(--pd-ru));font-size:11px;color:var(--pd-muted)", undefined, "pdw-link-row pdw-nav-row");
      icon(row, r.icon, 13);
      row.appendText(r.label);
      bindLink(row, r);
    });
    return;
  }
  const body = c.title ? lifeCard(el, { title: toText(c.title), icon: (c.icon || "link") as string, type: vt("Liên kết"), sub: "", cls: "pdw-linklist" }) : el;
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px");
  rows.forEach((r) => {
    const card = h(grid, "div", `display:flex;align-items:center;gap:10px;padding:10px 11px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);min-width:0`, undefined, "pdw-link-row pdw-link-card");
    const ic = h(card, "span", "width:28px;height:28px;border-radius:calc(8 * var(--pd-ru));display:grid;place-items:center;background:color-mix(in srgb,var(--pd-accent) 14%,transparent);color:var(--pd-accent);flex:0 0 auto");
    icon(ic, r.icon, 15);
    const txt = h(card, "div", "min-width:0;flex:1");
    h(txt, "div", "font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", r.label);
    if (r.desc) h(txt, "div", "font-size:10.5px;color:var(--pd-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis", r.desc);
    if (r.kind) h(card, "span", MLAB, r.kind);
    bindLink(card, r);
  });
}
function bindLink(row: HTMLElement, r: LinkRow): void {
  if (!r.onClick) {
    row.addClass("pdw-link-static");
    return;
  }
  row.addClass("pdw-link-clickable");
  row.setAttribute("role", "button");
  row.onclick = r.onClick;
}

/* ---------- Thanh tiến độ kỳ kiểu Student Life OS (.sb-prog): thanh | "Năm: 88%" ---------- */
export function periodBars(body: HTMLElement, keys: string[]): Array<{ key: string; fill: HTMLElement; pct: HTMLElement }> {
  return keys.map((key) => {
    const row = h(body, "div", "display:flex;align-items:center;gap:9px", undefined, "pdw-period-row");
    const track = h(row, "span", `flex:1;${PERIOD_TRACK}`);
    // Prototype tô #fff→#e8e2d4 (chỉ có nền tối). Dùng màu chữ của theme: tối ra đúng tông kem, sáng vẫn đọc được.
    const fill = h(track, "span", "display:block;height:100%;width:0;background:linear-gradient(90deg,var(--pd-text),color-mix(in srgb,var(--pd-text) 86%,transparent))", undefined, "pdw-period-fill");
    const label = h(row, "span", "font-size:11px;color:var(--pd-muted);width:64px;flex:0 0 auto;text-align:right", `${PERIOD_VI[key] ?? key}: `);
    return { key, fill, pct: label.createSpan() };
  });
}

/* ---------- Thời khoá biểu (wTimetable) ---------- */
export function timetable(el: HTMLElement, c: Record<string, unknown>): void {
  el.addClass("pdw", "pdw-tt", "pdw-timetable");
  const body = lifeCard(el, {
    title: toText(c.title || vt("Thời khoá biểu")),
    icon: (c.icon || "calendar-clock") as string,
    type: toText(c.sourceTag || "Weekly timetable"),
    sub: "",
    cls: "pdw-timetable",
  });
  const days: string[] = Array.isArray(c.days) && c.days.length ? (c.days as string[]) : [vt("Hai", undefined, "weekday"), vt("Ba", undefined, "weekday"), vt("Tư", undefined, "weekday"), vt("Năm", undefined, "weekday"), vt("Sáu", undefined, "weekday")];
  const rows = asArr(c.rows) as Record<string, unknown>[];
  const wd = (new Date().getDay() + 6) % 7; // T2 = 0
  const today = wd < days.length ? wd : -1;
  const grid = h(body, "div", `display:grid;grid-template-columns:minmax(44px,max-content) repeat(${days.length},minmax(0,1fr));gap:4px 5px`, undefined, "pdw-timetable-table");
  h(grid, "div");
  days.forEach((d, i) => h(grid, "div", `${MLAB};text-align:center;${i === today ? "color:var(--pd-accent);font-weight:700" : ""}`, d));
  const legend = new Map<string, string>();
  rows.forEach((r) => {
    mono(h(grid, "div", "font-size:10.5px;color:var(--pd-muted);align-self:center;white-space:nowrap;padding-right:4px", toText(r.time || "")));
    days.forEach((_, i) => {
      const cell = ((r.cells || []) as (Record<string, unknown> | null | undefined)[])[i];
      const wrap = h(grid, "div", `${i === today ? "background:color-mix(in srgb,var(--pd-accent) 5%,transparent);border-radius:calc(6 * var(--pd-ru));" : ""}padding:1px`);
      if (cell && cell.label) {
        const t = tone(cell.color, "c1");
        legend.set(toText(cell.label), t);
        h(wrap, "div", `display:block;padding:5px 6px;border-radius:calc(6 * var(--pd-ru));background:color-mix(in srgb,${t} 16%,transparent);color:${t};font-size:10.5px;font-weight:600;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`, toText(cell.label), "pdw-ttcell");
      } else {
        h(wrap, "div", "height:24px;border-radius:calc(6 * var(--pd-ru));border:1px dashed var(--pd-hair)");
      }
    });
  });
  if (legend.size) {
    const lg = h(body, "div", "display:flex;flex-wrap:wrap;gap:12px;font-size:10.5px;color:var(--pd-muted);margin-top:12px");
    legend.forEach((t, label) => {
      const s = h(lg, "span", "display:inline-flex;align-items:center;gap:5px");
      h(s, "i", `width:8px;height:8px;border-radius:calc(2 * var(--pd-ru));background:${t}`);
      s.appendText(label);
    });
  }
}

/* ---------- Sticker (một ô của wSticker) ---------- */
export function stickerTile(el: HTMLElement, c: Record<string, unknown>, media?: (host: HTMLElement) => void): void {
  el.addClass("pdw", "pdw-sticker");
  const t = tone(c.tone, "c3");
  const tile = h(el, "div", `width:100%;height:100%;min-height:0;border-radius:var(--pd-radius);display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;padding:4px`, undefined, "pdw-sticker-tile");
  if (media) {
    media(h(tile, "div", "position:absolute;inset:0", undefined, "pdw-sticker-media"));
  } else {
    const dot = h(tile, "span", `width:auto;aspect-ratio:1;box-shadow:none;flex:0 0 auto;border-radius:99px;background:${t};color:#fff;display:grid;place-items:center`, undefined, "pdw-sticker-icon");
    const ic = dot.createSpan();
    setIcon(ic, (c.icon || "sparkles") as string);
    ic.addClass("pd-u-flex");
  }
  if (c.label) h(tile, "span", `font-size:11px;font-weight:600;color:${media ? "#fff" : t};position:relative;${media ? "text-shadow:0 1px 3px rgba(0,0,0,.5)" : ""}`, toText(c.label), "pdw-sticker-label");
}

/* ---------- Thanh tiến độ kỳ (wClockRail): nhãn | thanh | % ---------- */
export const PERIOD_VI: Record<string, string> = { year: vt("Năm"), month: vt("Tháng"), week: vt("Tuần"), day: vt("Ngày") };
/** .prog-bar của "Pie Dashboard - Student Life OS.html": thanh dày 15px có viền. */
const PERIOD_TRACK = "height:15px;border-radius:calc(5 * var(--pd-ru));background:var(--pd-hair);overflow:hidden;border:1px solid var(--pd-card-border)";
export function periodRows(body: HTMLElement, keys: string[]): Array<{ key: string; fill: HTMLElement; pct: HTMLElement }> {
  return keys.map((key) => {
    const row = h(body, "div", "display:grid;grid-template-columns:42px 1fr 34px;align-items:center;gap:8px;margin-bottom:8px;font-size:11px", undefined, "pdw-period-row");
    h(row, "span", "color:var(--pd-muted)", PERIOD_VI[key] ?? key);
    const track = h(row, "span", `${PERIOD_TRACK}`);
    const fill = h(track, "span", "display:block;height:100%;width:0;background:var(--pd-accent)", undefined, "pdw-period-fill");
    const pct = mono(h(row, "b", "text-align:right"));
    return { key, fill, pct };
  });
}
