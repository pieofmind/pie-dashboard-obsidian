import { h, mono } from "./life-kit";
import { fmtGrouped, svgEl, svgIn } from "./dc-kit";
import { NO_DATA_FILL, VN_PROVINCES, tierColor, type ProvinceMap } from "./vn-map";
import { VN_ISLANDS, VN_MAP_PATHS, VN_MAP_VIEWBOX } from "./vn-map-data";
import { fmtVnd } from "./life-models";
import * as M from "./dc-5-models";
import { vt } from "../i18n";

/* ============================================================
   Data & Charts nhóm 5 — thẻ 33–39 của gallery Data & Charts:
   wMatrixTable / wDataBarTable / wHeatTable / wMap / wDecompTree /
   wKeyInfluencers / wFunnel. Style chép nguyên prototype (inline).
   ============================================================ */

const TH = "color:var(--pd-faint);font-family:var(--font-mono);font-size:9px;text-transform:uppercase;letter-spacing:.05em";
export const vi = (n: number) => fmtGrouped(Math.round(n));
/** Tiền: ≥1 triệu rút gọn như prototype (₫8.4B / ₫3.1M); nhỏ hơn ghi đủ ("₫8 000") thay vì "₫8K". */
export const money = (n: number) => (Math.abs(n) >= 1e6 ? fmtVnd(n) : `${n < 0 ? "-" : ""}₫${fmtGrouped(Math.round(Math.abs(n)))}`);

/** Bảng + hàng tiêu đề mono (khung chung của 3 widget bảng). */
function table(body: HTMLElement, fontSize = "font-size:12px"): { head: HTMLTableRowElement; tbody: HTMLTableSectionElement } {
  const t = h(body, "table", `width:100%;border-collapse:collapse;line-height:inherit;${fontSize}`);
  const head = h(h(t, "thead"), "tr", TH);
  return { head, tbody: h(t, "tbody") };
}
const th = (row: HTMLElement, text: string, style: string) => h(row, "th", `font-weight:500;${style}`, text);

/* ---------- 33. Ma trận (pivot) ---------- */
const PIVOT_OPEN_MAX = 12;
export function paintPivot(body: HTMLElement, m: M.PivotModel): void {
  const { head, tbody } = table(body);
  th(head, vt("Khu vực"), "text-align:left;padding:0 0 8px");
  m.cols.forEach((c) => th(head, c, "text-align:right;padding:0 0 8px 10px"));
  const cells = (tr: HTMLElement, vals: number[], style: string, texts?: string[]) => vals.forEach((v, i) => mono(h(tr, "td", style, texts?.[i] ?? fmtGrouped(v, Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2))));
  // Nhiều dòng con → mặc định thu gọn (bấm dòng nhóm để mở); ít thì mở sẵn như prototype.
  const startOpen = m.groups.reduce((n, g) => n + g.sub.length, 0) <= PIVOT_OPEN_MAX;
  m.groups.forEach((g) => {
    const tr = h(tbody, "tr", "border-top:1px solid var(--pd-hair);background:var(--pd-card-2);cursor:pointer");
    const name = h(tr, "td", "padding:7px 0;font-weight:600");
    const chev = h(name, "span", "display:inline-block;width:12px;color:var(--pd-faint);font-size:10px");
    name.appendText(g.g);
    cells(tr, g.tot, "padding:7px 0 7px 10px;text-align:right;font-weight:700", g.totTexts);
    const subs = g.sub.map(([label, vals], si) => {
      const sr = h(tbody, "tr", "border-top:1px solid var(--pd-hair)");
      h(sr, "td", "padding:7px 0 7px 16px;color:var(--pd-muted)", label);
      cells(sr, vals, "padding:7px 0 7px 10px;text-align:right", g.subTexts?.[si]);
      return sr;
    });
    const set = (open: boolean) => {
      chev.setText(open ? "▾" : "▸");
      tr.setAttribute("aria-expanded", String(open));
      subs.forEach((sr) => (sr.style.display = open ? "" : "none"));
    };
    set(startOpen);
    tr.onclick = () => set(tr.getAttribute("aria-expanded") !== "true");
  });
  const gr = h(tbody, "tr", "border-top:2px solid var(--pd-accent)");
  h(gr, "td", "padding:8px 0;font-weight:700;color:var(--pd-accent)", vt("Tổng cộng"));
  cells(gr, m.grand, "padding:8px 0 8px 10px;text-align:right;font-weight:700;color:var(--pd-accent)", m.grandTexts);
}
/* ---------- 34. Bảng thanh dữ liệu ---------- */
export function paintDataBar(body: HTMLElement, m: M.DataBarModel, valueLabel: string): void {
  const { head, tbody } = table(body);
  th(head, vt("Khu vực"), "text-align:left;padding:0 0 9px");
  th(head, valueLabel, "text-align:left;padding:0 0 9px 10px");
  th(head, "Δ", "text-align:right;padding:0 0 9px 10px");
  const mx = Math.max(1, ...m.rows.map((r) => r.value));
  m.rows.forEach((r) => {
    const tr = h(tbody, "tr", "border-top:1px solid var(--pd-hair)");
    h(tr, "td", "padding:9px 0", r.label);
    const wrap = h(h(tr, "td", "padding:9px 0 9px 10px"), "div", "display:flex;align-items:center;gap:9px");
    const bar = h(wrap, "span", "flex:1;height:16px;border-radius:calc(4 * var(--pd-ru));background:color-mix(in srgb,var(--pd-accent) 18%,transparent);position:relative;overflow:hidden;max-width:130px");
    h(bar, "span", `position:absolute;inset:0;width:${((r.value / mx) * 100).toFixed(1)}%;background:var(--pd-accent);border-radius:calc(4 * var(--pd-ru))`);
    mono(h(wrap, "b", "font-size:11px;white-space:nowrap", r.text ?? vi(r.value)));
    const neg = r.delta.startsWith("-");
    mono(h(tr, "td", `padding:9px 0 9px 10px;text-align:right;color:${r.delta === "—" ? "var(--pd-faint)" : neg ? "var(--pd-muted)" : "var(--pd-accent)"}`, r.delta));
  });
}

/* ---------- 35. Bảng nhiệt điều kiện ---------- */
export function paintHeatTable(body: HTMLElement, m: M.HeatTableModel, scale: number[]): void {
  const { head, tbody } = table(body, "");
  th(head, vt("Chỉ số"), "text-align:left;padding:0 8px 8px 0");
  m.cols.forEach((c) => th(head, c, "padding:0 0 8px"));
  m.rows.forEach((r, ri) => {
    const tr = h(tbody, "tr");
    h(tr, "td", "padding:4px 8px 4px 0;font-size:12px;white-space:nowrap", r.label);
    r.values.forEach((raw, ci) => {
      const td = h(tr, "td", "padding:4px");
      if (raw === null) return void h(td, "div", "border-radius:calc(5 * var(--pd-ru));padding:9px 0;text-align:center;font-size:11px;color:var(--pd-faint)", "—");
      const v = Math.max(0, Math.min(1, raw / scale[ri]));
      const col = v > 0.66 ? "var(--pd-ok)" : v > 0.4 ? "var(--pd-warn)" : "var(--pd-bad)";
      mono(h(td, "div", `border-radius:calc(5 * var(--pd-ru));padding:9px 0;text-align:center;font-size:11px;background:color-mix(in srgb,${col} ${Math.round(28 + v * 46)}%,transparent);color:var(--pd-text)`, r.texts?.[ci] ?? String(Math.round(raw * 10) / 10)));
    });
  });
}
/* ---------- 36. Doanh thu theo vùng (tile map) ---------- */
export function paintMap(body: HTMLElement, m: M.MapModel): void {
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(5,1fr);gap:6px;max-width:180px;margin:0 auto");
  for (let idx = 0; idx < 30; idx++) {
    const t = M.MAP_TILES.find(([col, row]) => col === idx % 5 && row === Math.floor(idx / 5));
    if (!t) {
      h(grid, "div", "aspect-ratio:1");
      continue;
    }
    const lv = m.level[t[2]] ?? 0;
    const tile = h(grid, "div", `aspect-ratio:1;border-radius:calc(6 * var(--pd-ru));background:color-mix(in srgb,var(--pd-accent) ${Math.round(lv * 100)}%,var(--pd-card-2));display:grid;place-items:center;font-size:9px;font-weight:600;color:${lv > 0.55 ? "var(--pd-text)" : "var(--pd-muted)"}`, t[2]);
    tile.setAttribute("aria-label", t[3]);
  }
  const legend = h(body, "div", "display:flex;align-items:center;gap:8px;margin-top:12px;font-size:10.5px;color:var(--pd-muted)");
  h(legend, "span", "", vt("Thấp"));
  h(legend, "span", "flex:1;height:8px;border-radius:99px;background:linear-gradient(90deg,var(--pd-card-2),var(--pd-accent))");
  h(legend, "span", "", "Cao");
  // Vùng không có ô trên lưới: liệt kê để không mất số liệu.
  m.others.slice(0, 6).forEach((o) => {
    const row = h(body, "div", "display:flex;justify-content:space-between;font-size:11px;color:var(--pd-muted);padding:5px 0;border-top:1px solid var(--pd-hair);margin-top:6px");
    h(row, "span", "", o.label);
    mono(h(row, "b", "color:var(--pd-text)", o.text ?? vi(o.value)));
  });
}
/* ---------- 36b. Bản đồ Việt Nam 34 tỉnh, tô nhiệt ---------- */
export function paintVnMap(body: HTMLElement, m: ProvinceMap): void {
  const [w, hh] = VN_MAP_VIEWBOX;
  // Khung lấp phần thân còn lại (thẻ giữ chiều cao ô, không hug) → SVG co/giãn vừa khung, viewBox giữ tỉ lệ.
  const frame = h(body, "div", "flex:1 1 auto;min-height:0;display:flex");
  const s = svgIn(frame, w, hh, "width:100%;height:100%;display:block");
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", vt("Bản đồ Việt Nam theo tỉnh/thành"));
  const fillOf = (code: string) => (m.values[code] ? tierColor(m.values[code].tier) : NO_DATA_FILL);
  for (const [code, p] of Object.entries(VN_MAP_PATHS)) {
    const path = svgEl(s, "path", { d: p.d, fill: fillOf(code), stroke: "var(--background-primary)", "stroke-width": 0.5, "stroke-linejoin": "round", "data-prov": code });
    svgEl(path, "title", {}, `${VN_PROVINCES[code]}: ${m.values[code]?.text ?? vt("Không có dữ liệu")}`);
  }
  for (const isl of [VN_ISLANDS.hoangSa, VN_ISLANDS.truongSa]) {
    const g = svgEl(s, "g", { fill: fillOf(isl.owner) });
    svgEl(g, "title", {}, `${isl.label} (${VN_PROVINCES[isl.owner]}): ${m.values[isl.owner]?.text ?? vt("Không có dữ liệu")}`);
    isl.dots.forEach(([x, y]) => svgEl(g, "circle", { cx: x, cy: y, r: 1.4, "data-island": isl.owner }));
    // Nhãn trên cụm, canh phải theo chấm xa nhất để không tràn mép viewBox.
    const xs = isl.dots.map(([x]) => x);
    const ys = isl.dots.map(([, y]) => y);
    svgEl(s, "text", { x: Math.max(...xs), y: Math.min(...ys) - 4, "font-size": 7, "text-anchor": "end", fill: "var(--pd-muted)" }, isl.label);
  }
  const legend = h(body, "div", "flex:none;display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:10px;font-size:10.5px;color:var(--pd-muted)");
  h(legend, "span", "", vt("Thấp"));
  [1, 2, 3, 4, 5].forEach((t) => h(legend, "span", `width:14px;height:8px;border-radius:calc(2 * var(--pd-ru));background:${tierColor(t)}`));
  h(legend, "span", "", "Cao");
  h(legend, "span", `width:14px;height:8px;border-radius:calc(2 * var(--pd-ru));margin-left:8px;background:${NO_DATA_FILL}`);
  h(legend, "span", "", vt("Không có dữ liệu"));
  // Vùng không khớp tỉnh nào: liệt kê (3 dòng, còn lại đếm) để không mất số liệu mà không chiếm chỗ bản đồ.
  m.others.slice(0, 3).forEach((o) => {
    const row = h(body, "div", "flex:none;display:flex;justify-content:space-between;font-size:11px;color:var(--pd-muted);padding:5px 0;border-top:1px solid var(--pd-hair);margin-top:6px");
    h(row, "span", "", o.label);
    mono(h(row, "b", "color:var(--pd-text)", o.text));
  });
  if (m.others.length > 3) h(body, "div", "flex:none;font-size:10.5px;color:var(--pd-faint);margin-top:4px", vt("và {v0} vùng khác không khớp tỉnh/thành", { v0: m.others.length - 3 }));
}
/* ---------- 37. Cây phân tích ---------- */
function decompNode(parent: HTMLElement, label: string, value: string, pct: string, on: boolean): void {
  const n = h(parent, "div", `border:1px solid ${on ? "var(--pd-accent)" : "var(--pd-hair)"};background:${on ? "color-mix(in srgb,var(--pd-accent) 12%,var(--pd-card-2))" : "var(--pd-card-2)"};border-radius:calc(8 * var(--pd-ru));padding:9px 12px`);
  h(n, "div", "font-size:10.5px;color:var(--pd-muted);margin-bottom:2px", label);
  const row = h(n, "div", "display:flex;align-items:baseline;gap:6px");
  mono(h(row, "b", "font-size:15px", value));
  if (pct) h(row, "span", "font-size:10px;color:var(--pd-faint)", pct);
}
export function paintDecomp(body: HTMLElement, m: M.DecompModel, fmt: (n: number) => string): void {
  const chH = 52;
  const gap = 10;
  const svgH = m.children.length * chH + (m.children.length - 1) * gap;
  const cy = svgH / 2;
  const wrap = h(body, "div", "display:flex;align-items:center;gap:6px");
  decompNode(h(wrap, "div", "flex:0 0 auto"), m.root, fmt(m.total), "", true);
  const svg = wrap.createSvg("svg", { attr: { width: 28, height: svgH } });
  svg.addClass("pd-u-noflex");
  m.children.forEach((_, i) => {
    const yy = chH / 2 + i * (chH + gap);
    svgEl(svg, "path", { d: `M0 ${cy} C 14 ${cy}, 14 ${yy}, 28 ${yy}`, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 1.5 });
  });
  const col = h(wrap, "div", `flex:1;display:flex;flex-direction:column;gap:${gap}px`);
  m.children.forEach((ch) => decompNode(col, ch.label, fmt(ch.value), `${ch.pct}%`, false));
}
/* ---------- 38. Yếu tố ảnh hưởng chính ---------- */
export function paintInfluence(body: HTMLElement, m: M.InfluenceModel, outcome: string, firstLower: boolean): void {
  const top = m.factors[0];
  const insight = h(body, "div", "font-size:12px;color:var(--pd-muted);margin-bottom:14px;line-height:1.5");
  insight.appendText(vt("Khi "));
  h(insight, "b", "color:var(--pd-text)", firstLower ? top.label.charAt(0).toLowerCase() + top.label.slice(1) : top.label);
  insight.appendText(vt(", khả năng {outcome} {v1} ", { outcome, v1: top.lift >= 1 ? vt("tăng") : vt("giảm còn") }));
  h(insight, "b", "color:var(--pd-accent)", `${top.lift}×`);
  const mx = Math.max(2.6, ...m.factors.map((f) => f.lift * 1.08));
  m.factors.forEach((f, i) => {
    const row = h(body, "div", `display:flex;align-items:center;gap:11px;${i < m.factors.length - 1 ? "margin-bottom:11px" : ""}`);
    h(row, "span", "flex:1;font-size:11.5px", f.label);
    const track = h(row, "span", "width:120px;height:8px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
    h(track, "span", `display:block;height:100%;width:${((f.lift / mx) * 100).toFixed(0)}%;background:var(--pd-accent);border-radius:99px`);
    mono(h(row, "b", "width:32px;text-align:right;font-size:11px", `${f.lift}×`));
  });
}
/* ---------- 39. Phễu ---------- */
const FUNNEL_COLORS = ["var(--pd-t1)", "var(--pd-t2)", "var(--pd-t3)", "var(--pd-t4)", "var(--pd-t5)"];
export function paintFunnel(body: HTMLElement, m: M.FunnelModel): void {
  const mx = Math.max(1, m.stages[0]?.count ?? 1);
  m.stages.forEach((s, i) => {
    const prev = i > 0 ? m.stages[i - 1].count : 0;
    const conv = i > 0 ? (prev ? Math.round((s.count / prev) * 100) : 0) : 100;
    const wrap = h(body, "div", i < m.stages.length - 1 ? "margin-bottom:8px" : "");
    const top = h(wrap, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;font-size:11.5px");
    h(top, "span", "font-weight:600", s.label);
    const val = mono(h(top, "span", "color:var(--pd-muted)", (s.text ?? vi(s.count)) + " "));
    h(val, "b", `color:${i > 0 && conv < 50 ? "var(--pd-warn)" : "var(--pd-ok)"};margin-left:6px`, `${conv}%`);
    const color = FUNNEL_COLORS[i % FUNNEL_COLORS.length];
    h(h(wrap, "div", "display:flex;justify-content:center"), "div", `width:${(s.count / mx) * 100}%;height:24px;background:linear-gradient(90deg,${color},color-mix(in srgb,${color} 70%,transparent));border-radius:calc(4 * var(--pd-ru));transition:width .5s`);
  });
}

