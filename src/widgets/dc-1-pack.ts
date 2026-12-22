import { arcPath } from "./chart-primitives";
import { chip, deltaChip, h, mono } from "./life-kit";
import { svgEl, svgIn } from "./dc-kit";
import { seriesColor } from "./chart-models";
import * as M from "./dc-1-models";
import { vt } from "../i18n";

/* ============================================================
   Data & Charts — thẻ 1–8 (gallery "Widget Gallery (Data & Charts)"):
   wKpiGauges / wKpiRings / wKpiActualTarget / wKpiThermo /
   wKpiTiles / wScorecard / wSparkRows / wDonut. Style chép nguyên
   prototype (inline). Chưa gắn nguồn → số mẫu prototype.
   ============================================================ */

const TAU = Math.PI * 2;
// Prototype dùng --pd-inset (không định nghĩa ở đâu → nền trong suốt): ghi thẳng transparent, cùng hình, không treo biến.
const PROTO_INSET = "transparent";

/** Legend "■ Thực tế  | Mục tiêu" dùng chung cho actual-vs-target / thermometer. */
function targetLegend(body: HTMLElement, style: string, sw: string, mark: string): void {
  const lg = h(body, "div", style);
  const a = h(lg, "span");
  h(a, "i", sw);
  a.appendText(vt("Thực tế"));
  const b = h(lg, "span");
  h(b, "i", mark);
  b.appendText(vt("Mục tiêu"));
}

/** miniSpark() của prototype (76×26, vùng 13% + nét 1.7). */
function miniSpark(parent: HTMLElement, vals: number[], color: string): void {
  const w = 76;
  const hh = 26;
  const mn = Math.min(...vals);
  const r = Math.max(...vals) - mn || 1;
  const n = Math.max(1, vals.length - 1);
  const p = vals.map((v, i) => `${((i / n) * w).toFixed(1)} ${(hh - ((v - mn) / r) * (hh - 3) - 1.5).toFixed(1)}`);
  const s = svgIn(parent, w, hh, "width:76px;height:26px;overflow:visible");
  svgEl(s, "path", { d: `M ${p[0].split(" ")[0]} ${hh} L ${p.join(" L ")} L ${w} ${hh} Z`, fill: color, opacity: ".13" });
  svgEl(s, "path", { d: `M ${p.join(" L ")}`, fill: "none", stroke: color, "stroke-width": 1.7 });
}

/* ---------- 1. KPI half-gauge (wKpiGauges) ---------- */
export function paintKpiGauges(body: HTMLElement, rows: M.KpiRow[]): void {
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:4px");
  const cx = 75;
  const cy = 80;
  const r = 57;
  const sw = 13;
  rows.forEach((k) => {
    const st = M.kpiStat(k.a, k.t);
    const cell = h(grid, "div", `display:flex;flex-direction:column;align-items:center;padding:14px 8px 12px;background:${PROTO_INSET};border:1px solid var(--pd-card-border);border-radius:calc(var(--pd-radius) - 4px);min-width:0`);
    h(cell, "div", "font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--pd-muted);margin-bottom:2px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%", k.label);
    const s = svgIn(cell, 150, 94, "width:100%;max-width:150px;height:76px;display:block;overflow:visible");
    svgEl(s, "path", { d: arcPath(cx, cy, r, -90, 90), fill: "none", stroke: "var(--pd-hair)", "stroke-width": sw, "stroke-linecap": "round" });
    if (st.pct != null) {
      const frac = Math.max(0, Math.min(st.pct, 1));
      svgEl(s, "path", { d: arcPath(cx, cy, r, -90, -90 + frac * 180), fill: "none", stroke: st.c, "stroke-width": sw, "stroke-linecap": "round" });
    }
    svgEl(s, "text", { x: cx, y: cy - 5, "text-anchor": "middle", "font-size": k.v.length > 6 ? 17 : 20, "font-weight": 700, "font-family": "var(--font-mono)", fill: "var(--pd-text)", "letter-spacing": -0.8 }, k.v);
    const foot = mono(h(cell, "div", "font-size:10.5px;margin-top:2px;text-align:center;white-space:nowrap"));
    if (st.pct == null) h(foot, "span", "color:var(--pd-muted)", vt("— chưa đặt mục tiêu"));
    else {
      h(foot, "b", `color:${st.c};font-weight:700`, M.pctLbl(st.pct));
      foot.appendText(" ");
      h(foot, "span", "color:var(--pd-muted)", vt("mục tiêu {goal}", { goal: k.goal }));
    }
  });
}

/* ---------- 2. Progress rings (wKpiRings) ---------- */
export function paintKpiRings(body: HTMLElement, rows: M.KpiRow[]): void {
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:14px;margin-top:6px");
  const cx = 54;
  const cy = 54;
  const R = 42;
  const sw = 10;
  const C = TAU * R;
  rows.forEach((k) => {
    const st = M.kpiStat(k.a, k.t);
    const len = Math.max(0, Math.min(st.pct ?? 0, 1)) * C;
    const cell = h(grid, "div", "display:flex;flex-direction:column;align-items:center;gap:7px;min-width:0");
    const s = svgIn(cell, 108, 108, "width:100%;max-width:108px;height:auto");
    svgEl(s, "circle", { cx, cy, r: R, fill: "none", stroke: "var(--pd-hair)", "stroke-width": sw });
    svgEl(s, "circle", { cx, cy, r: R, fill: "none", stroke: st.c, "stroke-width": sw, "stroke-linecap": "round", "stroke-dasharray": `${len.toFixed(1)} ${(C - len).toFixed(1)}`, transform: `rotate(-90 ${cx} ${cy})` });
    svgEl(s, "text", { x: cx, y: cy - 1, "text-anchor": "middle", "font-size": 21, "font-weight": 700, "font-family": "var(--font-mono)", fill: "var(--pd-text)" }, M.pctLbl(st.pct));
    svgEl(s, "text", { x: cx, y: cy + 15, "text-anchor": "middle", "font-size": 9.5, fill: "var(--pd-muted)" }, vt("đạt mục tiêu"));
    const cap = h(cell, "div", "text-align:center");
    h(cap, "div", "font-size:12px;font-weight:600", k.label);
    mono(h(cap, "div", "font-size:10.5px;color:var(--pd-muted)", k.goal ? `${k.v} / ${k.goal}` : k.v));
  });
}

/* ---------- 3. Actual vs target (wKpiActualTarget) ---------- */
export function paintActualTarget(body: HTMLElement, rows: M.KpiRow[]): void {
  const wrap = h(body, "div", "display:flex;flex-direction:column;gap:15px;margin-top:4px");
  rows.forEach((r) => {
    const t = r.t ?? r.a;
    const st = M.kpiStat(r.a, t);
    const mx = Math.max(r.a, t, 1e-9) * 1.18;
    const va = Math.round(((st.pct ?? 1) - 1) * 100);
    const row = h(wrap, "div");
    const top = h(row, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px");
    h(top, "span", "font-size:12.5px;font-weight:600", r.label);
    const val = mono(h(top, "span", "font-size:11.5px"));
    h(val, "b", "color:var(--pd-text);font-weight:700", r.v);
    val.appendText(" ");
    h(val, "span", "color:var(--pd-muted)", `/ ${r.goal}`);
    val.appendText(" ");
    h(val, "b", `color:${st.c};font-weight:700;margin-left:4px`, va >= 0 ? `+${va}%` : `${va}%`);
    const bar = h(row, "div", "position:relative;height:14px;background:var(--pd-hair);border-radius:99px;overflow:hidden");
    h(bar, "div", `position:absolute;inset:0 auto 0 0;width:${((r.a / mx) * 100).toFixed(1)}%;background:${st.c};border-radius:99px`);
    const mark = h(row, "div", "position:relative;height:0");
    h(mark, "div", `position:absolute;left:${((t / mx) * 100).toFixed(1)}%;top:-17px;width:2px;height:20px;background:var(--pd-text);transform:translateX(-1px)`).setAttribute("title", vt("Mục tiêu"));
  });
  targetLegend(wrap, "display:flex;gap:14px;font-size:10.5px;color:var(--pd-muted);margin-top:4px", "display:inline-block;width:14px;height:8px;border-radius:calc(2 * var(--pd-ru));background:var(--pd-accent);vertical-align:middle;margin-right:5px", "display:inline-block;width:2px;height:12px;background:var(--pd-text);vertical-align:middle;margin-right:6px");
}

/* ---------- 4. Thermometer (wKpiThermo) ---------- */
export function paintThermo(body: HTMLElement, rows: M.KpiRow[]): void {
  const H = 150;
  const mx = Math.max(1e-9, ...rows.map((k) => Math.max(k.a, k.t ?? 0))) * 1.1;
  const cols = h(body, "div", "display:flex;gap:8px;align-items:flex-end;margin-top:8px;padding:0 2px");
  rows.forEach((k) => {
    const st = M.kpiStat(k.a, k.t);
    const col = h(cols, "div", "display:flex;flex-direction:column;align-items:center;gap:6px;flex:1;min-width:0");
    mono(h(col, "div", `font-size:10.5px;font-weight:700;color:${st.c}`, k.num ?? M.fmtNum(k.a)));
    const tube = h(col, "div", `position:relative;width:26px;height:${H}px;background:var(--pd-hair);border-radius:calc(7 * var(--pd-ru));overflow:visible`);
    h(tube, "div", `position:absolute;left:0;right:0;bottom:0;height:${((k.a / mx) * H).toFixed(0)}px;background:${st.c};border-radius:calc(7 * var(--pd-ru))`);
    h(tube, "div", `position:absolute;left:-4px;right:-4px;bottom:${(((k.t ?? 0) / mx) * H).toFixed(0)}px;height:2px;background:var(--pd-text);border-radius:calc(2 * var(--pd-ru))`);
    h(col, "div", "font-size:11px;color:var(--pd-muted);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", k.label);
  });
  targetLegend(body, "display:flex;gap:14px;font-size:10.5px;color:var(--pd-muted);margin-top:12px", "display:inline-block;width:10px;height:10px;border-radius:calc(2 * var(--pd-ru));background:var(--pd-accent);vertical-align:middle;margin-right:5px", "display:inline-block;width:12px;height:2px;background:var(--pd-text);vertical-align:middle;margin-right:6px");
}

/* ---------- 5. Attainment tiles (wKpiTiles) ---------- */
export function paintTiles(body: HTMLElement, rows: M.KpiRow[]): void {
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:4px");
  rows.forEach((k) => {
    const st = M.kpiStat(k.a, k.t);
    const frac = Math.max(0, Math.min(st.pct ?? 0, 1));
    const cell = h(grid, "div", `padding:14px;background:${PROTO_INSET};border:1px solid var(--pd-card-border);border-radius:calc(var(--pd-radius) - 4px);display:flex;flex-direction:column;gap:9px`);
    h(cell, "div", "font-size:10.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--pd-muted)", k.label);
    const num2 = h(cell, "div", "display:flex;align-items:baseline;gap:4px");
    mono(h(num2, "span", "font-size:27px;font-weight:700;letter-spacing:-1px", k.num ?? k.v));
    h(num2, "span", "font-size:12px;color:var(--pd-muted)", k.unit);
    const bar = h(cell, "div", "height:6px;background:var(--pd-hair);border-radius:99px;overflow:hidden");
    h(bar, "div", `height:100%;width:${(frac * 100).toFixed(0)}%;background:${st.c};border-radius:99px`);
    const foot = h(cell, "div", "display:flex;justify-content:space-between;align-items:center;font-size:11px");
    mono(chip(foot, vt("{v0} mục tiêu", { v0: M.pctLbl(st.pct) }), st.c, "font-weight:700"));
    if (k.delta) mono(h(foot, "span", "color:var(--pd-muted)", `${k.dir === "down" ? "▼" : "▲"} ${k.delta}`));
  });
}
/* ---------- 6. Scorecard (wScorecard) ---------- */
export function paintScorecard(body: HTMLElement, rows: M.MetricRow[]): void {
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:10px");
  rows.forEach((k, i) => {
    const cell = h(grid, "div", "padding:12px 13px;border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);background:var(--pd-card-2)");
    h(cell, "div", "font-size:11px;color:var(--pd-muted);margin-bottom:5px", k.label);
    const mid = h(cell, "div", "display:flex;align-items:flex-end;justify-content:space-between;gap:8px");
    const v = h(mid, "div");
    mono(h(v, "span", "font-size:21px;font-weight:800;letter-spacing:-.01em", k.v));
    if (k.unit) h(v, "span", "font-size:11px;color:var(--pd-muted);margin-left:2px", k.unit);
    miniSpark(mid, k.spark, seriesColor(i, rows.length));
    deltaChip(h(cell, "div", "margin-top:7px"), k.delta, k.dir);
  });
}

/* ---------- 7. Metric rows (wSparkRows) ---------- */
export function paintSparkRows(body: HTMLElement, rows: M.MetricRow[]): void {
  rows.forEach((r, i) => {
    const row = h(body, "div", `display:flex;align-items:center;gap:12px;padding:9px 0;${i < rows.length - 1 ? "border-bottom:1px solid var(--pd-hair)" : ""}`);
    h(row, "span", "flex:1;font-size:12.5px", r.label);
    miniSpark(row, r.spark, seriesColor(i, rows.length));
    mono(h(row, "b", "width:52px;text-align:right;font-size:12.5px", r.v));
    deltaChip(h(row, "span", "width:52px;text-align:right"), r.delta, r.dir);
  });
}

