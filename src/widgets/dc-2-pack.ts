import { axisFrac, zoomFromDragNum, type Zoom } from "../data/zoom";
import { attachDragSelect } from "./zoom-drag";
import { h, mono } from "./life-kit";
import { arcPath, polar } from "./chart-primitives";
import { svgEl, svgIn } from "./dc-kit";
import * as M from "./dc-2-models";
import { vt } from "../i18n";

/* ============================================================
   Data & Charts — nhóm 2 (thẻ 9–16): wProgList/wLeaderboard/
   wGroupBars/wLine/wHistogram/wScatter/wTable/wGauge. Style chép
   nguyên prototype; dữ liệu theo hợp đồng chung của dc-kit.
   ============================================================ */

/** Đường lưới ngang (0, …, 1) như prototype. */
function hGrid(s: SVGElement, fr: number[], pL: number, pT: number, W: number, pR: number, gh: number): void {
  fr.forEach((f) => {
    const y = (pT + f * gh).toFixed(1);
    svgEl(s, "line", { x1: pL, y1: y, x2: W - pR, y2: y, stroke: "var(--pd-hair)" });
  });
}
const axisText = (s: SVGElement, x: number, y: number, text: string, extra: Record<string, string | number> = {}) =>
  svgEl(s, "text", { x: x.toFixed(1), y, "text-anchor": "middle", "font-size": 9, fill: "var(--pd-muted)", "font-family": "var(--font-mono)", ...extra }, text);

/* ---------- 9. Ngân sách sử dụng (progress list) ---------- */
const PROG_COLORS = ["var(--pd-t1)", "var(--pd-t2)", "var(--pd-t3)", "var(--pd-t4)", "var(--pd-t5)"];
export function paintProg(body: HTMLElement, rows: M.ProgRow[]): void {
  rows.forEach((r, i) => {
    const row = h(body, "div", i < rows.length - 1 ? "margin-bottom:13px" : "");
    const top = h(row, "div", "display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px");
    h(top, "span", "", r.label);
    mono(h(top, "b", "color:var(--pd-muted)", `${r.percent}%`));
    const track = h(row, "div", "height:8px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
    h(track, "div", `height:100%;width:${Math.max(0, Math.min(100, r.percent))}%;background:${PROG_COLORS[i % PROG_COLORS.length]};border-radius:99px`);
  });
}

/* ---------- 11. So sánh theo tháng (grouped bars) ---------- */
function legendDot(parent: HTMLElement, color: string, text: string): void {
  const s = h(parent, "span", "display:flex;align-items:center;gap:6px");
  h(s, "span", `width:9px;height:9px;border-radius:calc(2 * var(--pd-ru));background:${color}`);
  s.appendText(text);
}
export function paintGroup(body: HTMLElement, m: M.GroupBarsModel): void {
  const W = 300, H = 168, pB = 26, pT = 10, pL = 8, pR = 8;
  const gw = (W - pL - pR) / m.cats.length;
  const bw = gw * 0.28;
  const s = svgIn(body, W, H, "width:100%;height:auto");
  hGrid(s, [0, 0.5, 1], pL, pT, W, pR, H - pB - pT);
  m.cats.forEach((cat, i) => {
    const cx = pL + (i + 0.5) * gw;
    const bar = (v: number, dx: number, col: string) => {
      const bh = (v / m.max) * (H - pB - pT);
      svgEl(s, "rect", { x: (cx + dx).toFixed(1), y: (H - pB - bh).toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), style: "rx:calc(2.5 * var(--pd-ru))", fill: col });
    };
    bar(m.a[i], -bw - 1.5, "var(--pd-accent)");
    bar(m.b[i], 1.5, "var(--pd-t3)");
    axisText(s, cx, H - 8, cat);
  });
  const lg = h(body, "div", "display:flex;gap:16px;font-size:11px;color:var(--pd-muted);margin-top:4px");
  legendDot(lg, "var(--pd-accent)", vt("Năm nay"));
  legendDot(lg, "var(--pd-t3)", vt("Năm trước"));
}

/* ---------- 12. Xu hướng theo thời gian (line + area) ---------- */
export function paintLine(body: HTMLElement, m: M.LineModel): void {
  const W = 300, H = 168, pB = 22, pT = 12, pL = 10, pR = 10;
  const mn = Math.min(...m.values);
  const r = Math.max(...m.values) - mn || 1;
  const n = Math.max(1, m.values.length - 1);
  const px = (i: number) => pL + (i / n) * (W - pL - pR);
  const py = (v: number) => H - pB - ((v - mn) / r) * (H - pB - pT);
  const pts = m.values.map((v, i) => `${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(" L ");
  const s = svgIn(body, W, H);
  hGrid(s, [0, 0.33, 0.66, 1], pL, pT, W, pR, H - pB - pT);
  svgEl(s, "path", { d: `M ${px(0).toFixed(1)} ${H - pB} L ${pts} L ${px(n).toFixed(1)} ${H - pB} Z`, fill: "var(--pd-accent)", opacity: ".12" });
  svgEl(s, "path", { d: `M ${pts}`, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 2.2, "stroke-linejoin": "round" });
  svgEl(s, "circle", { cx: px(n).toFixed(1), cy: py(m.values[n]).toFixed(1), r: 3.5, fill: "var(--pd-accent)", stroke: "var(--pd-card-bg)", "stroke-width": 2 });
  m.labels.forEach((l) => axisText(s, px(l.i), H - 6, l.text));
}

/* ---------- 13. Phân phối giá trị (histogram) ---------- */
export function paintHist(body: HTMLElement, m: M.HistModel, zoom?: (r: Zoom) => void): void {
  const W = 300, H = 168, pB = 24, pT = 12, pL = 8, pR = 8;
  const bw = (W - pL - pR) / m.bins.length;
  const s = svgIn(body, W, H, "width:100%;height:auto");
  m.bins.forEach((b, i) => {
    const bh = (m.counts[i] / m.max) * (H - pB - pT);
    const x = pL + i * bw;
    svgEl(s, "rect", { x: (x + 1.5).toFixed(1), y: (H - pB - bh).toFixed(1), width: (bw - 3).toFixed(1), height: bh.toFixed(1), style: "rx:calc(2 * var(--pd-ru))", fill: i === m.median ? "var(--pd-accent)" : "color-mix(in srgb,var(--pd-accent) 34%,transparent)" });
    axisText(s, x + bw / 2, H - 8, b, { "font-size": 8.5 });
  });
  // #56 — các khoảng chia đều lo→hi từ lề trái pL đến lề phải W-pR: phần bề ngang → phần của trục số.
  if (zoom && m.lo !== undefined && m.hi !== undefined) {
    const [lo, hi] = [m.lo, m.hi];
    attachDragSelect(body, (f0, f1) => zoomFromDragNum(lo, hi, axisFrac(f0, W, pL, pR), axisFrac(f1, W, pL, pR)), zoom, { measure: () => s });
  }
  const foot = h(body, "div", "font-size:11px;color:var(--pd-muted);margin-top:2px");
  foot.appendText(vt("Trung vị nằm ở khoảng "));
  // Prototype ghi "6–8" dù cột tô là khoảng thứ 4 (6–8) — lấy nhãn của đúng cột tô.
  h(foot, "b", "color:var(--pd-accent)", m.bins[m.median]);
}
/* ---------- 14. Phân tán tương quan (scatter + bubble) ---------- */
export function paintScatter(body: HTMLElement, m: M.ScatterModel, zoom?: (r: Zoom) => void): void {
  const W = 300, H = 178, pL = 26, pB = 24, pT = 10, pR = 10;
  const gx = W - pL - pR;
  const gy = H - pB - pT;
  const s = svgIn(body, W, H);
  hGrid(s, [0, 0.5, 1], pL, pT, W, pR, gy);
  [0, 0.5, 1].forEach((f) => svgEl(s, "line", { x1: (pL + f * gx).toFixed(1), y1: pT, x2: (pL + f * gx).toFixed(1), y2: H - pB, stroke: "var(--pd-hair)" }));
  m.pts.forEach(([x, y, r]) => svgEl(s, "circle", { cx: (pL + x * gx).toFixed(1), cy: (H - pB - y * gy).toFixed(1), r: (3 + r * 7).toFixed(1), fill: "var(--pd-accent)", opacity: ".55", stroke: "var(--pd-accent)", "stroke-width": 1 }));
  const ax = { "font-size": 8.5, fill: "var(--pd-faint)", "font-family": "var(--font-mono)" };
  svgEl(s, "text", { x: pL - 6, y: pT + 6, "text-anchor": "end", ...ax }, "cao");
  svgEl(s, "text", { x: pL - 6, y: H - pB, "text-anchor": "end", ...ax }, vt("thấp"));
  svgEl(s, "text", { x: W - pR, y: H - 8, "text-anchor": "end", ...ax }, m.xLabel);
  // #56 — điểm x∈[0,1] nằm trong dải 0.08..0.94 của vùng vẽ (scatterOf): đổi phần bề ngang → giá trị Trục X.
  const xr = m.x;
  if (zoom && xr) {
    const u = (f: number) => (axisFrac(f, W, pL, pR) - 0.08) / 0.86;
    attachDragSelect(body, (f0, f1) => zoomFromDragNum(xr.lo, xr.hi, u(f0), u(f1)), zoom, { measure: () => s });
  }
  h(body, "div", "font-size:11px;color:var(--pd-muted);margin-top:2px", vt("Kích thước bong bóng = quy mô"));
}

/* ---------- 16. Chỉ số sức khỏe tổng (radial gauge) ---------- */
function legendSwatch(parent: HTMLElement, color: string, text: string): void {
  const s = h(parent, "span");
  h(s, "i", `display:inline-block;width:8px;height:8px;border-radius:calc(2 * var(--pd-ru));background:${color};opacity:.55;margin-right:4px`);
  s.appendText(text);
}
export function paintGauge(body: HTMLElement, m: M.GaugeModel): void {
  const pct = Math.max(0, Math.min(1, m.value / (m.max || 1)));
  const cx = 130, cy = 128, r = 98, sw = 20;
  const s = svgIn(body, 260, 160, "width:100%;height:168px;display:block;overflow:visible");
  // Prototype có lỗi gõ trong arcPath ("}}") làm cung không vẽ — dùng arcPath đúng của chart-primitives.
  // Ba vùng trong một nhóm mờ chung (chỗ chồng không đậm lên): Thấp/Tốt đầu tròn ở hai đầu ngoài, vùng giữa vẽ sau cùng che đầu tròn phía trong.
  const band = svgEl(s, "g", { opacity: 0.22 });
  ([[0, 0.5, "var(--pd-bad)", "round"], [0.78, 1, "var(--pd-ok)", "round"], [0.5, 0.78, "var(--pd-warn)", "butt"]] as const).forEach(([a, b, col, cap]) =>
    svgEl(band, "path", { d: arcPath(cx, cy, r, -90 + a * 180, -90 + b * 180), fill: "none", stroke: col, "stroke-width": sw, "stroke-linecap": cap })
  );
  if (pct > 0) svgEl(s, "path", { d: arcPath(cx, cy, r, -90, -90 + pct * 180), fill: "none", stroke: "var(--pd-accent)", "stroke-width": sw, "stroke-linecap": "round" });
  const [nx, ny] = polar(cx, cy, r, -90 + pct * 180);
  svgEl(s, "circle", { cx: nx.toFixed(1), cy: ny.toFixed(1), r: 7, fill: "var(--pd-main-bg)", stroke: "var(--pd-accent)", "stroke-width": 3 });
  svgEl(s, "text", { x: cx, y: cy - 14, "text-anchor": "middle", "font-size": 42, "font-weight": 700, "font-family": "var(--font-mono)", fill: "var(--pd-text)", "letter-spacing": -1 }, m.text ?? String(Math.round(m.value * 10) / 10));
  svgEl(s, "text", { x: cx, y: cy + 8, "text-anchor": "middle", "font-size": 12, fill: "var(--pd-muted)" }, vt("trên {max} điểm", { max: m.max }));
  // Nhãn thang nằm giữa hai đầu cung (cx ∓ r), không neo start (neo start: "0" lệch vào trong, số thang lố mép phải).
  const endLabel = { y: cy + sw / 2 + 16, "text-anchor": "middle", "font-size": 10, fill: "var(--pd-faint)", "font-family": "var(--font-mono)" };
  svgEl(s, "text", { x: cx - r, ...endLabel }, "0");
  svgEl(s, "text", { x: cx + r, ...endLabel }, String(m.max));
  const lg = h(body, "div", "display:flex;justify-content:center;gap:14px;font-size:10.5px;color:var(--pd-muted);margin-top:2px");
  legendSwatch(lg, "var(--pd-bad)", vt("Thấp"));
  legendSwatch(lg, "var(--pd-warn)", vt("Trung bình"));
  legendSwatch(lg, "var(--pd-ok)", vt("Tốt"));
}


