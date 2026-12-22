// #37 (ADR-0012) — Kiểu Tròn trên hợp đồng biểu đồ chung: gộp donut / dc-donut / dc-pie. 1 Phương diện, 1 Chỉ số.
// Hình (donut, pie, và 6 biến thể vòng của donut-styles) là MỘT ô Kiểu dáng `shape`. Màu đi qua Vai trò (seriesColor).
import type { WidgetField } from "../registry";
import { chartWidget, NO_ZOOM_REASON, SORT_CHANGE_FIELD, zoomField, type ChartDef } from "./chart-contract";
import { polar } from "./chart-primitives";
import { DONUT_STYLES, paintDonutStyle, pickable } from "./donut-styles";
import { svgEl, svgIn } from "./dc-kit";
import { h, lifeCard, mono, str } from "./life-kit";
import { vt } from "../i18n";

export const PIE_SHAPES = ["donut", "pie", ...DONUT_STYLES] as const;

interface PieSeg { key: string; label: string; value: number; pct: number; v: string; color: string }
export interface PieModel { shape: string; segs: PieSeg[]; total: string; caption: string }

const FIELDS: WidgetField[] = [
  { key: "title", label: vt("Tiêu đề"), type: "text" },
  { key: "shape", label: vt("Hình (donut · pie · biến thể vòng)"), type: "select", options: [...PIE_SHAPES], optionLabels: { donut: vt("Donut (vòng)"), pie: vt("Pie (bánh)") }, group: "style" },
  { key: "caption", label: vt("Chữ dưới tổng"), type: "text", placeholder: vt("tổng"), group: "style" },
  { key: "focus", label: vt("Nhóm trọng tâm (hình trọng tâm)"), type: "text", group: "style" },
  { key: "allowCrossFilter", label: vt("Cho phép lọc chéo"), type: "toggle" },
  SORT_CHANGE_FIELD,
  zoomField(NO_ZOOM_REASON),
];

/** Làm tròn phần trăm từng lát; hình pie bù chênh vào lát lớn nhất để tổng đúng 100 (như dc-pie cũ). */
function percents(values: number[], total: number, fixTo100: boolean): number[] {
  const pct = values.map((v) => Math.round((v / total) * 100));
  if (fixTo100 && pct.length) pct[0] += 100 - pct.reduce((a, b) => a + b, 0);
  return pct;
}

function legend(wrap: HTMLElement, m: PieModel, pick: ((v: string) => void) | null, active: (v: string) => boolean): void {
  const lg = h(wrap, "div", "flex:1;display:flex;flex-direction:column;gap:9px");
  m.segs.forEach((s, i) => {
    const row = h(lg, "div", "display:flex;align-items:center;gap:8px;font-size:12px", undefined, "pdw-donut-row" + (active(s.key) ? " is-active" : ""));
    h(row, "span", `width:9px;height:9px;border-radius:calc(3 * var(--pd-ru));background:${s.color};flex:0 0 auto`);
    h(row, "span", "flex:1;color:var(--pd-muted)", s.label, "pdw-donut-name");
    mono(h(row, "b", "", `${s.pct}%`));
    pickable(row, s.key, s.label, pick);
  });
}

function paintRing(body: HTMLElement, m: PieModel, pick: ((v: string) => void) | null, active: (v: string) => boolean): void {
  const wrap = h(body, "div", "display:flex;align-items:center;gap:18px");
  const R = 46;
  const C = 2 * Math.PI * R;
  const s = svgIn(wrap, 128, 128, "flex:0 0 auto;width:128px;height:128px");
  svgEl(s, "circle", { cx: 64, cy: 64, r: R, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 15 });
  const anyActive = m.segs.some((g) => active(g.key));
  let off = 0;
  m.segs.forEach((g, i) => {
    const len = (g.pct / 100) * C;
    const seg = svgEl(s, "circle", { cx: 64, cy: 64, r: R, fill: "none", stroke: g.color, "stroke-width": 15, "stroke-dasharray": `${len.toFixed(2)} ${(C - len).toFixed(2)}`, "stroke-dashoffset": (-off).toFixed(2), transform: "rotate(-90 64 64)" });
    if (anyActive && !active(g.key)) seg.setAttribute("opacity", "0.35");
    pickable(seg, g.key, g.label, pick);
    off += len;
  });
  svgEl(s, "text", { x: 64, y: 60, "text-anchor": "middle", "font-size": 18, "font-weight": 800, "font-family": "var(--font-mono)", fill: "var(--pd-text)" }, m.total);
  if (m.caption) svgEl(s, "text", { x: 64, y: 77, "text-anchor": "middle", "font-size": 9, fill: "var(--pd-muted)" }, m.caption);
  legend(wrap, m, pick, active);
}

function paintPie(body: HTMLElement, m: PieModel, pick: ((v: string) => void) | null, active: (v: string) => boolean): void {
  const wrap = h(body, "div", "display:flex;align-items:center;gap:18px");
  const s = svgIn(wrap, 128, 128, "flex:0 0 auto;width:128px;height:128px");
  const cx = 64, cy = 64, r = 56;
  const anyActive = m.segs.some((g) => active(g.key));
  let a = 0;
  m.segs.forEach((g, i) => {
    const a1 = a + (g.pct / 100) * 360;
    const [x0, y0] = polar(cx, cy, r, a);
    const [x1, y1] = polar(cx, cy, r, Math.min(a1, a + 359.99));
    const d = `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${a1 - a > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
    const slice = svgEl(s, "path", { d, fill: g.color, stroke: "var(--pd-card-bg)", "stroke-width": 1.5 });
    if (anyActive && !active(g.key)) slice.setAttribute("opacity", "0.35");
    pickable(slice, g.key, g.label, pick);
    a = a1;
  });
  legend(wrap, m, pick, active);
}

/** Định nghĩa Tròn trên hợp đồng. Kiểu id giữ "donut" để widget/pack cũ không phải đổi chỗ. */
export const pieChart: ChartDef<PieModel> = {
  type: "donut",
  title: vt("Tròn"),
  icon: "pie-chart",
  desc: vt("Tỉ trọng theo nhóm — donut hoặc pie, kèm chú thích %"),
  defaultSize: { w: 4, h: 3 },
  group: "charts",
  data: { dimensions: 1, measures: [1, 1], supportsBreakdown: false, dimensionKind: "any" },
  fields: FIELDS,
  sample: [{ dimension: vt("Ăn uống"), values: [32] }, { dimension: vt("Nhà ở"), values: [24] }, { dimension: vt("Đi lại"), values: [14] }, { dimension: vt("Khác"), values: [30] }],
  defaultSpec: () => ({ dimension: { prop: "status" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
    const kept = rows.filter((r) => typeof r.values[0] === "number" && r.values[0] > 0);
    const total = kept.reduce((a, r) => a + (r.values[0] as number), 0);
    if (!total) return { kind: "empty", reason: "allNull" };
    const c = ctx.config;
    const shape = PIE_SHAPES.includes(c.shape as never) ? String(c.shape) : "donut";
    const pct = percents(kept.map((r) => r.values[0] as number), total, shape === "pie");
    const caption = typeof c.caption === "string" ? c.caption : ctx.spec.measures[0]?.agg === "count" ? vt("mục") : "";
    return {
      kind: "ok",
      model: { shape, total: ctx.format(total), caption, segs: kept.map((r, i) => ({ key: r.dimension, label: r.label ?? r.dimension, value: r.values[0] as number, pct: pct[i], v: ctx.format(r.values[0]), color: ctx.color.label(i, kept.length, r.label ?? r.dimension) })) },
    };
  },
  paint(el, m, io) {
    const c = io.config;
    const body = lifeCard(el, { title: str(c.title, vt("Tỉ trọng theo nhóm")), icon: "pie-chart", type: m.shape === "pie" ? vt("Tròn") : vt("Vành khuyên"), sub: "", cls: "pdw-lp-donut" });
    const prop = (c.dataSpec as { dimension?: { prop?: string } } | undefined)?.dimension?.prop;
    const pick = io.crossFilter ?? null;
    const active = (v: string) => io.isSelected(v);
    if (m.shape === "pie") return paintPie(body, m, pick, active);
    if (m.shape === "donut") return paintRing(body, m, pick, active);
    paintDonutStyle(body, m, m.shape, prop === "status", str(c.focus, ""), { pick, active });
  },
};

export const contractPie = chartWidget(pieChart);
