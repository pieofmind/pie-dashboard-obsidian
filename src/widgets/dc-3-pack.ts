import type { WidgetDef } from "../registry";
import { LIFE_DATA, lifeConfig } from "../data/life-data-spec";
import { h, lifeCard, titleOr, mono, str } from "./life-kit";
import { bindItems, dcFields, empty, svgEl, svgIn } from "./dc-kit";
import { seriesColor } from "./chart-models";
import { arcPath, polar } from "./chart-primitives";
import { parsePropLabels } from "./life-models";
import * as M from "./dc-3-models";
import { vt } from "../i18n";

/* ============================================================
   Data & Charts — nhóm 3 (thẻ 17–24): wRings/wRadar/wRadialBars/
   wProgCluster/wBullet/wDumbbell/wSlope/wStacked. Style + hình học
   chép nguyên prototype. Lưu ý: arcPath() của prototype có lỗi gõ
   ("}}") nên cung tròn ở Radial bars + Mini gauges KHÔNG hiện trên
   prototype; ở đây vẽ cung đúng như thiết kế dự định.
   ============================================================ */

const dot = (parent: HTMLElement, color: string, style: string) => h(parent, "i", `display:inline-block;background:${color};${style}`);

/* ---------- 18. Hồ sơ năng lực (wRadar) ---------- */
export function paintRadar(body: HTMLElement, m: M.RadarModel, la: string, lb: string): void {
  const cx = 140;
  const cy = 125;
  const R = 92;
  const n = m.axes.length;
  const s = svgIn(body, 280, 250, "width:100%;height:236px;display:block;overflow:visible");
  const pts = (f: (i: number) => number) => m.axes.map((_, i) => polar(cx, cy, R * f(i), (i / n) * 360).map((v) => v.toFixed(1)).join(",")).join(" ");
  [0.25, 0.5, 0.75, 1].forEach((g) => svgEl(s, "polygon", { points: pts(() => g), fill: "none", stroke: "var(--pd-hair)", "stroke-width": 1 }));
  m.axes.forEach((_, i) => {
    const [x, y] = polar(cx, cy, R, (i / n) * 360);
    svgEl(s, "line", { x1: cx, y1: cy, x2: x.toFixed(1), y2: y.toFixed(1), stroke: "var(--pd-hair)", "stroke-width": 1 });
  });
  const poly = (vals: number[], color: string) => {
    svgEl(s, "polygon", { points: pts((i) => vals[i]), fill: color, "fill-opacity": 0.16, stroke: color, "stroke-width": 2, "stroke-linejoin": "round" });
    vals.forEach((v, i) => {
      const [x, y] = polar(cx, cy, R * v, (i / n) * 360);
      svgEl(s, "circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 2.6, fill: color });
    });
  };
  if (m.b) poly(m.b, "var(--pd-t3)");
  poly(m.a, "var(--pd-accent)");
  m.axes.forEach((ax, i) => {
    const [x, y] = polar(cx, cy, R + 18, (i / n) * 360);
    svgEl(s, "text", { x: x.toFixed(1), y: y.toFixed(1), "text-anchor": "middle", "dominant-baseline": "middle", "font-size": 10.5, fill: "var(--pd-muted)" }, ax);
  });
  const legend = h(body, "div", "display:flex;gap:16px;justify-content:center;font-size:11px;color:var(--pd-muted);margin-top:2px");
  const item = (color: string, text: string) => {
    const sp = h(legend, "span");
    dot(sp, color, "width:9px;height:9px;border-radius:calc(2 * var(--pd-ru));margin-right:5px");
    sp.appendText(text);
  };
  item("var(--pd-accent)", la);
  if (m.b) item("var(--pd-t3)", lb);
}
/* ---------- 19. Hoàn thành thói quen (wRadialBars) ---------- */
const RADIAL_COLORS = ["var(--pd-t1)", "var(--pd-t2)", "var(--pd-t3)", "var(--pd-t4)", "var(--pd-t5)"];
export function paintRadial(body: HTMLElement, rows: M.PctRow[]): void {
  const cx = 105;
  const cy = 105;
  const r0 = 30;
  const r1 = 98;
  const seg = 360 / rows.length;
  const gap = 6;
  const s = svgIn(body, 210, 210, "width:100%;max-width:236px;height:auto;display:block;margin:0 auto;overflow:visible");
  const span = (i: number): [number, number] => [i * seg + gap / 2, (i + 1) * seg - gap / 2];
  rows.forEach((_, i) => svgEl(s, "path", { d: arcPath(cx, cy, (r0 + r1) / 2, ...span(i)), fill: "none", stroke: "var(--pd-hair)", "stroke-width": r1 - r0 }));
  rows.forEach((d, i) => {
    const rr = r0 + (r1 - r0) * d.frac;
    if (rr <= r0) return;
    svgEl(s, "path", { d: arcPath(cx, cy, (r0 + rr) / 2, ...span(i)), fill: "none", stroke: RADIAL_COLORS[i % RADIAL_COLORS.length], "stroke-width": (rr - r0).toFixed(1), "stroke-opacity": 0.9 });
  });
  rows.forEach((d, i) => {
    const [x, y] = polar(cx, cy, r1 + 13, i * seg + seg / 2);
    svgEl(s, "text", { x: x.toFixed(1), y: y.toFixed(1), "text-anchor": "middle", "dominant-baseline": "middle", "font-size": 9.5, fill: "var(--pd-muted)" }, d.label);
  });
  svgEl(s, "circle", { cx, cy, r: r0 - 4, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 1 });
}

/* ---------- 20. Tài nguyên hệ thống (wProgCluster) ---------- */
const GAUGE_COLORS = ["var(--pd-t1)", "var(--pd-t2)", "var(--pd-t3)", "var(--pd-t4)"];
export function paintMiniGauges(body: HTMLElement, rows: M.PctRow[]): void {
  const grid = h(body, "div", "display:grid;grid-template-columns:1fr 1fr;gap:14px 10px");
  rows.forEach((d, i) => {
    const cell = h(grid, "div", "text-align:center");
    const s = svgIn(cell, 100, 62, "width:100%;height:auto;overflow:visible");
    svgEl(s, "path", { d: arcPath(50, 52, 38, -90, 90), fill: "none", stroke: "var(--pd-hair)", "stroke-width": 9, "stroke-linecap": "round" });
    if (d.frac > 0) svgEl(s, "path", { d: arcPath(50, 52, 38, -90, -90 + d.frac * 180), fill: "none", stroke: GAUGE_COLORS[i % GAUGE_COLORS.length], "stroke-width": 9, "stroke-linecap": "round" });
    const t = svgEl(s, "text", { x: 50, y: 50, "text-anchor": "middle", "font-size": 18, "font-weight": 700, "font-family": "var(--font-mono)", fill: "var(--pd-text)" }, String(Math.round(d.frac * 100)));
    svgEl(t, "tspan", { "font-size": 10, fill: "var(--pd-muted)" }, "%");
    h(cell, "div", "font-size:11px;color:var(--pd-muted);margin-top:2px", d.label);
  });
}

/* ---------- 21. KPI so mục tiêu (wBullet) ---------- */
const BULLET_COLORS = ["var(--pd-t1)", "var(--pd-t2)", "var(--pd-t3)", "var(--pd-t4)"];
export function paintBullet(body: HTMLElement, rows: M.BulletRow[]): void {
  const wrap = h(body, "div", "display:flex;flex-direction:column;gap:16px");
  const pct = (v: number, max: number) => Math.max(0, Math.min(100, (v / (max || 1)) * 100));
  rows.forEach((r, i) => {
    const row = h(wrap, "div");
    const top = h(row, "div", "display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px");
    h(top, "span", "color:var(--pd-muted)", r.label);
    const v = mono(h(top, "span", "font-weight:600", r.text ?? String(r.value)));
    h(v, "span", "color:var(--pd-faint)", `/${r.targetText ?? r.target}`);
    const bar = h(row, "div", "position:relative;height:16px;border-radius:calc(5 * var(--pd-ru));overflow:hidden;background:linear-gradient(90deg,var(--pd-hair) 0 60%,color-mix(in srgb,var(--pd-hair) 60%,transparent) 60% 80%,transparent 80%)");
    h(bar, "div", "position:absolute;inset:0;background:var(--pd-hair);opacity:.5");
    h(bar, "div", `position:absolute;left:0;top:3px;bottom:3px;width:${pct(r.value, r.max)}%;background:${BULLET_COLORS[i % BULLET_COLORS.length]};border-radius:calc(4 * var(--pd-ru))`);
    h(bar, "div", `position:absolute;top:0;bottom:0;left:${pct(r.target, r.max)}%;width:2.5px;background:var(--pd-text);border-radius:calc(2 * var(--pd-ru))`);
  });
  const foot = h(body, "div", "font-size:10.5px;color:var(--pd-faint);margin-top:12px;display:flex;align-items:center;gap:6px");
  h(foot, "span", "display:inline-block;width:2.5px;height:11px;background:var(--pd-text);border-radius:calc(2 * var(--pd-ru))");
  foot.appendText(vt("vạch = mục tiêu · nền xám = ngưỡng định tính"));
}

/* ---------- 22. Dumbbell (wDumbbell) ---------- */
export function paintDumbbell(body: HTMLElement, rows: M.DumbbellRow[], max: number, ls: string, le: string): void {
  const wrap = h(body, "div", "display:flex;flex-direction:column;gap:15px;padding-top:4px");
  const pct = (v: number) => Math.max(0, Math.min(100, (v / (max || 1)) * 100));
  const ball = "position:absolute;top:50%;transform:translate(-50%,-50%);border-radius:99px;";
  rows.forEach((r) => {
    const row = h(wrap, "div", "display:grid;grid-template-columns:78px 1fr;align-items:center;gap:12px;font-size:12px");
    h(row, "span", "color:var(--pd-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap", r.label);
    const track = h(row, "div", "position:relative;height:14px");
    h(track, "div", "position:absolute;top:50%;left:0;right:0;height:2px;background:var(--pd-hair);transform:translateY(-50%)");
    const lo = Math.min(pct(r.start), pct(r.end));
    h(track, "div", `position:absolute;top:50%;transform:translateY(-50%);height:4px;border-radius:calc(2 * var(--pd-ru));background:var(--pd-accent);opacity:.4;left:${lo}%;width:${Math.abs(pct(r.end) - pct(r.start))}%`);
    h(track, "div", `${ball}width:12px;height:12px;background:var(--pd-faint);left:${pct(r.start)}%`).setAttribute("title", ls);
    h(track, "div", `${ball}width:13px;height:13px;background:var(--pd-accent);border:2px solid var(--pd-card-bg);left:${pct(r.end)}%`).setAttribute("title", le);
  });
  const legend = h(body, "div", "display:flex;gap:16px;font-size:10.5px;color:var(--pd-muted);margin-top:14px");
  [["var(--pd-faint)", ls], ["var(--pd-accent)", le]].forEach(([color, text]) => {
    const sp = h(legend, "span");
    dot(sp, color, "width:11px;height:11px;border-radius:99px;vertical-align:middle;margin-right:5px");
    sp.appendText(text);
  });
}
/* ---------- 23. Thứ hạng (wSlope) ---------- */
export function paintSlope(body: HTMLElement, rows: (M.SlopeRow & { fill: string })[], l0: string, l1: string): void {
  const H = 200;
  const padY = 20;
  const padTop = 34; // hạng 1 nằm dưới dòng tiêu đề hai cột (y=12), không đè lên nó
  const x0 = 70;
  const x1 = 250;
  const n = Math.max(2, rows.length);
  const rowY = (r: number) => padTop + ((r - 1) / (n - 1)) * (H - padTop - padY);
  const s = svgIn(body, 300, H + 30, "width:100%;height:222px;overflow:visible");
  const head = { "text-anchor": "middle", "font-size": 10, fill: "var(--pd-faint)", "font-family": "var(--font-mono)" };
  svgEl(s, "text", { x: x0, y: 12, ...head }, l0);
  svgEl(s, "text", { x: x1, y: 12, ...head }, l1);
  rows.forEach((it, i) => {
    const color = it.fill;
    const y0 = rowY(it.r0).toFixed(1);
    const y1 = rowY(it.r1).toFixed(1);
    svgEl(s, "line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: color, "stroke-width": 2.5, "stroke-linecap": "round" });
    svgEl(s, "circle", { cx: x0, cy: y0, r: 4.5, fill: color });
    svgEl(s, "circle", { cx: x1, cy: y1, r: 4.5, fill: color });
    svgEl(s, "text", { x: x0 - 10, y: y0, "text-anchor": "end", "dominant-baseline": "middle", "font-size": 10.5, fill: "var(--pd-muted)" }, it.label);
    svgEl(s, "text", { x: x1 + 10, y: y1, "dominant-baseline": "middle", "font-size": 10.5, fill: "var(--pd-text)", "font-weight": 600 }, `#${it.r1}`);
  });
}
/* ---------- 24. Phút tập theo vùng nhịp (wStacked) ---------- */
function paintStacked(body: HTMLElement, m: M.StackedModel): void {
  const H = 150;
  const mx = Math.max(1, ...m.data.map((d) => d.reduce((a, b) => a + b, 0)));
  const cols = h(body, "div", `display:flex;align-items:flex-end;gap:8px;height:${H}px`);
  m.data.forEach((d, mi) => {
    const col = h(cols, "div", "flex:1;display:flex;flex-direction:column;align-items:center;gap:6px");
    const s = svgIn(col, 30, H, `width:64%;height:${H}px`);
    s.setAttribute("preserveAspectRatio", "none");
    let acc = 0;
    d.forEach((v, ci) => {
      const hh = (v / mx) * H;
      const y = H - acc - hh;
      acc += hh;
      svgEl(s, "rect", { x: 0, y: y.toFixed(1), width: "100%", height: Math.max(hh - 1.5, 0).toFixed(1), style: "rx:calc(2 * var(--pd-ru))", fill: seriesColor(ci, m.cats.length) });
    });
    h(col, "span", "font-size:10px;color:var(--pd-faint);font-family:var(--font-mono)", m.days[mi]);
  });
  const legend = h(body, "div", "display:flex;flex-wrap:wrap;gap:12px;font-size:10.5px;color:var(--pd-muted);margin-top:14px");
  m.cats.forEach((c, i) => {
    const sp = h(legend, "span", "display:flex;align-items:center;gap:5px");
    dot(sp, seriesColor(i, m.cats.length), "width:9px;height:9px;border-radius:calc(2 * var(--pd-ru))");
    sp.appendText(c);
  });
}
export const dcStackedWidget: WidgetDef = {
  type: "dc-stacked",
  title: vt("Phút tập theo vùng nhịp"),
  icon: "columns",
  desc: vt("Cột chồng nhiều thành phần theo ngày trong tuần — note có ngày + mỗi thành phần là 1 property số"),
  defaultSize: { w: 4, h: 4 },
  category: "data",
  switchGroup: "special",
  data: LIFE_DATA["dc-stacked"].cap,
  hugContent: true,
  // #48 — thành phần + Field ngày nằm ở Ô dữ liệu (Chỉ số / Phương diện).
  fields: dcFields([], false),
  render(el, inst, ctx) {
    const c = lifeConfig("dc-stacked", inst.config);
    const body = lifeCard(el, { title: titleOr(inst, vt("Phút tập theo vùng nhịp")), icon: "columns", type: "Stacked bars", sub: vt("Cột chồng nhiều thành phần theo ngày"), cls: "pdw-lp-dc-stacked" });
    return bindItems(body, "dc-stacked", c, ctx, () => paintStacked(body, M.SAMPLE_STACKED), (items, today) => {
      const cats = parsePropLabels(c.categories);
      if (!cats.length) return empty(body, vt("Khai báo thành phần trong Sửa widget (vd zone1:Zone1)"));
      paintStacked(body, M.stackedModel(items, today, { dateProp: str(c.dateProp, "date"), cats }));
    });
  },
};

export const dc3PackWidgets: WidgetDef[] = [
  dcStackedWidget,
];
