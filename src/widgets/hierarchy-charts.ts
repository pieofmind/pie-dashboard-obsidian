// #43 (ADR-0012) — nhóm phân cấp lên hợp đồng biểu đồ chung. dc-treemap / dc-sunburst / dc-decomp giữ id.
// Phương diện = tầng cha (Cây phân tích: nhánh), Breakdown = tầng con, 1 Chỉ số. Hình vẽ giữ hàm vẽ cũ.
import type { WidgetField } from "../registry";
import type { AggRow } from "../data/query";
import type { CollectionItem } from "../data/source-types";
import { groupLabel } from "../data/aggregate";
import { chartWidget, type ChartDef, type ChartModelCtx, type ModelResult } from "./chart-contract";
import { lifeCard, str } from "./life-kit";
import { firstSeen, byFirst } from "./special-charts";
import { fmtVnd } from "./life-models";
import * as M4 from "./dc-4-models";
import * as M5 from "./dc-5-models";
import * as M6 from "./dc-6-models";
import { paintTreemap } from "./dc-4-pack";
import { money, paintDecomp, vi } from "./dc-5-pack";
import { paintSunburst } from "./dc-6-pack";
import { vt } from "../i18n";

type Config = Record<string, unknown>;
const TITLE: WidgetField = { key: "title", label: vt("Tiêu đề (trống = tiêu đề mặc định)"), type: "text" };
const QUIET: WidgetField = { key: "quiet", label: vt("Gọn: ẩn nhãn loại và dòng mô tả"), type: "toggle" };
const NESTED = { dimensions: 1 as const, measures: [1, 1] as [number, number], supportsBreakdown: true, dimensionKind: "any" as const, measureNames: [vt("Giá trị")] };
const SAMPLE_ROW: AggRow[] = [{ dimension: "__all__", values: [1] }];
const titleOf = (c: Config, fb: string) => str(c.title, fb);
const empty = <T>(ctx: ChartModelCtx): ModelResult<T> => ({ kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" });
const labelOf = (r: AggRow) => r.label ?? r.dimension;

/** Hàng theo thứ tự bản ghi xuất hiện (như hàm cũ cộng từng bản ghi vào Map) — giữ thứ tự khi bằng nhau. */
export function ordered(rows: AggRow[], ctx: ChartModelCtx): AggRow[] {
  const dim = ctx.spec.dimension?.prop ?? "title";
  const bd = ctx.spec.breakdown?.prop;
  const key = (d: string, b?: string) => (bd ? `${d}\u0000${b ?? ""}` : d);
  const m0 = ctx.spec.measures[0];
  const keyOf = (it: CollectionItem) => key(groupLabel(it, dim), bd ? groupLabel(it, bd) : undefined);
  const seen = m0?.agg === "count" ? firstAny(ctx.items, keyOf) : firstSeen(ctx.items, m0, keyOf);
  if (!seen) return rows;
  return [...rows].sort((a, b) => byFirst(seen)(key(a.dimension, a.breakdown), key(b.dimension, b.breakdown)));
}

function firstAny(items: CollectionItem[] | undefined, keyOf: (it: CollectionItem) => string): Map<string, number> | undefined {
  if (!items) return undefined;
  const seen = new Map<string, number>();
  items.forEach((it, i) => seen.has(keyOf(it)) || seen.set(keyOf(it), i));
  return seen;
}

/* ---------- Bản đồ cây (treemap) ---------- */
type Rect = M4.TreeRect & { fill: string };

export const treemapChart: ChartDef<{ rects: Rect[] }> = {
  type: "dc-treemap",
  title: vt("Cơ cấu phân cấp"),
  icon: "layout-dashboard",
  desc: vt("Ô chữ nhật theo tỉ trọng: Phương diện = nhóm cha, Breakdown = nhóm con (tuỳ chọn), Chỉ số = giá trị (12 ô lớn nhất)"),
  defaultSize: { w: 4, h: 3 },
  group: "charts",
  data: NESTED,
  fields: [TITLE, QUIET],
  sample: SAMPLE_ROW,
  defaultSpec: () => ({ dimension: { prop: "department" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!ctx.items) {
      const n = new Set(M4.SAMPLE_TREEMAP.map((r) => r.color)).size;
      return { kind: "ok", model: { rects: M4.SAMPLE_TREEMAP.map((r) => ({ ...r, fill: ctx.color.label(r.color, n, r.label) })) } };
    }
    if (!rows.length) return empty(ctx);
    const leaves = ordered(rows, ctx)
      .map((r) => ({ g: labelOf(r), s: r.breakdown, v: r.values[0] ?? 0 }))
      .filter((l) => l.v > 0)
      .sort((a, b) => b.v - a.v)
      .slice(0, 12);
    const total = leaves.reduce((a, l) => a + l.v, 0);
    if (!total) return empty(ctx);
    const parents: string[] = [];
    for (const l of leaves) if (!parents.includes(l.g)) parents.push(l.g);
    const nodes = leaves.map((l) => ({ label: l.s ? `${l.g} · ${l.s}` : l.g, v: l.v, color: parents.indexOf(l.g), pct: `${Math.round((l.v / total) * 100)}%` }));
    const rects = M4.squarify(nodes, 0, 0, 300, 170).map((r) => ({ ...r, fill: ctx.color.label(r.color, parents.length, parents[r.color]) }));
    return { kind: "ok", model: { rects } };
  },
  paint(el, m, io) {
    paintTreemap(lifeCard(el, { title: titleOf(io.config, vt("Cơ cấu phân cấp")), icon: "layout-dashboard", type: vt("Bản đồ cây"), sub: vt("Ô chữ nhật lồng theo tỉ trọng"), cls: "pdw-dc-treemap" }), m.rects);
  },
};

/* ---------- Vòng phân cấp (sunburst) ---------- */
type Group = M6.SunGroup & { fill: string };

export const sunburstChart: ChartDef<{ groups: Group[] }> = {
  type: "dc-sunburst",
  title: vt("Tỉ trọng phân cấp (Sunburst)"),
  icon: "sun",
  desc: vt("Vòng trong = Phương diện (cha), vòng ngoài = Breakdown (con), Chỉ số = giá trị; 5 nhóm cha lớn nhất, phần dư gộp \"Khác\""),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: NESTED,
  fields: [TITLE, QUIET],
  sample: SAMPLE_ROW,
  defaultSpec: () => ({ dimension: { prop: "category" }, breakdown: { prop: "subcategory" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    const paint = (gs: M6.SunGroup[]) => gs.map((g, i) => ({ ...g, fill: ctx.color.label(i, gs.length, g.n) }));
    if (!ctx.items) return { kind: "ok", model: { groups: paint(M6.SAMPLE_SUNBURST) } };
    if (!rows.length) return empty(ctx);
    const acc = new Map<string, Map<string, number>>();
    let total = 0;
    for (const r of ordered(rows, ctx)) {
      const v = r.values[0];
      if (v === null || v === undefined || v <= 0) continue;
      const p = labelOf(r);
      const ch = acc.get(p) ?? new Map<string, number>();
      const c = r.breakdown ?? p;
      ch.set(c, (ch.get(c) ?? 0) + v);
      acc.set(p, ch);
      total += v;
    }
    if (!total) return empty(ctx);
    const groups = [...acc.entries()]
      .map(([n, m]) => ({ n, sum: [...m.values()].reduce((a, b) => a + b, 0), ch: [...m.entries()].sort((a, b) => b[1] - a[1]) }))
      .sort((a, b) => b.sum - a.sum);
    const top = groups.slice(0, 5);
    if (groups.length > 5) {
      const rest = groups.slice(5);
      top.push({ n: vt("Khác"), sum: rest.reduce((a, g) => a + g.sum, 0), ch: rest.map((g) => [g.n, g.sum] as [string, number]) });
    }
    return { kind: "ok", model: { groups: paint(top.map((g) => ({ n: g.n, v: Math.round((g.sum / total) * 100), ch: g.ch }))) } };
  },
  paint(el, m, io) {
    paintSunburst(lifeCard(el, { title: titleOf(io.config, vt("Tỉ trọng doanh thu phân cấp")), icon: "sun", type: vt("Vòng phân cấp"), sub: vt("Danh mục cha → con theo vòng tròn đồng tâm"), cls: "pdw-dc-sunburst" }), m.groups);
  },
};

/* ---------- Cây phân tích (decomp) ---------- */
export const decompChart: ChartDef<M5.DecompModel & { sample?: boolean }> = {
  type: "dc-decomp",
  title: vt("Cây phân tích"),
  icon: "git-branch",
  desc: vt("Phân rã Chỉ số theo tầng: gốc = tổng, nhánh = Phương diện (5 nhánh lớn nhất) + % so tổng"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: { dimensions: 1, measures: [1, 1], dimensionKind: "any", measureNames: [vt("Giá trị")] },
  fields: [
    TITLE,
    QUIET,
    { key: "rootLabel", label: vt("Nhãn gốc"), type: "text", placeholder: vt("Tổng doanh thu"), group: "style" },
    { key: "format", label: vt("Định dạng số"), type: "select", options: ["vnd", "số"] /* i18n-ignore: giá trị lưu trong cấu hình */, optionLabels: { vnd: vt("Tiền (₫)"), số: vt("Số") }, group: "style" },
  ],
  sample: SAMPLE_ROW,
  defaultSpec: () => ({ dimension: { prop: "region" }, measures: [{ agg: "sum", prop: "revenue" }] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { ...M5.SAMPLE_DECOMP, sample: true } };
    const acc = ordered(rows, ctx).filter((r) => r.values[0] !== null && r.values[0] !== undefined);
    if (!acc.length) return empty(ctx);
    const total = acc.reduce((a, r) => a + (r.values[0] as number), 0);
    const children = acc
      .map((r) => ({ label: labelOf(r), value: r.values[0] as number, pct: total ? Math.round(((r.values[0] as number) / total) * 100) : 0 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
    return { kind: "ok", model: { root: str(ctx.config.rootLabel, vt("Tổng doanh thu")), total, children } };
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Cây phân tích")), icon: "git-branch", type: vt("Cây phân rã"), sub: vt("Phân rã chỉ số theo tầng"), cls: "pdw-dc-decomp" });
    paintDecomp(body, m, m.sample ? fmtVnd : io.config.format === "số" ? vi : money); // i18n-ignore: giá trị lưu trong cấu hình
  },
};

export const hierarchyChartWidgets = [
  { ...chartWidget(treemapChart), hugContent: true },
  { ...chartWidget(sunburstChart), hugContent: true },
  { ...chartWidget(decompChart), hugContent: true },
];
