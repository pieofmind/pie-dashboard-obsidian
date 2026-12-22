import { h, mono } from "./life-kit";
import { svgEl, svgIn } from "./dc-kit";
import { seriesColor } from "./chart-models";
import * as M from "./dc-4-models";
import { barLabelY, fitLabel, fmtNum, dodgeLineLabel, outlineStyle, valueLabelFits, type ComboShow } from "./combo-series";
import { vt, weekdayShort } from "../i18n";

/* ============================================================
   Data & Charts — thẻ 25–32: wWaterfall/wArea/wCombo/wHeatCal/
   wMatrix/wPie/wTreemap/wRibbon (style + hình học chép nguyên
   prototype). Chưa gắn nguồn → số mẫu; gắn rồi → note vault.
   ============================================================ */

const legendItem = (parent: HTMLElement, text: string, color: string, sw = "width:9px;height:9px;border-radius:calc(2 * var(--pd-ru))", extra = "") => {
  const s = h(parent, "span");
  h(s, "i", `display:inline-block;${sw};background:${color};margin-right:4px;${extra}`);
  s.appendText(text);
};
const legendRow = (body: HTMLElement, style = "margin-top:4px") => h(body, "div", `display:flex;gap:14px;font-size:10.5px;color:var(--pd-muted);${style}`);
const xLabel = (s: SVGElement, x: number, y: number, text: string, fill = "var(--pd-faint)") =>
  svgEl(s, "text", { x: x.toFixed(1), y, "text-anchor": "middle", "font-size": 9, fill, "font-family": "var(--font-mono)" }, text);

/* ---------- 25. Waterfall ---------- */
export function paintWaterfall(body: HTMLElement, m: M.WaterfallModel, pos: string, neg: string): void {
  const H = 170;
  const spans = M.waterfallSpans(m.steps);
  const all = spans.flatMap((p) => [p.from, p.to]);
  const mn = Math.min(0, ...all);
  const r = Math.max(...all) - mn || 1;
  const y = (v: number) => H - ((v - mn) / r) * H;
  const row = h(body, "div", `display:flex;align-items:stretch;gap:3px;height:${H}px`);
  m.steps.forEach((s, i) => {
    const p = spans[i];
    const topY = y(Math.max(p.from, p.to));
    const hh = Math.max(y(Math.min(p.from, p.to)) - topY, 2);
    const col = s.kind === "pos" ? pos : s.kind === "neg" ? neg : "var(--pd-accent)";
    const cell = h(row, "div", "flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0");
    const svg = svgIn(cell, 40, H, `width:100%;height:${H}px;overflow:visible`);
    svg.setAttribute("preserveAspectRatio", "none");
    svgEl(svg, "rect", { x: "20%", y: topY.toFixed(1), width: "60%", height: hh.toFixed(1), style: "rx:calc(2 * var(--pd-ru))", fill: col });
    if (i < m.steps.length - 1) svgEl(svg, "line", { x1: "82%", y1: y(p.to).toFixed(1), x2: "118%", y2: y(p.to).toFixed(1), stroke: "var(--pd-hair)", "stroke-width": 1, "stroke-dasharray": "2 2" });
    h(cell, "span", "font-size:9px;color:var(--pd-faint);text-align:center;line-height:1.2", s.label);
  });
  const lg = legendRow(body, "margin-top:12px");
  legendItem(lg, vt("Thu"), pos);
  legendItem(lg, "Chi", neg);
  legendItem(lg, vt("Số dư"), "var(--pd-accent)");
}
/* ---------- 26. Stacked area ---------- */
export function paintArea(body: HTMLElement, g: M.GroupSeries): void {
  const W = 300;
  const H = 170;
  const N = g.periods.length;
  const stacks = g.periods.map((_, i) => g.series.reduce((a, s) => a + s.values[i], 0));
  const mx = Math.max(1, ...stacks) * 1.1;
  const xs = (i: number) => (i / Math.max(1, N - 1)) * W;
  const yv = (v: number) => H - (v / mx) * H;
  const svg = svgIn(body, W, H + 22, "width:100%;height:184px;overflow:visible");
  let acc = new Array<number>(N).fill(0);
  g.series.forEach((s, si) => {
    const topV = s.values.map((v, i) => acc[i] + v);
    const upper = topV.map((v, i) => `${xs(i).toFixed(1)},${yv(v).toFixed(1)}`).join(" L");
    const lower = acc.map((_, i) => `${xs(N - 1 - i).toFixed(1)},${yv(acc[N - 1 - i]).toFixed(1)}`).join(" L");
    svgEl(svg, "path", { d: `M${upper} L${lower} Z`, fill: seriesColor(si, g.series.length), "fill-opacity": 0.5, stroke: seriesColor(si, g.series.length), "stroke-width": 1.5 });
    acc = topV;
  });
  g.periods.forEach((p, i) => xLabel(svg, xs(i), H + 14, p));
  const lg = legendRow(body);
  g.series.forEach((s, i) => legendItem(lg, s.name, seriesColor(i, g.series.length)));
}

/* ---------- 27. Combo bar + line ---------- */
export function paintCombo(body: HTMLElement, m: M.ComboModel, barLabel: string, lineLabel: string, show: ComboShow, size: { w: number; h: number }): void {
  body.empty();
  // Vẽ theo kích thước THẬT của khung (1 viewBox unit = 1 px) → kéo giãn widget thì biểu đồ giãn theo, chữ giữ cỡ.
  const W = size.w;
  const H = size.h;
  const N = m.periods.length;
  const bmx = Math.max(1e-9, ...m.bars) * 1.15;
  const lmx = Math.max(...m.line) * 1.2;
  const lmn = Math.min(...m.line) * 0.8;
  const bw = W / N;
  const yb = (v: number) => H - (v / bmx) * H;
  const yl = (v: number) => H - ((v - lmn) / (lmx - lmn || 1)) * (H * 0.8) - 10;
  const svg = svgIn(body, W, H + 22, `width:100%;height:${H + 22}px;overflow:visible`);
  const barW = Math.min(bw * 0.6, 56);
  m.bars.forEach((v, i) => svgEl(svg, "rect", { x: (i * bw + (bw - barW) / 2).toFixed(1), y: yb(v).toFixed(1), width: barW.toFixed(1), height: (H - yb(v)).toFixed(1), style: "rx:calc(3 * var(--pd-ru))", fill: "var(--pd-accent)", "fill-opacity": 0.55 }));
  const cx = (i: number) => (i * bw + bw / 2).toFixed(1);
  svgEl(svg, "polyline", { points: m.line.map((v, i) => `${cx(i)},${yl(v).toFixed(1)}`).join(" "), fill: "none", stroke: seriesColor(1, 2), "stroke-width": 2.5, "stroke-linecap": "round", "stroke-linejoin": "round" });
  m.line.forEach((v, i) => svgEl(svg, "circle", { cx: cx(i), cy: yl(v).toFixed(1), r: 3.5, fill: "var(--pd-main-bg)", stroke: seriesColor(1, 2), "stroke-width": 2 }));
  m.periods.forEach((p, i) => {
    const t = fitLabel(p, bw);
    if (t) xLabel(svg, i * bw + bw / 2, H + 14, t);
  });
  if (show.labels) {
    const halo = outlineStyle(show.outline);
    const val = (x: number, y: number, t: string, fill: string) =>
      valueLabelFits(t, bw) &&
      svgEl(svg, "text", { x: x.toFixed(1), y: y.toFixed(1), "text-anchor": "middle", "font-size": 9, fill, "font-family": "var(--font-mono)", ...(halo ? { style: halo } : {}) }, t);
    m.bars.forEach((v, i) => val(i * bw + bw / 2, barLabelY(show.barPos, yb(v), H), fmtNum(v, show.fmt), "var(--pd-muted)"));
    m.line.forEach((v, i) => val(Number(cx(i)), dodgeLineLabel(show.linePos, yl(v), barLabelY(show.barPos, yb(m.bars[i]), H), H), fmtNum(v, show.fmt), seriesColor(1, 2)));
  }
  const lg = legendRow(body);
  legendItem(lg, barLabel, "var(--pd-accent)", "width:9px;height:9px;border-radius:calc(2 * var(--pd-ru))", "opacity:.6");
  legendItem(lg, lineLabel, "var(--pd-c2)", "width:12px;height:3px;border-radius:calc(2 * var(--pd-ru))");
}
/* ---------- 28. Heat calendar 18 tuần ---------- */
const heatScale = (v: number) => (v < 0.2 ? "var(--pd-hair)" : `color-mix(in srgb,var(--pd-accent) ${Math.round(v * 100)}%,var(--pd-hair))`);
export function paintHeatCal(body: HTMLElement, m: M.HeatCalModel): void {
  const cell = 13;
  const gap = 3;
  const W = 18 * (cell + gap);
  const H = 7 * (cell + gap);
  const svg = body.createSvg("svg", { attr: { viewBox: `-24 -16 ${W + 30} ${H + 24}` } });
  svg.addClass("pd-u-svg-fluid", "pd-u-block");
  m.months.forEach((mo) => svgEl(svg, "text", { x: mo.col * (cell + gap), y: -6, "font-size": 9, fill: "var(--pd-faint)", "font-family": "var(--font-mono)" }, mo.text));
  ["", weekdayShort(0), "", weekdayShort(2), "", weekdayShort(4), ""].forEach((l, i) => {
    if (l) svgEl(svg, "text", { x: -6, y: i * (cell + gap) + cell - 2, "text-anchor": "end", "font-size": 8.5, fill: "var(--pd-faint)", "font-family": "var(--font-mono)" }, l);
  });
  m.cells.forEach((col, w) =>
    col.forEach((v, d) => {
      if (v !== null) svgEl(svg, "rect", { x: w * (cell + gap), y: d * (cell + gap), width: cell, height: cell, style: "rx:calc(3 * var(--pd-ru))", fill: heatScale(v) });
    })
  );
  const lg = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--pd-muted);margin-top:12px;justify-content:flex-end");
  lg.appendText(vt("Ít "));
  [0.1, 0.35, 0.6, 0.85, 1].forEach((v) => h(lg, "i", `width:11px;height:11px;border-radius:calc(3 * var(--pd-ru));background:${heatScale(v)}`));
  lg.appendText(vt(" Nhiều"));
}
/* ---------- 29. Heat matrix giờ × ngày ---------- */
const matrixScale = (v: number) => (v < 0.25 ? "var(--pd-t5)" : v < 0.5 ? "var(--pd-t4)" : v < 0.72 ? "var(--pd-t3)" : v < 0.88 ? "var(--pd-t2)" : "var(--pd-t1)");
export function paintMatrix(body: HTMLElement, m: number[][]): void {
  const grid = h(body, "div", `display:grid;grid-template-columns:34px repeat(${M.MATRIX_COLS.length},1fr);gap:4px;align-items:center`);
  h(grid, "span");
  M.MATRIX_COLS.forEach((cl) => h(grid, "span", "font-size:9px;color:var(--pd-faint);text-align:center;font-family:var(--font-mono)", cl));
  M.MATRIX_ROWS.forEach((r, ri) => {
    h(grid, "span", "font-size:10px;color:var(--pd-muted);font-family:var(--font-mono)", r);
    m[ri].forEach((v) => h(grid, "div", `aspect-ratio:1.6;border-radius:calc(4 * var(--pd-ru));background:${matrixScale(v)};opacity:${(0.35 + v * 0.65).toFixed(2)}`));
  });
  const lg = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--pd-muted);margin-top:14px;justify-content:flex-end");
  lg.appendText(vt("Thấp "));
  ["var(--pd-t5)", "var(--pd-t3)", "var(--pd-t2)", "var(--pd-t1)"].forEach((col) => h(lg, "i", `width:12px;height:12px;border-radius:calc(3 * var(--pd-ru));background:${col}`));
  lg.appendText(" Cao");
}
/* ---------- 31. Treemap ---------- */
export function paintTreemap(body: HTMLElement, rects: (M.TreeRect & { fill: string })[]): void {
  const box = h(body, "div", "position:relative;width:100%;aspect-ratio:300/170");
  rects.forEach((r) => {
    const cell = h(box, "div", `position:absolute;left:${((r.x / 300) * 100).toFixed(2)}%;top:${((r.y / 170) * 100).toFixed(2)}%;width:${((r.w / 300) * 100).toFixed(2)}%;height:${((r.h / 170) * 100).toFixed(2)}%;padding:7px 9px;box-sizing:border-box;background:${r.fill};border:2px solid var(--pd-card-bg);border-radius:calc(5 * var(--pd-ru));overflow:hidden;color:#fff`);
    h(cell, "div", "font-weight:600;font-size:11px;line-height:1.2", r.label);
    mono(h(cell, "div", "font-size:12px;opacity:.9", r.pct));
  });
}
/* ---------- 32. Ribbon ---------- */
export function paintRibbon(body: HTMLElement, m: { periods: string[]; cats: { name: string; ranks: number[]; fill: string }[] }): void {
  const W = 300;
  const H = 170;
  const pT = 16;
  const pB = 22;
  const pL = 12;
  const pR = 12;
  const n = m.cats.length;
  const P = m.periods.length;
  const x = (i: number) => pL + (i / Math.max(1, P - 1)) * (W - pL - pR);
  const y = (rk: number) => pT + ((rk - 1) / Math.max(1, n - 1)) * (H - pT - pB);
  const bh = ((H - pT - pB) / n) * 0.52;
  const svg = svgIn(body, W, H, "width:100%;height:auto");
  m.cats.forEach((cat, ci) => {
    const topP = cat.ranks.map((rk, i) => `${i ? "L" : "M"} ${x(i).toFixed(1)} ${(y(rk) - bh / 2).toFixed(1)}`).join(" ");
    const bot = cat.ranks.map((rk, i) => `${x(i).toFixed(1)} ${(y(rk) + bh / 2).toFixed(1)}`).reverse().join(" L ");
    svgEl(svg, "path", { d: `${topP} L ${bot} Z`, fill: cat.fill, opacity: ".85", stroke: "var(--pd-card-bg)", "stroke-width": 1 });
  });
  m.periods.forEach((p, i) => xLabel(svg, x(i), H - 6, p, "var(--pd-muted)"));
  const lg = h(body, "div", "display:flex;gap:12px;flex-wrap:wrap;font-size:10.5px;color:var(--pd-muted);margin-top:4px");
  m.cats.forEach((cat, ci) => {
    const s = h(lg, "span", "display:flex;align-items:center;gap:5px");
    h(s, "span", `width:8px;height:8px;border-radius:calc(2 * var(--pd-ru));background:${cat.fill}`);
    s.appendText(cat.name);
  });
}

