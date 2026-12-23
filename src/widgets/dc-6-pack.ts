import { App, Notice, TFile } from "obsidian"; import { openNote } from "../prefs";
import type { WidgetCtx, WidgetDef, WidgetField } from "../registry";
import { arcRing } from "./chart-primitives";
import { todayLocalYmd } from "../data/local-date";
import { chip, h, lifeCard, titleOr, mono, str } from "./life-kit";
import { linkAction } from "./link-action";
import { INSET, MLAB, bindItems, dcFields, empty, propField, svgEl, svgIn } from "./dc-kit";
import * as M from "./dc-6-models";
import { vt, dayMonth } from "../i18n";

/* ============================================================
   Data & Charts — thẻ 40–45 của gallery (wSunburst/wSlicer/wSankey/
   wNarrative/wAction/wCodeVisual). Style + hình học chép nguyên
   prototype bằng style inline. Chưa gắn nguồn → số mẫu prototype;
   gắn rồi mà rỗng → dòng trống; lỗi tải → lỗi thật (bindItems).
   ============================================================ */


/* ---------- 40. Sunburst ---------- */
export function paintSunburst(body: HTMLElement, groups: (M.SunGroup & { fill: string })[]): void {
  const cx = 105;
  const cy = 105;
  const total = groups.reduce((s, g) => s + g.v, 0) || 1;
  const wrap = h(body, "div", "display:flex;justify-content:center");
  const s = svgIn(wrap, 210, 210, "width:210px;max-width:100%;height:200px");
  const inner: [string, string][] = [];
  const outer: [string, string, number][] = [];
  let a = 0;
  groups.forEach((g, i) => {
    const a0 = a;
    const a1 = a + (g.v / total) * 360;
    a = a1;
    inner.push([arcRing(cx, cy, 34, 64, a0, a1), groups[i].fill]);
    const gt = g.ch.reduce((t, c) => t + c[1], 0) || 1;
    let b = a0;
    g.ch.forEach((c, j) => {
      const b0 = b;
      b = b + (c[1] / gt) * (a1 - a0);
      outer.push([arcRing(cx, cy, 64, 94, b0, b), groups[i].fill, Math.max(0.15, 0.55 - j * 0.2)]);
    });
  });
  inner.forEach(([d, fill]) => svgEl(s, "path", { d, fill, stroke: "var(--pd-card-bg)", "stroke-width": 1.5 }));
  outer.forEach(([d, fill, op]) => svgEl(s, "path", { d, fill, "fill-opacity": op, stroke: "var(--pd-card-bg)", "stroke-width": 1.5 }));
  svgEl(s, "text", { x: cx, y: cy + 5, "text-anchor": "middle", "font-size": 14, "font-weight": 700, "font-family": "var(--font-mono)", fill: "var(--pd-text)" }, "100%");
  const leg = h(body, "div", "display:flex;justify-content:center;gap:14px;flex-wrap:wrap;margin-top:6px;color:var(--pd-muted)");
  groups.forEach((g, i) => {
    const it = h(leg, "span", "display:inline-flex;align-items:center;gap:5px;font-size:10.5px");
    h(it, "i", `width:9px;height:9px;border-radius:calc(2 * var(--pd-ru));background:${groups[i].fill}`);
    it.appendText(`${g.n} ${g.v}%`);
  });
}
/* ---------- 41. Slicer (lọc thật cả dashboard) ---------- */
interface SlicerView { chipLabel: string; chips: string[]; checkLabel: string; checks: string[]; dateLabel: string; state: M.SlicerState; rangeText: string }
const SAMPLE_SLICER: SlicerView = {
  chipLabel: vt("Khu vực"),
  chips: [vt("Miền Bắc"), vt("Miền Trung"), vt("Miền Nam")],
  checkLabel: vt("Kênh bán"),
  checks: [vt("Trực tiếp"), "Online", vt("Đại lý")],
  dateLabel: vt("Khoảng ngày"),
  state: { chips: [vt("Miền Nam")], checks: [vt("Trực tiếp"), "Online"], days: null },
  rangeText: "01/07 → 09/07",
};
const eyebrow = (p: HTMLElement, t: string) => h(p, "div", `${MLAB};margin-bottom:7px`, t);
function chipBtn(row: HTMLElement, text: string, on: boolean, click?: () => void): void {
  const b = h(row, "button", `font-size:11px;font-weight:600;padding:5px 12px;border-radius:99px;border:1px solid ${on ? "var(--pd-accent)" : "var(--pd-hair)"};background:${on ? "color-mix(in srgb,var(--pd-accent) 16%,transparent)" : "transparent"};color:${on ? "var(--pd-accent)" : "var(--pd-muted)"};cursor:pointer;height:auto;box-shadow:none;line-height:normal`, text);
  b.setAttribute("aria-pressed", String(on));
  if (click) b.onclick = click;
}
function checkRow(p: HTMLElement, text: string, on: boolean, click?: () => void): void {
  const l = h(p, "label", "display:flex;align-items:center;gap:8px;font-size:12px;padding:2px 0;cursor:pointer");
  h(l, "span", `width:16px;height:16px;border-radius:calc(4 * var(--pd-ru));border:1px solid ${on ? "var(--pd-accent)" : "var(--pd-hair)"};background:${on ? "var(--pd-accent)" : "transparent"};display:inline-flex;align-items:center;justify-content:center;color:var(--text-on-accent,#fff);font-size:11px`, on ? "✓" : "");
  l.appendText(text);
  l.setAttribute("role", "checkbox");
  l.setAttribute("aria-checked", String(on));
  if (click) l.onclick = (e) => (e.preventDefault(), click());
}
/** Vẽ 3 nhóm lọc; `set` = undefined → bản mẫu (chỉ hiển thị). */
function paintSlicer(body: HTMLElement, v: SlicerView, set?: (s: M.SlicerState) => void): void {
  body.empty();
  const wrap = h(body, "div", "display:flex;flex-direction:column;gap:14px");
  const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  if (v.chips.length) {
    const sec = h(wrap, "div");
    eyebrow(sec, v.chipLabel);
    const row = h(sec, "div", "display:flex;gap:7px;flex-wrap:wrap");
    chipBtn(row, vt("Tất cả"), !v.state.chips.length || !set, set && (() => set({ ...v.state, chips: [] })));
    v.chips.forEach((x) => chipBtn(row, x, v.state.chips.includes(x), set && (() => set({ ...v.state, chips: toggle(v.state.chips, x) }))));
  }
  if (v.checks.length) {
    const sec = h(wrap, "div");
    eyebrow(sec, v.checkLabel);
    v.checks.forEach((x) => checkRow(sec, x, v.state.checks.includes(x), set && (() => set({ ...v.state, checks: toggle(v.state.checks, x) }))));
  }
  if (v.dateLabel) {
    const sec = h(wrap, "div");
    eyebrow(sec, v.dateLabel);
    const line = h(sec, "div", "display:flex;align-items:center;gap:8px");
    mono(h(line, "span", `flex:1;font-size:11.5px;padding:7px 10px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm)`, v.rangeText));
    // Obsidian ép range còn 4px (trình duyệt 16px) → bù 6px trên/dưới vào margin để khớp prototype.
    const range = h(sec, "input", "width:100%;margin:16px 0 8px;accent-color:var(--pd-accent)");
    range.type = "range";
    range.min = "0";
    range.max = "100";
    range.value = set ? String(M.daysToSlider(v.state.days)) : "62";
    range.setAttribute("aria-label", v.dateLabel);
    if (set) range.onchange = () => set({ ...v.state, days: M.sliderDays(Number(range.value)) });
  }
}
function slicerLive(body: HTMLElement, c: Record<string, unknown>, ctx: WidgetCtx, ownerId: string, items: Parameters<typeof M.distinctOf>[0]): void {
  const o = { chipProp: str(c.chipProp, "region"), checkProp: str(c.checkProp, "channel"), dateProp: str(c.rangeDateProp, "date") };
  if (!o.chipProp && !o.checkProp && !o.dateProp) return empty(body, vt("Chọn property để lọc trong Sửa widget"));
  const today = todayLocalYmd();
  const view = (state: M.SlicerState): SlicerView => ({
    chipLabel: str(c.chipLabel, o.chipProp),
    chips: o.chipProp ? M.distinctOf(items, o.chipProp) : [],
    checkLabel: str(c.checkLabel, o.checkProp),
    checks: o.checkProp ? M.distinctOf(items, o.checkProp) : [],
    dateLabel: o.dateProp ? str(c.dateLabel, vt("Khoảng ngày")) : "",
    state,
    rangeText: state.days === null ? vt("Tất cả ngày") : `${dayMonth(M.addDaysYmd(today, -(state.days - 1)))} → ${dayMonth(today)}`,
  });
  const set = (s: M.SlicerState) => {
    ctx.setFilterGroup?.(ownerId, M.slicerClauses(s, o, today));
    paintSlicer(body, view(s), set);
  };
  paintSlicer(body, view(M.slicerFromClauses(ctx.ownFilters ?? [], o, today)), set);
}
// Cách lọc "multi" của Kiểu `filter` (control-pack.ts) — không đăng ký riêng.
export const slicerWidget: WidgetDef = {
  type: "filter",
  title: vt("Bộ lọc dữ liệu (Slicer)"),
  icon: "sliders",
  desc: vt("Lọc cả dashboard: chip (chọn nhiều) + checkbox theo 2 property, thanh trượt N ngày gần nhất theo property ngày. Giá trị lấy từ nguồn đã gắn."),
  defaultSize: { w: 4, h: 4 },
  category: "data",
  hugContent: true,
  fields: dcFields([
    propField("chipProp", vt("Property lọc dạng chip"), "region"),
    { key: "chipLabel", label: vt("Nhãn nhóm chip"), type: "text", placeholder: vt("Khu vực") },
    propField("checkProp", vt("Property lọc dạng checkbox"), "channel"),
    { key: "checkLabel", label: vt("Nhãn nhóm checkbox"), type: "text", placeholder: vt("Kênh bán") },
    propField("rangeDateProp", vt("Property ngày cho thanh trượt"), "date"),
    { key: "dateLabel", label: vt("Nhãn khoảng ngày"), type: "text", placeholder: vt("Khoảng ngày") },
  ], false),
  render(el, inst, ctx) {
    const c = inst.config;
    const body = lifeCard(el, { title: titleOr(inst, vt("Bộ lọc dữ liệu")), icon: "sliders", type: "Slicer", sub: vt("Lọc báo cáo: chip, checkbox, khoảng ngày, thanh trượt"), cls: "pdw-dc-slicer" });
    return bindItems(body, "filter", c, ctx, () => paintSlicer(body, SAMPLE_SLICER), (items) => slicerLive(body, c, ctx, ctx.widgetId ?? inst.id, items));
  },
};

/* ---------- 42. Sankey ---------- */
export function paintSankey(body: HTMLElement, m: M.SankeyModel & { srcFill: string[]; dstFill: string[] }): void {
  const W = 300;
  const H = 190;
  const xL = 8;
  const xR = W - 8;
  const wN = 12;
  const gap = 10;
  const total = m.src.reduce((a, s) => a + s[1], 0) || 1;
  const k = (H - 12 - gap * Math.max(1, m.src.length - 1)) / total;
  const col = (list: [string, number][]) => {
    let y = 6;
    return list.map(([, v]) => {
      const o = { y, h: v * k };
      y += o.h + gap;
      return o;
    });
  };
  const sPos = col(m.src);
  const dPos = col(m.dst);
  const s = svgIn(body, W, H, "width:100%;height:190px");
  const dCur = dPos.map((p) => p.y);
  m.src.forEach((src, i) => {
    let sCur = sPos[i].y;
    m.dst.forEach((_, j) => {
      const fh = m.flows[i][j] * k;
      if (fh <= 0) return;
      const y0 = sCur + fh / 2;
      sCur += fh;
      const y1 = dCur[j] + fh / 2;
      dCur[j] += fh;
      const x0 = xL + wN;
      const x1 = xR - wN;
      const mx = (x0 + x1) / 2;
      svgEl(s, "path", { d: `M ${x0} ${y0} C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`, fill: "none", stroke: m.srcFill[i], "stroke-opacity": 0.35, "stroke-width": Math.max(2, fh) });
    });
  });
  m.src.forEach((src, i) => {
    svgEl(s, "rect", { x: xL, y: sPos[i].y, width: wN, height: sPos[i].h, style: "rx:calc(2 * var(--pd-ru))", fill: m.srcFill[i] });
    svgEl(s, "text", { x: xL + wN + 6, y: sPos[i].y + sPos[i].h / 2 + 3, "font-size": 10.5, fill: "var(--pd-text)" }, src[0]);
  });
  m.dst.forEach((d, i) => {
    svgEl(s, "rect", { x: xR - wN, y: dPos[i].y, width: wN, height: dPos[i].h, style: "rx:calc(2 * var(--pd-ru))", fill: m.dstFill[i] });
    svgEl(s, "text", { x: xR - wN - 6, y: dPos[i].y + dPos[i].h / 2 + 3, "text-anchor": "end", "font-size": 10.5, fill: "var(--pd-text)" }, d[0]);
  });
}
/* ---------- 43. Smart narrative (tóm tắt tất định, không AI) ---------- */
export function paintNarrative(body: HTMLElement, segs: M.Seg[]): void {
  const box = h(body, "div", `background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);padding:16px;font-size:13px;line-height:1.65;color:var(--pd-muted)`);
  segs.forEach((g) => {
    if (g.k === "t") box.appendText(g.s);
    else h(box, "b", `color:${g.k === "hl" ? "var(--pd-accent)" : "var(--pd-text)"}`, g.s);
  });
  const foot = h(body, "div", "display:flex;align-items:center;gap:6px;margin-top:10px;font-size:10.5px;color:var(--pd-faint)");
  h(foot, "span", "display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:99px;color:var(--pd-accent);font-weight:700", vt("✦ Tự tóm tắt từ dữ liệu"));
  foot.appendText(vt(" cập nhật theo dữ liệu mới nhất"));
}
/* ---------- 44. Hành động nhúng (lệnh / note / URL) ---------- */
type Act = Exclude<ReturnType<typeof linkAction>, { kind: "none" }>;
function runAct(app: App, act: Act): void {
  if (act.kind === "note") openNote(app, act.value);
  else if (act.kind === "command") (app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById(act.value);
  else window.open(act.value, "_blank");
}
/** Ghi 1 dòng nhật ký vào note đã cấu hình (chỉ khi có ghi chú). */
async function logLine(app: App, path: string, verdict: string, note: string): Promise<void> {
  const p = path.endsWith(".md") ? path : `${path}.md`;
  const f = app.vault.getAbstractFileByPath(p);
  if (!(f instanceof TFile)) throw new Error(vt("Không thấy note nhật ký \"{p}\"", { p }));
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  await app.vault.append(f, `\n- ${stamp} · ${verdict} · ${note.replace(/\s+/g, " ").trim()}`);
}
function paintAction(body: HTMLElement, c: Record<string, unknown>, app: App | null): void {
  const wrap = h(body, "div", "display:flex;flex-direction:column;gap:12px");
  const box = h(wrap, "div", `display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm)`);
  const tx = h(box, "div");
  h(tx, "div", "font-size:12.5px;font-weight:600", str(c.actTitle, vt("Duyệt chi phí Q3")));
  h(tx, "div", "font-size:11px;color:var(--pd-muted);margin-top:2px", str(c.actDetail, "₫142.500.000 · Marketing"));
  const status = h(box, "span", "white-space:nowrap");
  const setStatus = (text: string, color: string) => {
    status.empty();
    chip(status, text, color, "font-weight:700");
  };
  setStatus(str(c.actStatus, vt("Chờ duyệt")), "var(--pd-warn)");
  const live = !!app;
  const showNote = !live || !!str(c.logNote, "");
  const ta = showNote ? h(wrap, "textarea", `width:100%;box-sizing:border-box;resize:none;height:52px;font-family:inherit;font-size:12px;padding:9px 11px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);color:var(--pd-text)`) : null;
  if (ta) ta.placeholder = vt("Ghi chú duyệt (tuỳ chọn)…");
  const row = h(wrap, "div", "display:flex;gap:9px");
  const ok = h(row, "button", "flex:1;font-size:12.5px;font-weight:600;padding:9px;border-radius:var(--pd-radius-sm);border:none;background:var(--pd-accent);color:var(--text-on-accent,#fff);cursor:pointer;height:auto;line-height:normal", str(c.approveLabel, vt("✓ Duyệt & gửi email")));
  const no = h(row, "button", "font-size:12.5px;font-weight:600;padding:9px 14px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:transparent;color:var(--pd-muted);cursor:pointer;height:auto;box-shadow:none;line-height:normal", str(c.rejectLabel, vt("Từ chối")));
  h(wrap, "div", "font-size:10px;color:var(--pd-faint);text-align:center", vt("⚡ Chạy lệnh Obsidian · mở note · mở URL ngay trên dashboard"));
  const fire = (prefix: "approve" | "reject", verdict: string, color: string) => async () => {
    if (!app) return void new Notice(vt("Hành động nhúng: gắn lệnh / note / URL trong Sửa widget."));
    const act = linkAction({ note: c[`${prefix}Note`] as string | undefined, command: c[`${prefix}Command`] as string | undefined, url: c[`${prefix}Url`] as string | undefined });
    try {
      if (ta && ta.value.trim()) await logLine(app, str(c.logNote, ""), verdict, ta.value);
      if (act.kind !== "none") runAct(app, act);
      setStatus(verdict, color);
      if (ta) ta.value = "";
    } catch (err) {
      new Notice(vt("Hành động nhúng: {message}", { message: (err as Error).message }));
    }
  };
  ok.onclick = fire("approve", vt("Đã duyệt"), "var(--pd-ok)");
  no.onclick = fire("reject", vt("Đã từ chối"), "var(--pd-bad)");
}
const actFields = (p: "approve" | "reject", who: string): WidgetField[] => [
  { key: `${p}Label`, label: vt("Nhãn nút {who}", { who }), type: "text", placeholder: p === "approve" ? vt("✓ Duyệt") : vt("Từ chối") },
  { key: `${p}Command`, label: vt("Lệnh Obsidian khi {who} (id)", { who }), type: "text", placeholder: "daily-notes" },
  { key: `${p}Note`, label: vt("…hoặc mở note khi {who}", { who }), type: "file-suggest", suggestExt: "md" },
  { key: `${p}Url`, label: vt("…hoặc mở URL khi {who} (http/https)", { who }), type: "text", placeholder: "https://" },
];
export const actionWidget: WidgetDef = {
  type: "dc-action",
  title: vt("Hành động nhúng"),
  icon: "mouse-pointer",
  desc: vt("2 nút chạy lệnh Obsidian / mở note / mở URL theo cấu hình; ghi chú (nếu đặt note nhật ký) được nối vào note đó kèm giờ và kết quả."),
  defaultSize: { w: 4, h: 3 },
  category: "data",
  hugContent: true,
  fields: [
    { key: "actTitle", label: vt("Tiêu đề việc"), type: "text", placeholder: vt("Duyệt chi phí Q3") },
    { key: "actDetail", label: vt("Dòng chi tiết"), type: "text", placeholder: "₫142.500.000 · Marketing" },
    { key: "actStatus", label: vt("Trạng thái ban đầu"), type: "text", placeholder: vt("Chờ duyệt") },
    ...actFields("approve", vt("duyệt")),
    ...actFields("reject", vt("từ chối")),
    { key: "logNote", label: vt("Note nhật ký (hiện ô ghi chú, nối dòng khi bấm)"), type: "file-suggest", suggestExt: "md" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const body = lifeCard(el, { title: titleOr(inst, vt("Hành động nhúng")), icon: "mouse-pointer", type: vt("Hành động"), sub: vt("Chạy lệnh, mở note hoặc URL ngay trên dashboard"), cls: "pdw-dc-action" });
    const configured = ["approve", "reject"].some((p) => linkAction({ note: c[`${p}Note`] as string | undefined, command: c[`${p}Command`] as string | undefined, url: c[`${p}Url`] as string | undefined }).kind !== "none") || !!str(c.logNote, "");
    paintAction(body, c, configured ? ctx.app : null);
  },
};

/* ---------- 45. R / Python visual (scatter + hồi quy, không chạy code) ---------- */
function codeHead(body: HTMLElement, text: string): void {
  const head = mono(h(body, "div", `font-size:10.5px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm) var(--pd-radius-sm) 0 0;padding:8px 11px;color:var(--pd-muted);display:flex;align-items:center;gap:8px;border-bottom:none`));
  h(head, "span", "width:9px;height:9px;border-radius:99px;background:var(--pd-accent);flex:0 0 auto");
  head.appendText(text);
}
function plotBox(body: HTMLElement): SVGSVGElement {
  const box = h(body, "div", "border:1px solid var(--pd-card-border);border-radius:0 0 var(--pd-radius-sm) var(--pd-radius-sm);padding:8px");
  return svgIn(box, 300, 130, "width:100%;height:130px");
}
const W45 = 300;
const H45 = 130;
const PAD = 8;
const px45 = (x: number) => (PAD + x * (W45 - PAD * 2)).toFixed(1);
const py45 = (y: number) => (H45 - PAD - y * (H45 - PAD * 2)).toFixed(1);
export function paintCodeSample(body: HTMLElement): void {
  codeHead(body, 'ggplot(df) + geom_smooth(method="loess")');
  const s = plotBox(body);
  const pts = M.SAMPLE_CODE_POINTS;
  svgEl(s, "path", { d: pts.map((p, i) => `${i ? "L" : "M"} ${px45(p[0])} ${py45(p[1])}`).join(" "), fill: "none", stroke: "var(--pd-accent)", "stroke-width": 2 });
  pts.filter((_, i) => i % 3 === 0).forEach((p) => svgEl(s, "circle", { cx: px45(p[0]), cy: py45(p[1]), r: 2, fill: "var(--pd-accent)", "fill-opacity": 0.7 }));
}
export function paintRegression(body: HTMLElement, m: M.RegModel, xProp: string, yProp: string): void {
  const r = m.r.toFixed(2);
  codeHead(body, `lm(${yProp} ~ ${xProp})  ·  r = ${r}  ·  n = ${m.pts.length}`);
  const s = plotBox(body);
  const xs = m.pts.map((p) => p[0]);
  const ys = m.pts.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const lineY = [m.intercept + m.slope * x0, m.intercept + m.slope * x1];
  const y0 = Math.min(...ys, ...lineY);
  const y1 = Math.max(...ys, ...lineY);
  const nx = (x: number) => (x - x0) / (x1 - x0 || 1);
  const ny = (y: number) => (y - y0) / (y1 - y0 || 1);
  svgEl(s, "path", { d: `M ${px45(0)} ${py45(ny(lineY[0]))} L ${px45(1)} ${py45(ny(lineY[1]))}`, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 2 });
  // shortcut: vẽ tối đa 200 điểm đầu, đủ cho dashboard; tập lớn hơn nên lấy mẫu.
  m.pts.slice(0, 200).forEach(([x, y]) => svgEl(s, "circle", { cx: px45(nx(x)), cy: py45(ny(y)), r: 2, fill: "var(--pd-accent)", "fill-opacity": 0.7 }));
}
export const dc6PackWidgets: WidgetDef[] = [actionWidget];
