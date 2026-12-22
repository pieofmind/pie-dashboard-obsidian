// #42 (ADR-0012) — nhóm đo/tiến độ lên hợp đồng biểu đồ chung. Họ gauge (gauge/dc-gauge/dc-mini-gauges/dc-kpi-gauges)
// gộp về `gauge`, họ rings (rings/dc-activity-rings/dc-kpi-rings/dc-radial-bars) gộp về `rings`; biến thể = ô Kiểu dáng.
// dc-bullet / dc-kpi-thermo / dc-actual-target / dc-progress-list giữ id. Chỉ số 2 = "Mục tiêu". Hình vẽ giữ hàm vẽ cũ.
import { setSvgMarkup } from "../svg-markup";
import type { WidgetField } from "../registry";
import type { AggRow } from "../data/query";
import { groupLabel } from "../data/aggregate";
import { readNum } from "../data/day-series";
import { formatMeasure } from "../data/format-number";
import type { CollectionItem } from "../data/source-types";
import { chartWidget, type ChartDef, type ChartModelCtx, type ModelResult } from "./chart-contract";
import { gaugeModel, ringsModel } from "./chart-models";
import { gaugeSvg, legacyGaugeWidget, paintRingSet, SAMPLE_COURSES, SAMPLE_RINGS } from "./chart-pack";
import { lifeCard, num, str } from "./life-kit";
import { byFirst, firstSeen, kpiRowsOf, measureHasNum } from "./special-charts";
import * as M1 from "./dc-1-models";
import * as M2 from "./dc-2-models";
import * as M3 from "./dc-3-models";
import { paintActualTarget, paintKpiGauges, paintKpiRings, paintThermo } from "./dc-1-pack";
import { paintGauge, paintProg } from "./dc-2-pack";
import { paintBullet, paintMiniGauges, paintRadial } from "./dc-3-pack";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

type Config = Record<string, unknown>;
const TITLE: WidgetField = { key: "title", label: vt("Tiêu đề (trống = tiêu đề mặc định)"), type: "text" };
const QUIET: WidgetField = { key: "quiet", label: vt("Gọn: ẩn nhãn loại và dòng mô tả"), type: "toggle" };
const UNIT: WidgetField = { key: "unitProp", label: vt("Property đơn vị (vd %, Tr)"), type: "property-suggest", placeholder: "unit", group: "style" };
/** Ô Chỉ số theo vị trí trong panel Dữ liệu. */
const DATA = { dimensions: 1 as const, measures: [1, 2] as [number, number], dimensionKind: "any" as const, measureNames: [vt("Giá trị"), vt("Mục tiêu")] };
const SAMPLE_ROW: AggRow[] = [{ dimension: "__all__", values: [68, 100] }];
const titleOf = (c: Config, fb: string) => str(c.title, fb);
const empty = <T>(ctx: ChartModelCtx): ModelResult<T> => ({ kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" });
const okOr = <T>(model: T, has: boolean, ctx: ChartModelCtx): ModelResult<T> => (has ? { kind: "ok", model } : empty(ctx));
const titleSpec = (...props: string[]) => () => ({ dimension: { prop: "title" }, measures: props.map((prop) => ({ agg: "sum" as const, prop })) });

/** Hàng có số ở Chỉ số 1, theo thứ tự bản ghi xuất hiện (như hàm mô hình cũ đọc từng bản ghi). */
function ordered(rows: AggRow[], ctx: ChartModelCtx): AggRow[] {
  const seen = firstSeen(ctx.items, ctx.spec.measures[0], (it) => groupLabel(it, ctx.spec.dimension?.prop ?? "title"));
  return seen ? rows.filter((r) => seen.has(r.dimension)).sort((a, b) => byFirst(seen)(a.dimension, b.dimension)) : rows;
}

/** Tỉ lệ 0–1: có Mục tiêu thì Giá trị ÷ Mục tiêu, không thì Giá trị đã là % (0–1 hoặc 0–100). */
function pctRows(rows: AggRow[], ctx: ChartModelCtx, limit: number): M3.PctRow[] {
  const withTarget = ctx.spec.measures.length > 1;
  return ordered(rows, ctx)
    .slice(0, limit)
    .map((r) => {
      const a = r.values[0] ?? 0;
      const t = r.values[1] ?? 0;
      return { label: r.label ?? r.dimension, frac: withTarget ? (t > 0 ? Math.max(0, Math.min(1, a / t)) : 0) : M3.toFrac(a) };
    });
}

/** Số gộp toàn bộ khi spec có Phương diện (đổi từ biểu đồ khác sang); không có thì chính hàng `__all__`. */
const totalRows = (rows: AggRow[], ctx: ChartModelCtx) => (ctx.spec.dimension ? (ctx.overall ?? rows) : rows);

/* ---------- Đồng hồ (gauge) ---------- */
type GaugeStyle = "single" | "zones" | "mini" | "kpi";
type GaugeView = { style: "single"; percent: number | null } | { style: "zones"; value: number; max: number } | { style: "mini"; rows: M3.PctRow[] } | { style: "kpi"; rows: M1.KpiRow[] };
const GAUGE_STYLES: GaugeStyle[] = ["single", "zones", "mini", "kpi"];
const gaugeStyleOf = (c: Config): GaugeStyle => (GAUGE_STYLES.includes(c.gaugeStyle as GaugeStyle) ? (c.gaugeStyle as GaugeStyle) : "single");

function gaugeSample(c: Config, style: GaugeStyle): GaugeView {
  if (style === "zones") return { style, ...M2.SAMPLE_GAUGE };
  if (style === "mini") return { style, rows: M3.SAMPLE_GAUGES };
  if (style === "kpi") return { style, rows: M1.SAMPLE_GAUGES };
  // Chưa Bind: số tĩnh cũ (`value`/`target`), không có thì mẫu 68%.
  return { style, percent: Number.isFinite(Number(c.value)) ? (gaugeModel([], c)?.percent ?? null) : 68 };
}

export const gaugeChart: ChartDef<GaugeView> = {
  type: "gauge",
  title: vt("Đồng hồ"),
  icon: "gauge",
  desc: vt("Cung tiến độ: một số so mục tiêu, ba vùng, cụm nhỏ theo nhóm, hoặc KPI so Mục tiêu theo nhóm"),
  defaultSize: { w: 4, h: 4 },
  group: "metrics",
  data: DATA,
  overall: true,
  fields: [
    TITLE,
    QUIET,
    { key: "gaugeStyle", label: vt("Kiểu dáng"), type: "select", options: [...GAUGE_STYLES], optionLabels: { single: vt("Một số"), zones: vt("Ba vùng"), mini: vt("Cụm nhỏ"), kpi: vt("So mục tiêu theo nhóm") }, group: "style" },
    { key: "target", label: vt("Mục tiêu khi không có Chỉ số Mục tiêu (mặc định 100)"), type: "number", group: "style", dependsOn: { key: "gaugeStyle", values: ["single"] } },
    { key: "max", label: vt("Thang tối đa (mặc định 100)"), type: "number", placeholder: "100", group: "style", dependsOn: { key: "gaugeStyle", values: ["zones"] } },
    { ...UNIT, dependsOn: { key: "gaugeStyle", values: ["kpi"] } },
  ],
  sample: SAMPLE_ROW,
  defaultSpec: () => ({ measures: [{ agg: "sum", prop: "value" }] }),
  model(rows, ctx) {
    const c = ctx.config;
    const style = gaugeStyleOf(c);
    if (!ctx.items) return { kind: "ok", model: gaugeSample(c, style) };
    if (!rows.length) return empty(ctx);
    if (style === "mini") {
      const out = pctRows(rows, ctx, 6);
      return okOr({ style, rows: out }, out.length > 0, ctx);
    }
    if (style === "kpi") {
      const out = kpiRowsOf(rows, ctx);
      return okOr({ style, rows: out }, out.length > 0, ctx);
    }
    const base = totalRows(rows, ctx);
    const m0 = ctx.spec.measures[0];
    if (!ctx.items.some((it) => measureHasNum(it, m0))) return empty(ctx);
    if (style === "zones") {
      const value = base[0]?.values[0];
      return value === null || value === undefined ? empty(ctx) : { kind: "ok", model: { style, value, max: Math.max(1, num(c.max, 100)), ...(ctx.formatExplicit ? { text: ctx.format(value) } : {}) } };
    }
    const target = ctx.spec.measures.length > 1 ? base[0]?.values[1] : c.target;
    const g = gaugeModel(base, { ...c, target }, true);
    return g ? { kind: "ok", model: { style, percent: g.percent } } : empty(ctx);
  },
  paint(el, m, io) {
    const c = io.config;
    if (m.style === "single") {
      el.addClass("pdw", "pdw-gauge");
      if (c.title) el.createDiv({ cls: "pdw-gauge-title", text: toText(c.title) });
      setSvgMarkup(el.createDiv({ cls: "pdw-gauge-body" }), gaugeSvg(m.percent));
      return;
    }
    if (m.style === "zones")
      return paintGauge(lifeCard(el, { title: titleOf(c, vt("Chỉ số sức khỏe tổng")), icon: "gauge", type: vt("Đồng hồ ba vùng"), sub: vt("Một KPI đơn nằm trong dải mục tiêu"), cls: "pdw-dc-gauge" }), m);
    if (m.style === "mini")
      return paintMiniGauges(lifeCard(el, { title: titleOf(c, vt("Tài nguyên hệ thống")), icon: "gauge", type: vt("Cụm đồng hồ"), sub: vt("Cụm bán nguyệt cho nhiều chỉ số nhỏ"), cls: "pdw-lp-dc-gauges" }), m.rows);
    paintKpiGauges(lifeCard(el, { title: titleOf(c, vt("KPI tháng — Thực tế so Mục tiêu")), icon: "target", type: vt("KPI bán nguyệt"), sub: vt("Dải KPI bán nguyệt, cung tô theo % đạt mục tiêu"), cls: "pdw-lp-dc-gauges" }), m.rows);
  },
};

/* ---------- Vòng (rings) ---------- */
type RingStyle = "activity" | "course" | "kpi" | "radial";
type Ring = { label: string; percent: number | null; sub?: string };
type RingView = { style: "activity" | "course"; rings: Ring[] } | { style: "radial"; rows: M3.PctRow[] } | { style: "kpi"; rows: M1.KpiRow[] };
const RING_STYLES: RingStyle[] = ["activity", "course", "kpi", "radial"];
const ringStyleOf = (c: Config): RingStyle => (RING_STYLES.includes(c.ringStyle as RingStyle) ? (c.ringStyle as RingStyle) : "activity");

function ringSample(c: Config, style: RingStyle): RingView {
  if (style === "kpi") return { style, rows: M1.SAMPLE_RINGS };
  if (style === "radial") return { style, rows: M3.SAMPLE_RADIAL };
  // Chưa Bind: vòng nhập tay cũ (`ringsJson`), không có thì mẫu.
  const typed = ringsModel([], c) ?? [];
  return { style, rings: typed.length ? typed : style === "course" ? SAMPLE_COURSES : SAMPLE_RINGS };
}

export const ringsChart: ChartDef<RingView> = {
  type: "rings",
  title: vt("Vòng tiến độ"),
  icon: "disc",
  desc: vt("Vòng % theo nhóm: vòng lồng, lưới vòng, tỏa tròn, hoặc KPI so Mục tiêu; % = Giá trị ÷ Mục tiêu, Giá trị là %, hoặc tỉ trọng trên tổng"),
  defaultSize: { w: 4, h: 4 },
  group: "metrics",
  data: DATA,
  fields: [
    TITLE,
    QUIET,
    { key: "ringStyle", label: vt("Kiểu dáng"), type: "select", options: [...RING_STYLES], optionLabels: { activity: vt("Vòng lồng"), course: vt("Lưới vòng"), kpi: vt("So mục tiêu"), radial: vt("Tỏa tròn") }, group: "style" },
    { key: "ringValue", label: vt("Cách tính %"), type: "select", options: ["percent", "share"], optionLabels: { percent: vt("Theo Giá trị (và Mục tiêu)"), share: vt("Tỉ trọng trên tổng") }, group: "style", dependsOn: { key: "ringStyle", values: ["activity", "course"] } },
    { ...UNIT, dependsOn: { key: "ringStyle", values: ["kpi"] } },
    {
      key: "ringsJson",
      label: vt("Các vòng (khi chưa Bind nguồn)"),
      type: "percent-items",
      itemFields: [
        { key: "label", label: vt("Nhãn"), type: "text" },
        { key: "percent", label: vt("Phần trăm"), type: "percent" },
      ],
    },
  ],
  sample: SAMPLE_ROW,
  defaultSpec: titleSpec("progress"),
  model(rows, ctx) {
    const c = ctx.config;
    const style = ringStyleOf(c);
    if (!ctx.items) return { kind: "ok", model: ringSample(c, style) };
    if (!rows.length) return empty(ctx);
    if (style === "kpi") {
      const out = kpiRowsOf(rows, ctx);
      return okOr({ style, rows: out }, out.length > 0, ctx);
    }
    if (style === "radial") {
      const out = pctRows(rows, ctx, 8);
      return okOr({ style, rows: out }, out.length > 0, ctx);
    }
    if (c.ringValue === "share") {
      const rings = ringsModel(rows, c, true);
      return rings ? { kind: "ok", model: { style, rings: rings.map((r) => ({ ...r, sub: r.value === null ? undefined : formatMeasure(r.value) })) } } : empty(ctx);
    }
    const rings = pctRows(rows, ctx, style === "course" ? 6 : 3).map((r) => ({ label: r.label, percent: r.frac * 100 }));
    return okOr({ style, rings }, rings.length > 0, ctx);
  },
  paint(el, m, io) {
    const c = io.config;
    if (m.style === "kpi")
      return paintKpiRings(lifeCard(el, { title: titleOf(c, vt("Tiến độ mục tiêu")), icon: "disc", type: vt("Vòng tiến độ"), sub: vt("Vòng tròn % hoàn thành cho từng chỉ số"), cls: "pdw-lp-dc-rings" }), m.rows);
    if (m.style === "radial")
      return paintRadial(lifeCard(el, { title: titleOf(c, vt("Hoàn thành thói quen")), icon: "disc", type: vt("Thanh tỏa tròn"), sub: vt("Nhiều hạng mục % tỏa theo vòng"), cls: "pdw-lp-dc-radial" }), m.rows);
    const course = m.style === "course";
    const body = lifeCard(el, course
      ? { title: str(c.title, vt("Khóa học đang theo")), icon: "award", type: vt("Khóa học"), sub: c.title ? "" : vt("Tỉ lệ hoàn thành mỗi khóa học"), cls: "pdw-lp-rings" }
      : { title: str(c.title, vt("Vòng vận động hôm nay")), icon: "disc", type: vt("Vòng hoạt động"), sub: c.title ? "" : vt("Ba mục tiêu vận động lồng nhau"), cls: "pdw-lp-rings" });
    paintRingSet(body, m.rings, course);
  },
};

/* ---------- KPI so Mục tiêu theo nhóm: bullet / nhiệt kế / thực tế ---------- */
/** Bản ghi đầu có số của mỗi nhóm — đọc chữ/thang theo bản ghi như hàm cũ. */
function firstItems(ctx: ChartModelCtx): Map<string, CollectionItem> {
  const dimProp = ctx.spec.dimension?.prop ?? "title";
  const m0 = ctx.spec.measures[0];
  const out = new Map<string, CollectionItem>();
  for (const it of ctx.items ?? []) if (measureHasNum(it, m0) && !out.has(groupLabel(it, dimProp))) out.set(groupLabel(it, dimProp), it);
  return out;
}

export const bulletChart: ChartDef<{ rows: M3.BulletRow[] }> = {
  type: "dc-bullet",
  title: vt("KPI so mục tiêu"),
  icon: "crosshair",
  desc: vt("Thanh gọn xếp chồng: Phương diện = nhãn, Chỉ số Giá trị + Mục tiêu (thiếu Mục tiêu = bằng Giá trị); thang đọc từ bản ghi"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: DATA,
  fields: [
    TITLE,
    QUIET,
    { key: "maxProp", label: vt("Property thang tối đa (tuỳ chọn)"), type: "property-suggest", placeholder: "max", group: "style" },
    { key: "max", label: vt("Thang tối đa mặc định"), type: "number", placeholder: "100", group: "style" },
  ],
  sample: SAMPLE_ROW,
  defaultSpec: titleSpec("value", "target"),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { rows: M3.SAMPLE_BULLET } };
    if (!rows.length) return empty(ctx);
    const first = firstItems(ctx);
    const maxProp = str(ctx.config.maxProp, "max");
    const max = num(ctx.config.max, 100);
    const out = ordered(rows, ctx).map((r) => {
      const it = first.get(r.dimension);
      const value = r.values[0] ?? 0;
      const target = it && measureHasNum(it, ctx.spec.measures[1]) ? (r.values[1] ?? value) : value;
      return { label: r.label ?? r.dimension, value, target, max: (it ? readNum(it, maxProp) : null) ?? max, ...(ctx.formatExplicit ? { text: ctx.format(value), targetText: ctx.format(target) } : {}) };
    });
    return okOr({ rows: out }, out.length > 0, ctx);
  },
  paint(el, m, io) {
    paintBullet(lifeCard(el, { title: titleOf(io.config, vt("KPI so mục tiêu")), icon: "crosshair", type: vt("Thanh so mục tiêu"), sub: vt("Thay cho đồng hồ khi cần gọn & xếp chồng"), cls: "pdw-lp-dc-bullet" }), m.rows);
  },
};

function targetRows(rows: AggRow[], ctx: ChartModelCtx): M1.KpiRow[] {
  return kpiRowsOf(rows, ctx).filter((r) => r.t !== null);
}

export const thermoChart: ChartDef<{ rows: M1.KpiRow[] }> = {
  type: "dc-kpi-thermo",
  title: vt("Đạt mục tiêu theo tháng"),
  icon: "columns",
  desc: vt("Cột thực tế + vạch Mục tiêu theo kỳ (12 kỳ cuối): Phương diện = kỳ, Chỉ số Giá trị + Mục tiêu"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: DATA,
  fields: [TITLE, QUIET, UNIT],
  sample: SAMPLE_ROW,
  defaultSpec: titleSpec("value", "target"),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { rows: M1.SAMPLE_THERMO } };
    // shortcut: 12 kỳ cuối theo thứ tự bản ghi, chưa sắp theo ngày (như Kiểu cũ).
    const out = targetRows(rows, ctx).slice(-12);
    return okOr({ rows: out }, out.length > 0, ctx);
  },
  paint(el, m, io) {
    paintThermo(lifeCard(el, { title: titleOf(io.config, vt("Đạt mục tiêu theo tháng")), icon: "columns", type: vt("Cột nhiệt kế"), sub: vt("Cột thực tế + vạch mục tiêu theo kỳ"), cls: "pdw-lp-dc-thermo" }), m.rows);
  },
};

export const actualTargetChart: ChartDef<{ rows: M1.KpiRow[] }> = {
  type: "dc-actual-target",
  title: vt("Thực tế vs Mục tiêu"),
  icon: "crosshair",
  desc: vt("Thanh thực tế + vạch Mục tiêu + chênh lệch: Phương diện = nhãn, Chỉ số Giá trị + Mục tiêu"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: DATA,
  fields: [TITLE, QUIET, UNIT],
  sample: SAMPLE_ROW,
  defaultSpec: titleSpec("value", "target"),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { rows: M1.SAMPLE_ACTUAL_TARGET } };
    const out = targetRows(rows, ctx);
    return okOr({ rows: out }, out.length > 0, ctx);
  },
  paint(el, m, io) {
    paintActualTarget(lifeCard(el, { title: titleOf(io.config, vt("Thực tế vs Mục tiêu")), icon: "crosshair", type: vt("Thực tế so mục tiêu"), sub: vt("Thanh thực tế + vạch mục tiêu + chênh lệch"), cls: "pdw-lp-dc-actual" }), m.rows);
  },
};

/* ---------- Thanh tiến độ ---------- */
export const progressListChart: ChartDef<{ rows: M2.ProgRow[] }> = {
  type: "dc-progress-list",
  title: vt("Ngân sách sử dụng"),
  icon: "sliders-horizontal",
  desc: vt("Thanh tiến độ có nhãn: Phương diện = nhãn, % = Giá trị, hoặc Giá trị ÷ Mục tiêu khi có Chỉ số Mục tiêu"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: DATA,
  fields: [TITLE, QUIET],
  sample: SAMPLE_ROW,
  defaultSpec: titleSpec("progress"),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { rows: M2.SAMPLE_PROG } };
    const withTarget = ctx.spec.measures.length > 1;
    const out = ordered(rows, ctx)
      .filter((r) => !withTarget || (r.values[1] ?? 0) > 0)
      .map((r) => {
        const a = r.values[0] ?? 0;
        return { label: r.label ?? r.dimension, percent: Math.round(withTarget ? (a / (r.values[1] as number)) * 100 : a) };
      });
    return okOr({ rows: out }, out.length > 0, ctx);
  },
  paint(el, m, io) {
    paintProg(lifeCard(el, { title: titleOf(io.config, vt("Ngân sách sử dụng")), icon: "sliders-horizontal", type: vt("Tiến độ"), sub: vt("Thanh tiến độ có nhãn"), cls: "pdw-dc-prog" }), m.rows);
  },
};

const contractGauge = chartWidget(gaugeChart);

export const progressChartWidgets = [
  {
    ...contractGauge,
    hugContent: true,
    // Tỉ lệ done (percent-done) chưa có Chỉ số tương đương → nhánh gauge cũ.
    render: (el: HTMLElement, inst: Parameters<typeof contractGauge.render>[1], ctx: Parameters<typeof contractGauge.render>[2]) =>
      (inst.config as Config).dataMode === "percent-done" ? legacyGaugeWidget.render(el, inst, ctx) : contractGauge.render(el, inst, ctx),
  },
  { ...chartWidget(ringsChart), hugContent: true },
  { ...chartWidget(bulletChart), hugContent: true },
  { ...chartWidget(thermoChart), hugContent: true },
  { ...chartWidget(actualTargetChart), hugContent: true },
  { ...chartWidget(progressListChart), hugContent: true },
];
