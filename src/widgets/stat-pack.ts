// #84 — hàm VẼ 11 Kiểu biểu đồ thống kê (phương án A, prototype nhánh prototype/stat-charts-v1).
// Vẽ theo kích thước THẬT của khung (1 đơn vị viewBox = 1 px, vẽ lại khi đổi cỡ) như combo → chữ giữ cỡ ở mọi cỡ thẻ.
// Chỉ token màu --pd-*. Số tính ở stat-models.ts.
import { svgEl, svgIn } from "./dc-kit";
import { h } from "./life-kit";
import { categoryColor } from "./chart-models";
import type { BoxStat, Fmt, MosaicModel, ParetoModel, SpcModel, StackModel, TrendModel } from "./stat-models";
import { vt, dayMonth } from "../i18n";

type Svg = SVGSVGElement;
const AX = { "font-size": 10, fill: "var(--pd-faint)", "font-family": "var(--font-mono)" };
const LBL = { "font-size": 11, fill: "var(--pd-muted)" };
const ACCENT = "var(--pd-accent)";
const tint = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, transparent)`;
/** Màu Phân loại của nhóm thứ i (c1…c5, từ nhóm thứ 5 là c5) — cùng luật với các Kiểu khác. */
export const catColor = (i: number) => categoryColor(i);
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);

/** Mốc trục "đẹp" (1/2/5 × 10^k) trong [lo, hi]. */
export function niceTicks(lo: number, hi: number, n = 4): number[] {
  const span = hi - lo || 1;
  const s = Math.pow(10, Math.floor(Math.log10(span / n)));
  const step = [1, 2, 5, 10].map((k) => k * s).find((k) => span / k <= n) ?? s * 10;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}
const tip = (el: SVGElement, text: string) => svgEl(el, "title", {}, text);
/** Nhãn cắt "…" theo bề ngang ô (≈5.6 px/ký tự cỡ 10); quá hẹp thì bỏ. */
const fit = (t: string, w: number) => {
  const max = Math.floor((w - 4) / 5.6);
  return max < 2 ? "" : t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
function yGrid(s: Svg, lo: number, hi: number, y: (v: number) => number, L: number, R: number, fmt: Fmt): void {
  niceTicks(lo, hi).forEach((t) => {
    svgEl(s, "line", { x1: L, x2: R, y1: y(t), y2: y(t), stroke: "var(--pd-hair)" });
    svgEl(s, "text", { x: L - 6, y: y(t) + 3, "text-anchor": "end", ...AX }, fmt(t));
  });
}
function xCats(s: Svg, labels: string[], xc: (i: number) => number, y: number, bw: number): void {
  labels.forEach((l, i) => {
    const t = fit(l, bw);
    if (t) svgEl(s, "text", { x: xc(i), y, "text-anchor": "middle", ...AX }, t);
  });
}
export function legend(body: HTMLElement, items: Array<[string, string, ("line" | "dash")?]>): void {
  const lg = h(body, "div", "display:flex;flex-wrap:wrap;gap:12px;font-size:11px;color:var(--pd-muted);margin-top:6px");
  items.forEach(([name, col, kind]) => {
    const it = h(lg, "span", "display:inline-flex;align-items:center;gap:5px");
    h(it, "i", kind ? `width:14px;height:0;border-top:2px ${kind === "dash" ? "dashed" : "solid"} ${col}` : `width:9px;height:9px;border-radius:2px;background:${col}`);
    it.appendText(name);
  });
}
export function caption(body: HTMLElement, text: string): void {
  h(body, "div", "font-size:11px;color:var(--pd-muted);margin-top:6px", text);
}

/**
 * Khung vẽ lấp phần còn lại của thẻ; `draw(svg, W, H)` chạy lại mỗi khi khung đổi cỡ.
 * Vẽ lại thì khung cũ bị gỡ khỏi DOM: tự ngắt theo dõi khi box không còn gắn.
 */
export function sizedSvg(body: HTMLElement, draw: (s: Svg, W: number, H: number) => void): HTMLElement {
  body.addClass("pd-u-grow");
  const box = h(body, "div", "flex:1;min-height:150px;position:relative");
  const run = () => {
    if (!box.isConnected || !box.clientWidth) return;
    box.empty();
    const W = Math.max(160, box.clientWidth), H = Math.max(140, box.clientHeight);
    draw(svgIn(box, W, H, `width:100%;height:${H}px;display:block;overflow:visible`), W, H);
  };
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => (box.isConnected ? run() : ro.disconnect()));
    ro.observe(box);
  }
  if (typeof requestAnimationFrame !== "undefined") window.requestAnimationFrame(run);
  return box;
}

/* ---------- Box plot: hộp ngang ---------- */
export function drawBox(s: Svg, W: number, H: number, rows: BoxStat[], fmt: Fmt): void {
  const all = rows.flatMap((r) => [r.lo, r.hi, ...r.out]);
  const lo = Math.min(0, ...all), hi = Math.max(...all) * 1.05 || 1;
  const L = Math.min(110, W * 0.28), R = W - 12, T = 6, B = H - 20;
  const x = scale(lo, hi, L, R), bh = (B - T) / rows.length;
  niceTicks(lo, hi).forEach((t) => {
    svgEl(s, "line", { x1: x(t), x2: x(t), y1: T, y2: B, stroke: "var(--pd-hair)" });
    svgEl(s, "text", { x: x(t), y: B + 14, "text-anchor": "middle", ...AX }, fmt(t));
  });
  rows.forEach((d, i) => {
    const yc = T + bh * i + bh / 2, hh = Math.min(22, bh * 0.5);
    svgEl(s, "text", { x: L - 8, y: yc + 4, "text-anchor": "end", ...LBL }, fit(d.label, L - 8) || d.label.slice(0, 2));
    svgEl(s, "line", { x1: x(d.lo), x2: x(d.hi), y1: yc, y2: yc, stroke: "var(--pd-muted)" });
    [d.lo, d.hi].forEach((w) => svgEl(s, "line", { x1: x(w), x2: x(w), y1: yc - hh / 3, y2: yc + hh / 3, stroke: "var(--pd-muted)" }));
    const box = svgEl(s, "rect", { x: x(d.q1), y: yc - hh / 2, width: Math.max(1, x(d.q3) - x(d.q1)), height: hh, rx: 3, fill: tint(ACCENT, 22), stroke: ACCENT });
    tip(box, vt("{label} · Q1 {v1} · trung vị {v2} · Q3 {v3} · {n} bản ghi", { label: d.label, v1: fmt(d.q1), v2: fmt(d.md), v3: fmt(d.q3), n: d.n }));
    svgEl(s, "line", { x1: x(d.md), x2: x(d.md), y1: yc - hh / 2, y2: yc + hh / 2, stroke: ACCENT, "stroke-width": 2.5 });
    d.out.forEach((o) => tip(svgEl(s, "circle", { cx: x(o), cy: yc, r: 3, fill: "none", stroke: "var(--pd-bad)", "stroke-width": 1.5 }), vt("{label} · ngoại lai {v1}", { label: d.label, v1: fmt(o) })));
  });
}

/* ---------- Violin ---------- */
export interface ViolinRow { label: string; md: number; pts: Array<[number, number]> }
export function drawViolin(s: Svg, W: number, H: number, rows: ViolinRow[], lo: number, hi: number, fmt: Fmt): void {
  const L = 44, R = W - 8, T = 8, B = H - 20;
  const y = scale(lo, hi, B, T), bw = (R - L) / rows.length;
  const mx = Math.max(1e-12, ...rows.flatMap((r) => r.pts.map((p) => p[1])));
  yGrid(s, lo, hi, y, L, R, fmt);
  rows.forEach((d, i) => {
    const xc = L + bw * i + bw / 2, half = bw * 0.42, w = (p: [number, number]) => (p[1] / mx) * half;
    const path = `M${d.pts.map((p) => `${(xc + w(p)).toFixed(1)},${y(p[0]).toFixed(1)}`).join("L")}L${[...d.pts].reverse().map((p) => `${(xc - w(p)).toFixed(1)},${y(p[0]).toFixed(1)}`).join("L")}Z`;
    tip(svgEl(s, "path", { d: path, fill: tint(ACCENT, 22), stroke: ACCENT }), vt("{label} · trung vị {v1}", { label: d.label, v1: fmt(d.md) }));
    svgEl(s, "line", { x1: xc - half * 0.35, x2: xc + half * 0.35, y1: y(d.md), y2: y(d.md), stroke: "var(--pd-text)", "stroke-width": 2 });
  });
  xCats(s, rows.map((r) => r.label), (i) => L + bw * i + bw / 2, B + 14, bw);
}

/* ---------- Pareto ---------- */
export function drawPareto(s: Svg, W: number, H: number, m: ParetoModel, fmt: Fmt): void {
  const L = 40, R = W - 36, T = 10, B = H - 20;
  const top = m.items[0].v * 1.1, y = scale(0, top, B, T), yp = scale(0, 1, B, T), bw = (R - L) / m.items.length;
  yGrid(s, 0, top, y, L, R, fmt);
  [0, 0.5, 0.8, 1].forEach((p) => svgEl(s, "text", { x: R + 6, y: yp(p) + 3, ...AX }, `${p * 100}%`));
  svgEl(s, "line", { x1: L, x2: R, y1: yp(0.8), y2: yp(0.8), stroke: "var(--pd-warn)", "stroke-dasharray": "4 3" });
  m.items.forEach((d, i) => {
    const bar = svgEl(s, "rect", { x: L + bw * i + bw * 0.18, y: y(d.v), width: bw * 0.64, height: B - y(d.v), rx: 3, fill: i <= m.cut ? ACCENT : tint(ACCENT, 30) });
    tip(bar, vt("{label}: {v1} ({v2}%) · cộng dồn {v3}%", { label: d.label, v1: fmt(d.v), v2: Math.round((d.v / m.total) * 100), v3: Math.round(d.cum * 100) }));
  });
  svgEl(s, "polyline", { points: m.items.map((d, i) => `${L + bw * i + bw / 2},${yp(d.cum)}`).join(" "), fill: "none", stroke: "var(--pd-text)", "stroke-width": 2 });
  m.items.forEach((d, i) => svgEl(s, "circle", { cx: L + bw * i + bw / 2, cy: yp(d.cum), r: 3, fill: "var(--pd-main-bg)", stroke: "var(--pd-text)", "stroke-width": 2 }));
  xCats(s, m.items.map((d) => d.label), (i) => L + bw * i + bw / 2, B + 14, bw);
}

/* ---------- Cột xếp chồng ---------- */
export function drawStack(s: Svg, W: number, H: number, m: StackModel, fmt: Fmt): void {
  const L = 44, R = W - 8, T = 16, B = H - 20;
  const top = Math.max(1e-9, ...m.totals) * 1.1, y = scale(0, top, B, T), bw = (R - L) / m.cats.length;
  yGrid(s, 0, top, y, L, R, fmt);
  m.vals.forEach((row, i) => {
    let acc = 0;
    row.forEach((v, k) => {
      if (!v) return;
      const y0 = y(acc), y1 = y(acc + v);
      acc += v;
      const r = svgEl(s, "rect", { x: L + bw * i + bw * 0.2, y: y1, width: bw * 0.6, height: Math.max(0, y0 - y1 - 1), fill: catColor(k) });
      tip(r, `${m.labels[i]} · ${m.series[k] || "—"}: ${fmt(v)} (${Math.round((v / (m.totals[i] || 1)) * 100)}%)`);
    });
    const t = fmt(m.totals[i]);
    if (t.length * 5.6 < bw) svgEl(s, "text", { x: L + bw * i + bw / 2, y: y(m.totals[i]) - 5, "text-anchor": "middle", ...AX, fill: "var(--pd-muted)" }, t);
  });
  xCats(s, m.labels, (i) => L + bw * i + bw / 2, B + 14, bw);
}

/* ---------- Khoảng tin cậy: cột + râu ---------- */
export interface CiRow { label: string; m: number; e: number; n: number }
export function drawCi(s: Svg, W: number, H: number, rows: CiRow[], fmt: Fmt): void {
  const L = 44, R = W - 8, T = 10, B = H - 20;
  const top = Math.max(1e-9, ...rows.map((d) => d.m + d.e)) * 1.15, y = scale(0, top, B, T), bw = (R - L) / rows.length;
  yGrid(s, 0, top, y, L, R, fmt);
  rows.forEach((d, i) => {
    const xc = L + bw * i + bw / 2;
    tip(svgEl(s, "rect", { x: xc - bw * 0.28, y: y(d.m), width: bw * 0.56, height: B - y(d.m), rx: 3, fill: tint(ACCENT, 55) }), `${d.label}: ${fmt(d.m)} ± ${fmt(d.e)} (n = ${d.n})`);
    if (!d.e) return;
    const ln = { stroke: "var(--pd-text)", "stroke-width": 1.5 };
    svgEl(s, "line", { x1: xc, x2: xc, y1: y(d.m + d.e), y2: y(Math.max(0, d.m - d.e)), ...ln });
    [d.m + d.e, Math.max(0, d.m - d.e)].forEach((v) => svgEl(s, "line", { x1: xc - 7, x2: xc + 7, y1: y(v), y2: y(v), ...ln }));
  });
  xCats(s, rows.map((d) => d.label), (i) => L + bw * i + bw / 2, B + 14, bw);
}

/* ---------- Xu hướng + dự báo ---------- */
export function drawForecast(s: Svg, W: number, H: number, labels: string[], ys: number[], tr: TrendModel, fmt: Fmt): void {
  const n = ys.length, N = n + tr.forecast.length, L = 44, R = W - 10, T = 12, B = H - 20;
  const vals = [...ys, ...tr.forecast.flatMap((f) => [f.lo, f.hi])];
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || 1;
  const x = scale(0, N - 1, L + 8, R - 8), y = scale(lo - pad, hi + pad, B, T);
  yGrid(s, lo - pad, hi + pad, y, L, R, fmt);
  const every = Math.max(1, Math.ceil(N / Math.max(1, (R - L) / 56)));
  for (let i = 0; i < n; i += every) svgEl(s, "text", { x: x(i), y: B + 14, "text-anchor": "middle", ...AX }, fit(labels[i], 54));
  const fx = [n - 1, ...tr.forecast.map((_, k) => n + k)], at = (i: number) => (i < n ? { v: ys[i], lo: ys[i], hi: ys[i] } : tr.forecast[i - n]);
  svgEl(s, "path", { d: `M${fx.map((i) => `${x(i)},${y(at(i).hi)}`).join("L")}L${[...fx].reverse().map((i) => `${x(i)},${y(at(i).lo)}`).join("L")}Z`, fill: tint(ACCENT, 14) });
  svgEl(s, "line", { x1: x(0), y1: y(tr.a), x2: x(N - 1), y2: y(tr.a + tr.b * (N - 1)), stroke: "var(--pd-muted)", "stroke-dasharray": "5 4" });
  svgEl(s, "line", { x1: x(n - 1), x2: x(n - 1), y1: T, y2: B, stroke: "var(--pd-hair)" });
  svgEl(s, "text", { x: x(n - 1) + 5, y: T + 8, ...AX }, vt("dự báo →"));
  svgEl(s, "polyline", { points: ys.map((v, i) => `${x(i)},${y(v)}`).join(" "), fill: "none", stroke: ACCENT, "stroke-width": 2 });
  ys.forEach((v, i) => tip(svgEl(s, "circle", { cx: x(i), cy: y(v), r: 3, fill: ACCENT }), `${labels[i]}: ${fmt(v)}`));
  tr.forecast.forEach((f, k) => tip(svgEl(s, "circle", { cx: x(n + k), cy: y(f.v), r: 3.5, fill: "var(--pd-main-bg)", stroke: ACCENT, "stroke-width": 2, "stroke-dasharray": "2 2" }), vt("Dự báo +{v0}: {v1} ({v2}–{v3})", { v0: k + 1, v1: fmt(f.v), v2: fmt(f.lo), v3: fmt(f.hi) })));
}

/* ---------- Ma trận tương quan ---------- */
export function drawCorr(s: Svg, W: number, H: number, names: string[], r: number[][]): void {
  const n = names.length, L = Math.min(96, W * 0.26), T = 4;
  const size = Math.max(8, Math.min((W - L - 8) / n, (H - T - 56) / n));
  const col = (v: number) => (Number.isNaN(v) ? "var(--pd-card-2)" : `color-mix(in srgb, ${v >= 0 ? ACCENT : "var(--pd-bad)"} ${Math.round(Math.abs(v) * 85)}%, var(--pd-card-bg))`);
  names.forEach((nm, i) => {
    svgEl(s, "text", { x: L - 6, y: T + size * i + size / 2 + 4, "text-anchor": "end", ...LBL }, fit(nm, L - 6));
    const cx = L + size * i + size / 2, cy = T + size * n + 12;
    svgEl(s, "text", { x: cx, y: cy, "text-anchor": "end", ...LBL, transform: `rotate(-35 ${cx} ${cy})` }, fit(nm, 80));
  });
  r.forEach((row, i) =>
    row.forEach((v, j) => {
      const x = L + size * j, y = T + size * i;
      const cell = svgEl(s, "rect", { x: x + 1, y: y + 1, width: size - 2, height: size - 2, rx: 3, fill: i === j ? "var(--pd-card-2)" : col(v) });
      tip(cell, `${names[i]} × ${names[j]}: r = ${Number.isNaN(v) ? "—" : v.toFixed(2)}`);
      if (i !== j && size > 36) svgEl(s, "text", { x: x + size / 2, y: y + size / 2 + 4, "text-anchor": "middle", ...AX, fill: Math.abs(v) > 0.55 ? "var(--background-primary)" : "var(--pd-text)" }, Number.isNaN(v) ? "—" : v.toFixed(2));
    })
  );
}

/* ---------- SPC ---------- */
export function drawSpc(s: Svg, W: number, H: number, labels: string[], ys: number[], m: SpcModel, fmt: Fmt): void {
  const L = 44, R = W - 64, T = 10, B = H - 20;
  const lo = Math.min(...ys, m.lcl), hi = Math.max(...ys, m.ucl), pad = (hi - lo) * 0.06 || 1;
  const y = scale(lo - pad, hi + pad, B, T), x = scale(0, Math.max(1, ys.length - 1), L + 8, R - 8);
  yGrid(s, lo - pad, hi + pad, y, L, R, fmt);
  ([[m.ucl, "UCL", "var(--pd-bad)", "5 4"], [m.mean, "TB", "var(--pd-muted)", ""], [m.lcl, "LCL", "var(--pd-bad)", "5 4"]] as const).forEach(([v, k, c, dash]) => {
    svgEl(s, "line", { x1: L, x2: R, y1: y(v), y2: y(v), stroke: c, ...(dash ? { "stroke-dasharray": dash } : {}) });
    svgEl(s, "text", { x: R + 6, y: y(v) + 3, ...AX, fill: c }, `${k} ${fmt(v)}`);
  });
  svgEl(s, "polyline", { points: ys.map((v, i) => `${x(i)},${y(v)}`).join(" "), fill: "none", stroke: ACCENT, "stroke-width": 1.8 });
  ys.forEach((v, i) => {
    const bad = m.out.includes(i);
    tip(svgEl(s, "circle", { cx: x(i), cy: y(v), r: bad ? 5 : 2.8, fill: bad ? "var(--pd-bad)" : ACCENT }), `${labels[i]}: ${fmt(v)}${bad ? vt(" — ngoài giới hạn") : ""}`);
  });
  const every = Math.max(1, Math.ceil(ys.length / Math.max(1, (R - L) / 56)));
  for (let i = 0; i < ys.length; i += every) svgEl(s, "text", { x: x(i), y: B + 14, "text-anchor": "middle", ...AX }, fit(labels[i], 54));
}

/* ---------- Gantt ---------- */
export interface GanttTask { label: string; start: number; end: number; p: number; late: boolean; milestone: boolean }
export function drawGantt(s: Svg, W: number, H: number, tasks: GanttTask[], t0: number, t1: number, today: number): void {
  const DAY = 864e5, L = Math.min(120, W * 0.3), R = W - 44, T = 20, B = H - 4;
  const x = scale(t0, t1, L, R), bh = (B - T) / tasks.length;
  const spanDays = (t1 - t0) / DAY, step = spanDays > 120 ? 30 : spanDays > 28 ? 7 : 1;
  for (let d = 0; d <= spanDays; d += step) {
    const xx = x(t0 + d * DAY), dt = new Date(t0 + d * DAY);
    svgEl(s, "line", { x1: xx, x2: xx, y1: T - 4, y2: B, stroke: "var(--pd-hair)" });
    if ((d / step) % Math.max(1, Math.ceil(54 / Math.max(1, x(t0 + step * DAY) - x(t0)))) === 0) svgEl(s, "text", { x: xx + 3, y: T - 8, ...AX }, dayMonth(dt, { pad: false }));
  }
  tasks.forEach((t, i) => {
    const yc = T + bh * i + bh / 2, hh = Math.min(16, bh * 0.55);
    svgEl(s, "text", { x: L - 8, y: yc + 4, "text-anchor": "end", ...LBL }, fit(t.label, L - 8));
    if (t.milestone) {
      tip(svgEl(s, "path", { d: `M${x(t.end)},${yc - 7}l7,7l-7,7l-7,-7z`, fill: "var(--pd-warn)" }), vt("{label} — mốc {v1}", { label: t.label, v1: dayMonth(new Date(t.end), { year: true, pad: false }) }));
      return;
    }
    const x0 = x(t.start), w = Math.max(hh, x(t.end) - x0);
    svgEl(s, "rect", { x: x0, y: yc - hh / 2, width: w, height: hh, rx: hh / 2, fill: tint(ACCENT, 22) });
    const done = svgEl(s, "rect", { x: x0, y: yc - hh / 2, width: Math.max(t.p ? hh : 0, w * t.p), height: hh, rx: hh / 2, fill: t.late ? "var(--pd-bad)" : ACCENT });
    tip(done, vt("{label}: {start} → {end} · xong {pct}%", { label: t.label, start: dayMonth(new Date(t.start), { year: true, pad: false }), end: dayMonth(new Date(t.end), { year: true, pad: false }), pct: Math.round(t.p * 100) }) + (t.late ? vt(" · trễ so tiến độ") : ""));
    svgEl(s, "text", { x: x0 + w + 6, y: yc + 4, ...AX, fill: "var(--pd-muted)" }, `${Math.round(t.p * 100)}%`);
  });
  if (today >= t0 && today <= t1) {
    svgEl(s, "line", { x1: x(today), x2: x(today), y1: T - 4, y2: B, stroke: "var(--pd-bad)", "stroke-width": 1.5 });
    svgEl(s, "text", { x: x(today) + 4, y: B - 4, ...AX, fill: "var(--pd-bad)" }, vt("hôm nay"));
  }
}

/* ---------- Nến ---------- */
export function drawOhlc(s: Svg, W: number, H: number, labels: string[], o: number[], hi: number[], lo: number[], c: number[], fmt: Fmt): void {
  const L = 44, R = W - 8, T = 10, B = H - 20;
  const min = Math.min(...lo), max = Math.max(...hi), pad = (max - min) * 0.04 || 1;
  const y = scale(min - pad, max + pad, B, T), bw = (R - L) / labels.length;
  yGrid(s, min - pad, max + pad, y, L, R, fmt);
  labels.forEach((lb, i) => {
    const xc = L + bw * i + bw / 2, up = c[i] >= o[i], col = up ? "var(--pd-ok)" : "var(--pd-bad)", w = Math.max(2, bw * 0.6);
    const g = svgEl(s, "g", {});
    tip(g, vt("{lb} · Mở {v1} · Cao {v2} · Thấp {v3} · Đóng {v4}", { lb, v1: fmt(o[i]), v2: fmt(hi[i]), v3: fmt(lo[i]), v4: fmt(c[i]) }));
    svgEl(g, "line", { x1: xc, x2: xc, y1: y(hi[i]), y2: y(lo[i]), stroke: col, "stroke-width": 1.2 });
    svgEl(g, "rect", { x: xc - w / 2, y: y(Math.max(o[i], c[i])), width: w, height: Math.max(1, Math.abs(y(o[i]) - y(c[i]))), rx: 1, fill: up ? "var(--pd-main-bg)" : col, stroke: col });
  });
  const every = Math.max(1, Math.ceil(labels.length / Math.max(1, (R - L) / 56)));
  for (let i = 0; i < labels.length; i += every) svgEl(s, "text", { x: L + bw * i + bw / 2, y: B + 14, "text-anchor": "middle", ...AX }, fit(labels[i], 54));
}

/* ---------- Marimekko ---------- */
export function drawMosaic(s: Svg, W: number, H: number, m: MosaicModel, fmt: Fmt): void {
  const L = 4, R = W - 4, T = 4, B = H - 32;
  let x0 = L;
  m.cols.forEach((c) => {
    const w = (R - L) * c.width;
    let y0 = T;
    c.parts.forEach((p, k) => {
      const hh = (B - T) * p.share;
      if (hh <= 0) return;
      tip(svgEl(s, "rect", { x: x0 + 1, y: y0 + 1, width: Math.max(0, w - 2), height: Math.max(0, hh - 2), rx: 3, fill: catColor(k) }), `${c.label} · ${p.s || "—"}: ${Math.round(p.share * 100)}% · ${fmt(p.v)}`);
      if (w > 44 && hh > 18) svgEl(s, "text", { x: x0 + 8, y: y0 + 16, "font-size": 11, "font-weight": 600, fill: "var(--background-primary)" }, `${Math.round(p.share * 100)}%`);
      y0 += hh;
    });
    const t = fit(c.label, w);
    if (t) svgEl(s, "text", { x: x0 + w / 2, y: B + 15, "text-anchor": "middle", ...LBL }, t);
    if (w > 40) svgEl(s, "text", { x: x0 + w / 2, y: B + 28, "text-anchor": "middle", ...AX }, fmt(c.total));
    x0 += w;
  });
}
