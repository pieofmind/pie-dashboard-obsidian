// #38 (ADR-0012) — ba Kiểu dc-* cuối lên hợp đồng biểu đồ chung, GIỮ id Kiểu:
// dc-combo (Cột + đường: 2 Chỉ số, trục ngày hoặc Phương diện), dc-pivot (Ma trận: Phương diện × Breakdown × Cột —
// trục Cột là phần mở rộng `DataSpec.column` của hợp đồng, chỉ Kiểu khai `supportsColumn` nhận), dc-kpi-tiles (Ô KPI,
// nhóm Số liệu: số gộp bằng aggregate(), chữ đơn vị/Δ đọc từ bản ghi qua `ctx.items`). Hình vẽ giữ hàm vẽ của Kiểu cũ.
import type { WidgetField } from "../registry";
import type { AggRow } from "../data/query";
import { dateBucketKeys } from "../data/query";
import { groupLabel } from "../data/aggregate";
import { readProp } from "../data/derived-props";
import { todayLocalYmd } from "../data/local-date";
import type { CollectionItem, DataSpec, DateGranularity } from "../data/source-types";
import { chartSpecOf, chartWidget, zoomField, type ChartDef, type ChartModelCtx } from "./chart-contract";
import { textZoom, zoomFromDrag } from "../data/zoom";
import { attachDragSelect } from "./zoom-drag";
import { h, lifeCard, str } from "./life-kit";
import { chartSize, parseComboShow, periodKeys, rankCategories, type ComboGranularity, type ComboSeries, type ComboSort } from "./combo-series";
import { SAMPLE_COMBO } from "./dc-4-models";
import { pivotTexts, SAMPLE_PIVOT, type PivotModel } from "./dc-5-models";
import { fmtNum, SAMPLE_TILES, type KpiRow } from "./dc-1-models";
import { paintCombo } from "./dc-4-pack";
import { paintPivot } from "./dc-5-pack";
import { paintTiles } from "./dc-1-pack";
import { vt } from "../i18n";

const TITLE: WidgetField = { key: "title", label: vt("Tiêu đề (trống = tiêu đề mặc định)"), type: "text" };
const QUIET: WidgetField = { key: "quiet", label: vt("Gọn: ẩn nhãn loại và dòng mô tả"), type: "toggle" };
const titleOf = (c: Record<string, unknown>, fb: string) => str(c.title, fb);
const emptyOf = (n: number) => ({ kind: "empty" as const, reason: n ? ("allNull" as const) : ("noRows" as const) });

/** Bản ghi có số đọc được ở `prop` (cùng cách aggregate() bỏ giá trị thiếu/không phải số). */
export function hasNum(it: CollectionItem, prop: string | undefined): boolean {
  const raw = prop ? readProp(it.properties, prop) : undefined;
  return raw !== undefined && raw !== null && raw !== "" && Number.isFinite(Number(raw));
}

/** Bản ghi có số cho Chỉ số `m`. Đếm và Chỉ số công thức không đọc một prop của bản ghi → mọi bản ghi đều tính. Không có Chỉ số → false. */
export function measureHasNum(it: CollectionItem, m: DataSpec["measures"][number] | undefined): boolean {
  if (!m) return false;
  return m.agg === "count" || !m.prop || hasNum(it, m.prop);
}

/** Thứ tự xuất hiện đầu tiên của khoá trong các bản ghi có số cho Chỉ số `m` (thứ tự file như Kiểu cũ); không có bản ghi → undefined. */
export function firstSeen(items: CollectionItem[] | undefined, m: DataSpec["measures"][number] | undefined, keyOf: (it: CollectionItem) => string): Map<string, number> | undefined {
  if (!items) return undefined;
  const seen = new Map<string, number>();
  items.forEach((it, i) => {
    if (!measureHasNum(it, m)) return;
    const k = keyOf(it);
    if (!seen.has(k)) seen.set(k, i);
  });
  return seen;
}
export const byFirst = (seen: Map<string, number> | undefined) => (a: string, b: string) => (seen ? (seen.get(a) ?? Infinity) - (seen.get(b) ?? Infinity) : 0);

/* ---------- Cột + đường ---------- */
const GRANS: ComboGranularity[] = ["day", "week", "month"];
const SORTS: ComboSort[] = ["bar-desc", "bar-asc", "label"];
const intIn = (v: unknown, fb: number, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : fb;
};

/** Kỳ cố định (cũ → mới) cùng khoá aggregate() sinh ra: ngày/tuần/tháng nhãn như combo cũ, mức khác nhãn = khoá. */
function comboPeriods(g: DateGranularity, n: number): Array<{ key: string; label: string }> {
  if ((GRANS as string[]).includes(g)) return periodKeys(todayLocalYmd(), g as ComboGranularity, n);
  return dateBucketKeys(n, g).map((k) => ({ key: k, label: k }));
}

/** Kỳ ngày → thêm khoá kỳ (cũ → mới) để Thu phóng kéo chọn theo mốc; Phương diện nhóm không có `keys`. */
export type ComboModel = ComboSeries & { keys?: string[] };

const comboDefaultSpec = () => {
  const bar = { agg: "sum" as const, prop: "revenue" };
  const line = { agg: "avg" as const, prop: "roas" };
  return { dimension: { prop: "date", granularity: "month" as const }, measures: [bar, line] };
};
/** #56 — chỉ phóng được khi Phương diện là ngày (có mức gộp thời gian). */
const comboZoomable = (c: Record<string, unknown>): boolean => !!chartSpecOf(c, comboDefaultSpec).dimension?.granularity;

export const comboChart: ChartDef<ComboModel> = {
  type: "dc-combo",
  title: vt("Doanh thu × hiệu quả"),
  icon: "bar-chart",
  desc: vt("Cột = Chỉ số 1, đường = Chỉ số 2 (hai đơn vị trên một khung); Phương diện ngày (N kỳ gần nhất) hoặc nhóm (cắt Top N ở mục Hiển thị)"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: { dimensions: 1, measures: [2, 2], dimensionKind: "any" },
  zoomable: comboZoomable,
  fields: [
    TITLE,
    QUIET,
    zoomField((c) => (comboZoomable(c) ? undefined : vt("Phương diện không phải ngày — không có trục thời gian để phóng to"))),
    { key: "barLabel", label: vt("Nhãn cột"), type: "text", placeholder: vt("Doanh thu (triệu)"), group: "style" },
    { key: "lineLabel", label: vt("Nhãn đường"), type: "text", placeholder: "ROAS (×)", group: "style" },
    { key: "periods", label: vt("Số kỳ gần nhất khi Phương diện là ngày (1–24, mặc định 6)"), type: "number", placeholder: "6", group: "style" },
    { key: "sort", label: vt("Sắp xếp nhóm"), type: "select", options: [...SORTS], optionLabels: { "bar-desc": vt("Cột giảm dần"), "bar-asc": vt("Cột tăng dần"), label: vt("Theo tên") }, group: "style" },
    { key: "showLabels", label: vt("Hiện nhãn số trên cột và đường"), type: "toggle", group: "style" },
    { key: "numFormat", label: vt("Cách hiện số"), type: "select", options: ["compact", "full"], optionLabels: { compact: vt("Gọn"), full: vt("Đầy đủ") }, group: "style" },
    { key: "barLabelPos", label: vt("Vị trí nhãn cột"), type: "select", options: ["outside", "inside-top", "inside-bottom"], optionLabels: { outside: vt("Trên đỉnh"), "inside-top": vt("Trong, sát đỉnh"), "inside-bottom": vt("Trong, sát chân") }, group: "style" },
    { key: "lineLabelPos", label: vt("Vị trí nhãn đường"), type: "select", options: ["above", "below"], optionLabels: { above: vt("Trên điểm"), below: vt("Dưới điểm") }, group: "style" },
    { key: "labelOutline", label: vt("Viền chữ nhãn"), type: "select", options: ["auto", "contrast", "none"], optionLabels: { auto: vt("Theo nền thẻ"), contrast: vt("Viền nổi"), none: vt("Không viền") }, group: "style" },
  ],
  sample: dateBucketKeys(6, "month").map((k, i) => ({ dimension: k, values: [SAMPLE_COMBO.bars[i], SAMPLE_COMBO.line[i]] })),
  defaultSpec: comboDefaultSpec,
  model(rows, ctx) {
    if (!rows.length) return emptyOf(ctx.itemCount);
    const c = ctx.config;
    const g = ctx.spec.dimension?.granularity;
    let m: ComboModel;
    if (g) {
      const by = new Map(rows.map((r) => [r.dimension, r]));
      const all = comboPeriods(g, intIn(c.periods, 6, 24));
      // #56 — Thu phóng cắt các kỳ cố định; đoạn lạc ngoài (<2 kỳ) → toàn cảnh.
      const z = textZoom(ctx.zoom);
      const cut = z ? all.filter((p) => p.key >= z.from && p.key <= z.to) : all;
      const ps = cut.length >= 2 ? cut : all;
      m = { periods: ps.map((p) => p.label), bars: ps.map((p) => by.get(p.key)?.values[0] ?? 0), line: ps.map((p) => by.get(p.key)?.values[1] ?? 0), keys: ps.map((p) => p.key) };
    } else {
      const sort = SORTS.includes(c.sort as ComboSort) ? (c.sort as ComboSort) : "bar-desc";
      m = rankCategories(rows.map((r) => ({ label: r.label ?? r.dimension, bar: r.values[0] ?? 0, line: r.values[1] ?? 0 })), sort, Infinity); // Top N do mục Hiển thị chung cắt trong aggregate()
    }
    return m.bars.some((v) => v) || m.line.some((v) => v) ? { kind: "ok", model: m } : { kind: "empty", reason: "allNull" };
  },
  paint(el, m, io) {
    const c = io.config;
    const body = lifeCard(el, { title: titleOf(c, vt("Doanh thu × hiệu quả")), icon: "bar-chart", type: vt("Cột + đường"), sub: vt("Hai đơn vị khác nhau trên một khung"), cls: "pdw-dc-combo" });
    body.addClass("pd-u-grow");
    const box = h(body, "div", "flex:1;min-height:0;overflow:hidden");
    const show = parseComboShow(c);
    // Chiều cao còn lại = đáy vùng nội dung của thẻ − đỉnh khung vẽ (cùng cách heat calendar).
    const card = el.closest<HTMLElement>(".pd-widget-body") ?? el;
    const draw = () => {
      if (!box.isConnected || !box.clientWidth) return;
      const padB = parseFloat(getComputedStyle(card).paddingBottom) || 0;
      const availH = card.getBoundingClientRect().bottom - padB - box.getBoundingClientRect().top;
      paintCombo(box, m, str(c.barLabel, vt("Doanh thu (triệu)")), str(c.lineLabel, "ROAS (×)"), show, chartSize(box.clientWidth, availH));
    };
    // Vẽ lại thì khung cũ bị gỡ khỏi DOM: tự ngắt theo dõi khi box không còn gắn (paint không có hàm dọn).
    const ro = new ResizeObserver(() => (box.isConnected ? draw() : ro.disconnect()));
    ro.observe(card);
    ro.observe(box);
    window.requestAnimationFrame(draw);
    // Cột và đường trải trọn bề ngang khung vẽ (N cột đều nhau) → phần bề ngang = phần của trục kỳ.
    if (io.zoom && m.keys) {
      const keys = m.keys;
      attachDragSelect(box, (f0, f1) => zoomFromDrag(keys, f0, f1), io.zoom);
    }
  },
};

/* ---------- Ma trận: Phương diện (nhóm hàng) × Breakdown (hàng con) × Cột ---------- */
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const natural = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true });

function pivotSample(): AggRow[] {
  const cols = SAMPLE_PIVOT.cols.slice(0, -1);
  return SAMPLE_PIVOT.groups.flatMap((g) => g.sub.flatMap(([s, vals]) => cols.map((col, i) => ({ dimension: g.g, breakdown: s, column: col, values: [vals[i]] }))));
}

export const pivotChart: ChartDef<PivotModel> = {
  type: "dc-pivot",
  title: vt("Ma trận (pivot)"),
  icon: "table",
  desc: vt("Nhóm hàng (Phương diện) × hàng con (Breakdown) × Cột, ô = Chỉ số; thêm cột + dòng Tổng"),
  defaultSize: { w: 4, h: 4 },
  group: "special",
  data: { dimensions: 1, measures: [1, 1], supportsBreakdown: true, supportsColumn: true, dimensionKind: "any" },
  fields: [TITLE, QUIET],
  sample: pivotSample(),
  defaultSpec: () => ({ dimension: { prop: "region" }, breakdown: { prop: "product" }, column: { prop: "quarter" }, measures: [{ agg: "sum", prop: "amount" }] }),
  model(rows, ctx) {
    if (!rows.length) return emptyOf(ctx.itemCount);
    const { dimension, breakdown, measures } = ctx.spec;
    const gOf = (it: CollectionItem) => groupLabel(it, dimension?.prop ?? "");
    const gSeen = firstSeen(ctx.items, measures[0], gOf);
    const sSeen = firstSeen(ctx.items, measures[0], (it) => `${gOf(it)}\x00${groupLabel(it, breakdown?.prop ?? "")}`);
    const cells = new Map<string, Map<string, Map<string, number>>>();
    const colSet = new Set<string>();
    for (const r of rows) {
      const s = r.breakdown ?? "—";
      const col = r.column ?? vt("Giá trị");
      colSet.add(col);
      const subs = cells.get(r.dimension) ?? new Map<string, Map<string, number>>();
      cells.set(r.dimension, subs);
      const m = subs.get(s) ?? new Map<string, number>();
      subs.set(s, m);
      m.set(col, (m.get(col) ?? 0) + (r.values[0] ?? 0));
    }
    const cols = [...colSet].sort(natural);
    const groups = [...cells.keys()].sort(byFirst(gSeen)).map((g) => {
      const subs = cells.get(g)!;
      const sub = [...subs.keys()]
        .sort((a, b) => byFirst(sSeen)(`${g}\x00${a}`, `${g}\x00${b}`))
        .map((s) => {
          const vals = cols.map((c) => subs.get(s)!.get(c) ?? 0);
          return [s, [...vals, sum(vals)]] as [string, number[]];
        });
      const tot = cols.map((_, i) => sum(sub.map(([, v]) => v[i])));
      return { g, sub, tot: [...tot, sum(tot)] };
    });
    const grand = [...cols, vt("Tổng")].map((_, i) => sum(groups.map((g) => g.tot[i])));
    const model: PivotModel = { cols: [...cols, vt("Tổng")], groups, grand };
    return { kind: "ok", model: ctx.formatExplicit ? pivotTexts(model, ctx.format) : model };
  },
  paint(el, m, io) {
    paintPivot(lifeCard(el, { title: titleOf(io.config, vt("Ma trận (pivot)")), icon: "table", type: vt("Ma trận"), sub: vt("Nhóm hàng/cột + dòng tổng"), cls: "pdw-dc-pivot" }), m);
  },
};

/* ---------- Ô KPI: mỗi bản ghi = 1 chỉ số (Phương diện = nhãn), Chỉ số 1 = giá trị, Chỉ số 2 = mục tiêu ---------- */
const text = (it: CollectionItem | undefined, prop: string) => {
  const v = it && prop ? it.properties?.[prop] : undefined;
  return v === undefined || v === null ? "" : `${v as string}`.trim();
};

/**
 * Hàng đã gộp → dòng KPI (giá trị = Chỉ số 1, mục tiêu = Chỉ số 2) theo thứ tự xuất hiện; đơn vị/Δ đọc ở bản ghi đầu
 * của nhóm. Mục tiêu = null khi bản ghi đầu thiếu số mục tiêu (cùng luật kpiRows cũ). Dùng chung cho #42.
 */
export function kpiRowsOf(rows: AggRow[], ctx: ChartModelCtx): KpiRow[] {
  const items = ctx.items ?? [];
  const dimProp = ctx.spec.dimension?.prop ?? "title";
  const m0 = ctx.spec.measures[0];
  const first = new Map<string, CollectionItem>();
  for (const it of items) if (measureHasNum(it, m0) && !first.has(groupLabel(it, dimProp))) first.set(groupLabel(it, dimProp), it);
  const seen = firstSeen(items, m0, (it) => groupLabel(it, dimProp));
  const unitProp = str(ctx.config.unitProp, "unit");
  const deltaProp = str(ctx.config.deltaProp, "delta");
  const num = (n: number) => (ctx.formatExplicit ? ctx.format(n) : fmtNum(n)); // widget có Định dạng số → in theo đó
  return rows
    .filter((r) => first.has(r.dimension))
    .sort((a, b) => byFirst(seen)(a.dimension, b.dimension))
    .map((r): KpiRow => {
      const it = first.get(r.dimension);
      const a = r.values[0] ?? 0;
      const t = it && measureHasNum(it, ctx.spec.measures[1]) ? r.values[1] : null;
      const unit = text(it, unitProp);
      const sp = unit && !/^[%°]/.test(unit) ? " " : "";
      const delta = text(it, deltaProp);
      return {
        label: r.label ?? r.dimension,
        a,
        t,
        v: `${num(a)}${sp}${unit}`,
        num: num(a),
        goal: t === null ? null : `${num(t)}${sp}${unit}`,
        unit,
        ...(delta ? { delta, dir: delta.startsWith("-") ? ("down" as const) : ("up" as const) } : {}),
      };
    });
}

export const kpiTilesChart: ChartDef<{ rows: KpiRow[] }> = {
  type: "dc-kpi-tiles",
  title: vt("Bảng KPI đạt mục tiêu"),
  icon: "layout-dashboard",
  desc: vt("Ô KPI: số lớn + % đạt + thanh tiến độ + delta. Phương diện = nhãn, Chỉ số 1 = giá trị, Chỉ số 2 = mục tiêu; đơn vị + thay đổi đọc từ bản ghi"),
  defaultSize: { w: 8, h: 3 },
  group: "metrics",
  data: { dimensions: 1, measures: [2, 2], dimensionKind: "any" },
  fields: [
    TITLE,
    QUIET,
    { key: "unitProp", label: vt("Property đơn vị (vd %, Tr)"), type: "property-suggest", placeholder: "unit", group: "style" },
    { key: "deltaProp", label: vt("Property thay đổi (vd +8%)"), type: "property-suggest", placeholder: "delta", group: "style" },
  ],
  sample: SAMPLE_TILES.map((k) => ({ dimension: k.label, values: [k.a, k.t] })),
  defaultSpec: () => ({ dimension: { prop: "title" }, measures: [{ agg: "sum", prop: "value" }, { agg: "sum", prop: "target" }] }),
  model(rows, ctx) {
    if (!rows.length) return emptyOf(ctx.itemCount);
    // Mẫu (chưa Bind): giữ chữ prototype.
    if (!ctx.items) return { kind: "ok", model: { rows: SAMPLE_TILES } };
    const out = kpiRowsOf(rows, ctx);
    return out.length ? { kind: "ok", model: { rows: out } } : { kind: "empty", reason: "allNull" };
  },
  paint(el, m, io) {
    paintTiles(lifeCard(el, { title: titleOf(io.config, vt("Bảng KPI đạt mục tiêu")), icon: "layout-dashboard", type: vt("Ô KPI"), sub: vt("Ô KPI: số lớn + % đạt + thanh tiến độ + delta"), cls: "pdw-lp-dc-tiles" }), m.rows);
  },
};

export const specialChartWidgets = [
  { ...chartWidget(comboChart), hugContent: false },
  { ...chartWidget(pivotChart), hugContent: true },
  { ...chartWidget(kpiTilesChart), hugContent: true },
];
