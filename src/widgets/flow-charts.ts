// #43 phần 2 (ADR-0012) — nhóm phân bố + dòng chảy lên hợp đồng biểu đồ chung, giữ id:
// dc-heat-calendar / dc-heat-matrix / dc-heattable / dc-histogram / dc-scatter (phân bố),
// dc-waterfall / dc-sankey / dc-ribbon / dc-slope / dc-dumbbell (dòng chảy). Hình vẽ giữ hàm vẽ cũ;
// số đi qua aggregate() chung rồi vào đúng hàm thuần cũ (…From/…Of) để số hiển thị y hệt.
import { OTHER_LABEL } from "../data/label-colors";
import type { WidgetField } from "../registry";
import type { AggRow } from "../data/query";
import type { DataCapability } from "../data/data-panel";
import { lastMonths } from "../data/day-series";
import { todayLocalYmd } from "../data/local-date";
import { chartWidget, zoomField, type ChartDef, type ChartModelCtx, type ModelResult } from "./chart-contract";
import { lifeCard, list, num, str } from "./life-kit";
import { ordered } from "./hierarchy-charts";
import { hasNum } from "./special-charts";
import { groupLabel } from "../data/aggregate";
import * as M2 from "./dc-2-models";
import * as M3 from "./dc-3-models";
import * as M4 from "./dc-4-models";
import * as M5 from "./dc-5-models";
import * as M6 from "./dc-6-models";
import { paintHist, paintScatter } from "./dc-2-pack";
import { numZoom, sliceByNum } from "../data/zoom";
import { paintDumbbell, paintSlope } from "./dc-3-pack";
import { paintHeatCal, paintMatrix, paintRibbon, paintWaterfall } from "./dc-4-pack";
import { paintHeatTable } from "./dc-5-pack";
import { paintSankey } from "./dc-6-pack";
import { vt, monthShort } from "../i18n";

type Config = Record<string, unknown>;
const TITLE: WidgetField = { key: "title", label: vt("Tiêu đề (trống = tiêu đề mặc định)"), type: "text" };
const QUIET: WidgetField = { key: "quiet", label: vt("Gọn: ẩn nhãn loại và dòng mô tả"), type: "toggle" };
const SAMPLE_ROW: AggRow[] = [{ dimension: "__all__", values: [1] }];
const titleOf = (c: Config, fb: string) => str(c.title, fb);
const empty = <T>(ctx: ChartModelCtx): ModelResult<T> => ({ kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" });
const okOr = <T>(model: T, has: boolean, ctx: ChartModelCtx): ModelResult<T> => (has ? { kind: "ok", model } : empty(ctx));
const labelOf = (r: AggRow) => r.label ?? r.dimension;
export const isNum = (v: number | null | undefined): v is number => v !== null && v !== undefined;
const ONE: DataCapability = { dimensions: 1, measures: [1, 1], dimensionKind: "any", measureNames: [vt("Giá trị")] };
const NESTED: DataCapability = { ...ONE, supportsBreakdown: true };
/** Ngày YYYY-MM-DD ở đầu khoá Phương diện (ngày thô hoặc đã gộp theo ngày); không phải ngày = null. */
const ymdOf = (key: string) => (/^\d{4}-\d{2}-\d{2}/.exec(key)?.[0] ?? null);

/**
 * aggregate() cho 0 khi một nhóm không có số của Chỉ số này mà Chỉ số khác có. Hàm cũ bỏ/hiện "—" cho ô đó,
 * nên đọc bản ghi để trả lại null (chỉ kiểm có số hay không; con số vẫn lấy từ hàng đã gộp).
 */
export function realValues(rows: AggRow[], ctx: ChartModelCtx): AggRow[] {
  const dim = ctx.spec.dimension?.prop ?? "title";
  const props = ctx.spec.measures.map((m) => (m.agg === "count" ? undefined : m.prop));
  const seen = new Map<string, boolean[]>();
  for (const it of ctx.items ?? []) {
    const k = groupLabel(it, dim);
    const cur = seen.get(k) ?? props.map(() => false);
    seen.set(k, cur.map((b, i) => b || !props[i] || hasNum(it, props[i])));
  }
  return rows.map((r) => ({ ...r, values: r.values.map((v, i) => (seen.get(r.dimension)?.[i] === false ? null : v)) }));
}

/** Kiểu biểu đồ trên hợp đồng: phần chung (tiêu đề, gọn, mẫu, nhóm) + phần riêng. */
export function chart<M>(d: Omit<ChartDef<M>, "group" | "sample" | "fields"> & { fields?: WidgetField[]; group?: ChartDef<M>["group"] }): ChartDef<M> {
  return { group: "charts", sample: SAMPLE_ROW, ...d, fields: [TITLE, QUIET, ...(d.fields ?? [])] };
}

/* ================= Phân bố ================= */

export const heatCalendarChart = chart<M4.HeatCalModel>({
  type: "dc-heat-calendar",
  title: vt("Chuỗi hoạt động 18 tuần"),
  icon: "calendar",
  desc: vt("Mật độ theo ngày 18 tuần gần nhất: Phương diện = Field ngày (theo ngày), Chỉ số = giá trị (Đếm = số bản ghi)"),
  defaultSize: { w: 8, h: 3 },
  data: { ...ONE, dimensionKind: "date" },
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "day" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: M4.SAMPLE_HEATCAL };
    const sums = new Map<string, number>();
    for (const r of rows) {
      const day = ymdOf(r.dimension);
      if (day && isNum(r.values[0])) sums.set(day, r.values[0]);
    }
    return sums.size ? { kind: "ok", model: M4.heatCalFromSums(sums, todayLocalYmd()) } : empty(ctx);
  },
  paint(el, m, io) {
    paintHeatCal(lifeCard(el, { title: titleOf(io.config, vt("Chuỗi hoạt động 18 tuần")), icon: "calendar", type: vt("Bản đồ nhiệt"), sub: vt("Mật độ theo ngày kiểu lịch đóng góp"), cls: "pdw-dc-heatcal" }), m);
  },
});

export const heatMatrixChart = chart<{ cells: number[][] }>({
  type: "dc-heat-matrix",
  title: vt("Mức bận theo giờ × ngày"),
  icon: "layout-grid",
  desc: vt("Thứ × khung 4 giờ: Phương diện = Field ngày (thô, có giờ), Breakdown = Field giờ (thiếu thì lấy giờ trong ngày), Chỉ số = giá trị"),
  defaultSize: { w: 4, h: 4 },
  data: NESTED,
  defaultSpec: () => ({ dimension: { prop: "date" }, breakdown: { prop: "time" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { cells: M4.SAMPLE_MATRIX } };
    const cells = M4.heatMatrixFrom(rows.map((r) => ({ day: ymdOf(r.dimension), time: r.breakdown, date: r.dimension, v: r.values[0] ?? null })));
    return cells ? { kind: "ok", model: { cells } } : empty(ctx);
  },
  paint(el, m, io) {
    paintMatrix(lifeCard(el, { title: titleOf(io.config, vt("Mức bận theo giờ × ngày")), icon: "layout-grid", type: vt("Ma trận nhiệt"), sub: vt("Ma trận nhiệt hai chiều rời rạc"), cls: "pdw-dc-matrix" }), m.cells);
  },
});

const natural = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true });

export const heatTableChart = chart<{ table: M5.HeatTableModel; scale: number[] }>({
  type: "dc-heattable",
  title: vt("Bảng nhiệt điều kiện"),
  icon: "layout-grid",
  desc: vt("Tô màu ô theo giá trị: hàng = từng Chỉ số (thường là Trung bình), cột = Phương diện (vd thứ, tuần)"),
  defaultSize: { w: 4, h: 4 },
  data: { dimensions: 1, measures: [1, 8], dimensionKind: "any" },
  defaultSpec: () => ({ dimension: { prop: "weekday" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { table: M5.SAMPLE_HEATTABLE, scale: M5.heatScale(M5.SAMPLE_HEATTABLE, true) } };
    if (!rows.length) return empty(ctx);
    const byCol = new Map(realValues(rows, ctx).map((r) => [labelOf(r), r]));
    const cols = [...byCol.keys()].sort(natural);
    const table: M5.HeatTableModel = {
      cols,
      rows: ctx.spec.measures.map((m, i) => {
        const values = cols.map((c) => byCol.get(c)?.values[i] ?? null);
        const texts = ctx.formatExplicit ? values.map((v) => ctx.format(v)) : undefined;
        return { label: m.label || m.prop || vt("Đếm"), values, ...(texts ? { texts } : {}) };
      }),
    };
    return { kind: "ok", model: { table, scale: M5.heatScale(table, false) } };
  },
  paint(el, m, io) {
    paintHeatTable(lifeCard(el, { title: titleOf(io.config, vt("Bảng nhiệt điều kiện")), icon: "layout-grid", type: vt("Bảng nhiệt"), sub: vt("Tô màu ô theo giá trị"), cls: "pdw-dc-heattable" }), m.table, m.scale);
  },
});

/** Mỗi bản ghi một điểm/giá trị: Phương diện mặc định = tên note. */
const perNote = (...props: string[]) => () => ({ dimension: { prop: "title" }, measures: props.map((prop) => ({ agg: "sum" as const, prop })) });

export const histogramChart = chart<M2.HistModel>({
  type: "dc-histogram",
  title: vt("Phân phối giá trị"),
  icon: "hash",
  desc: vt("6 khoảng đều từ nhỏ nhất → lớn nhất của Chỉ số theo từng nhóm Phương diện (mặc định mỗi note) + khoảng chứa trung vị"),
  defaultSize: { w: 4, h: 4 },
  data: ONE,
  defaultSpec: perNote("value"),
  zoomable: () => true, // #56 — trục số liên tục
  fields: [zoomField(undefined)],
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: M2.SAMPLE_HIST };
    const vals = ordered(rows, ctx).map((r) => r.values[0]).filter(isNum);
    // #56 — Thu phóng lọc giá trị theo đoạn số rồi chia lại 6 khoảng; đoạn không còn đủ 2 giá trị → toàn cảnh.
    const z = numZoom(ctx.zoom);
    const cut = z ? sliceByNum(vals, z, (v) => v) : vals;
    const m = M2.histogramOf(cut.length >= 2 ? cut : vals, ctx.formatExplicit ? ctx.format : undefined);
    return m ? { kind: "ok", model: m } : empty(ctx);
  },
  paint(el, m, io) {
    paintHist(lifeCard(el, { title: titleOf(io.config, vt("Phân phối giá trị")), icon: "hash", type: vt("Phân phối"), sub: vt("Cột phân bố + trung vị"), cls: "pdw-dc-hist" }), m, io.zoom);
  },
});

export const scatterChart = chart<M2.ScatterModel>({
  type: "dc-scatter",
  title: vt("Phân tán tương quan"),
  icon: "scatter-chart",
  desc: vt("Mỗi nhóm Phương diện (mặc định mỗi note) một bong bóng: Chỉ số Trục X, Trục Y, (tuỳ chọn) Kích thước"),
  defaultSize: { w: 4, h: 4 },
  data: { dimensions: 1, measures: [2, 3], dimensionKind: "any", measureNames: [vt("Trục X"), vt("Trục Y"), vt("Kích thước")] },
  defaultSpec: perNote("cost", "revenue"),
  zoomable: () => true, // #56 — trục số liên tục
  fields: [zoomField(undefined)],
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: M2.SAMPLE_SCATTER };
    const sized = ctx.spec.measures.length > 2;
    const all = ordered(realValues(rows, ctx), ctx)
      .filter((r) => isNum(r.values[0]) && isNum(r.values[1]))
      .map((r) => [r.values[0] as number, r.values[1] as number, sized ? (r.values[2] ?? null) : null] as const);
    // #56 — Thu phóng lọc điểm theo Trục X; đoạn không còn đủ 2 điểm → toàn cảnh.
    const z = numZoom(ctx.zoom);
    const cut = z ? sliceByNum(all, z, (p) => p[0]) : all;
    const raw = cut.length >= 2 ? cut : all;
    return okOr(M2.scatterOf(raw, `${ctx.spec.measures[0]?.prop ?? "x"} →`), raw.length > 0, ctx);
  },
  paint(el, m, io) {
    paintScatter(lifeCard(el, { title: titleOf(io.config, vt("Phân tán tương quan")), icon: "scatter-chart", type: vt("Phân tán"), sub: vt("Hai trục + kích thước bong bóng"), cls: "pdw-dc-scatter" }), m, io.zoom);
  },
});

/* ================= Dòng chảy ================= */

export const waterfallChart = chart<M4.WaterfallModel & { pos: string; neg: string }>({
  type: "dc-waterfall",
  title: vt("Dòng tiền trong tháng"),
  icon: "trending-up",
  desc: vt("Cộng dồn thu/chi theo Phương diện (danh mục) về số dư cuối; Breakdown = loại thu/chi (không có loại: dương thu, âm chi)"),
  defaultSize: { w: 8, h: 4 },
  data: NESTED,
  fields: [
    { key: "incomeValues", label: vt("Giá trị loại nghĩa là thu (phân cách phẩy)"), type: "text", placeholder: vt("thu, income"), group: "style" },
    { key: "opening", label: vt("Số dư đầu kỳ"), type: "number", placeholder: "0", group: "style" },
  ],
  defaultSpec: () => ({ dimension: { prop: "category" }, breakdown: { prop: "type" }, measures: [{ agg: "sum", prop: "amount" }] }),
  model(rows, ctx) {
    const colors = { pos: ctx.color.series(0, 2), neg: ctx.color.series(1, 2) };
    if (!ctx.items) return { kind: "ok", model: { ...M4.SAMPLE_WATERFALL, ...colors } };
    const iv = list(ctx.config.incomeValues);
    const income = new Set((iv.length ? iv : ["thu", "income"]).map((v) => v.trim().toLowerCase())); // i18n-ignore: giá trị khớp dữ liệu
    const sums = new Map<string, number>();
    for (const r of ordered(rows, ctx)) {
      const a = r.values[0];
      if (!isNum(a)) continue;
      // shortcut: Breakdown "Khác" = bản ghi không ghi loại (giữ dấu); một loại thật tên "Khác" cũng bị coi như vậy.
      const t = ctx.spec.breakdown && r.breakdown && r.breakdown !== OTHER_LABEL ? r.breakdown.trim().toLowerCase() : "";
      const signed = t ? (income.has(t) ? Math.abs(a) : -Math.abs(a)) : a;
      sums.set(labelOf(r), (sums.get(labelOf(r)) ?? 0) + signed);
    }
    const m = M4.waterfallFromSums(sums, num(ctx.config.opening, 0));
    return okOr({ ...m, ...colors }, m.steps.length >= 3, ctx);
  },
  paint(el, m, io) {
    paintWaterfall(lifeCard(el, { title: titleOf(io.config, vt("Dòng tiền trong tháng")), icon: "trending-up", type: vt("Thác nước"), sub: vt("Cộng dồn tăng/giảm về kết quả cuối"), cls: "pdw-dc-waterfall" }), m, m.pos, m.neg);
  },
});

export const sankeyChart = chart<M6.SankeyModel & { srcFill: string[]; dstFill: string[] }>({
  type: "dc-sankey",
  title: vt("Dòng chảy (Sankey)"),
  icon: "shuffle",
  desc: vt("Phương diện = nguồn, Breakdown = kết quả, Chỉ số = lưu lượng (độ dày); tối đa 5 nguồn / 4 kết quả"),
  defaultSize: { w: 4, h: 4 },
  data: NESTED,
  defaultSpec: () => ({ dimension: { prop: "channel" }, breakdown: { prop: "outcome" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    const fills = (m: M6.SankeyModel) => ({ ...m, srcFill: m.src.map(([n], i) => ctx.color.label(i, m.src.length, n)), dstFill: m.dst.map(([n], i) => ctx.color.category(i, n)) });
    if (!ctx.items) return { kind: "ok", model: fills(M6.SAMPLE_SANKEY) };
    const pairs = ordered(rows, ctx)
      .filter((r) => isNum(r.values[0]) && r.values[0] > 0)
      .map((r) => [labelOf(r), r.breakdown ?? labelOf(r), r.values[0] as number] as [string, string, number]);
    return okOr(fills(M6.sankeyFromPairs(pairs)), pairs.length > 0, ctx);
  },
  paint(el, m, io) {
    paintSankey(lifeCard(el, { title: titleOf(io.config, vt("Dòng chảy khách hàng")), icon: "shuffle", type: vt("Dòng chảy"), sub: vt("Dòng chuyển từ nguồn → kết quả, độ dày = lưu lượng"), cls: "pdw-dc-sankey" }), m);
  },
});

type Ribbon = { periods: string[]; cats: { name: string; ranks: number[]; fill: string }[] };

export const ribbonChart = chart<Ribbon>({
  type: "dc-ribbon",
  title: vt("Thay đổi thứ hạng"),
  icon: "waves",
  desc: vt("Thứ hạng 4 nhóm Breakdown lớn nhất qua 5 tháng gần nhất: Phương diện = Field ngày (theo tháng), Chỉ số = giá trị"),
  defaultSize: { w: 4, h: 3 },
  data: { ...NESTED, dimensionKind: "date" },
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "month" }, breakdown: { prop: "product" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    const paint = (g: typeof M4.SAMPLE_RIBBON): Ribbon => ({ periods: g.periods, cats: g.cats.map((c, i) => ({ ...c, fill: ctx.color.label(i, g.cats.length, c.name) })) });
    if (!ctx.items) return { kind: "ok", model: paint(M4.SAMPLE_RIBBON) };
    const months = lastMonths(todayLocalYmd(), 5);
    const inWin = rows.filter((r) => months.includes(r.dimension.slice(0, 7)) && r.breakdown && isNum(r.values[0]));
    const totals = new Map<string, number>();
    for (const r of inWin) totals.set(r.breakdown!, (totals.get(r.breakdown!) ?? 0) + (r.values[0] as number));
    const names = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
    if (names.length < 2) return empty(ctx);
    const series = names.map((name) => ({ name, values: months.map((m) => inWin.filter((r) => r.breakdown === name && r.dimension.slice(0, 7) === m).reduce((a, r) => a + (r.values[0] as number), 0)) }));
    return { kind: "ok", model: paint(M4.ribbonModel({ periods: months.map((m) => monthShort(Number(m.slice(5)))), series })) };
  },
  paint(el, m, io) {
    paintRibbon(lifeCard(el, { title: titleOf(io.config, vt("Thay đổi thứ hạng")), icon: "waves", type: vt("Dải thứ hạng"), sub: vt("Thứ hạng danh mục theo thời gian"), cls: "pdw-dc-ribbon" }), m);
  },
});

/** Hàng có đủ 2 Chỉ số, theo thứ tự bản ghi. */
const pairs = (rows: AggRow[], ctx: ChartModelCtx) => ordered(realValues(rows, ctx), ctx).filter((r) => isNum(r.values[0]) && isNum(r.values[1]));
const twoOf = (names: [string, string]): DataCapability => ({ dimensions: 1, measures: [2, 2], dimensionKind: "any", measureNames: names });

export const slopeChart = chart<{ rows: (M3.SlopeRow & { fill: string })[] }>({
  type: "dc-slope",
  title: vt("Thứ hạng thói quen"),
  icon: "git-commit",
  desc: vt("Thứ hạng đổi chỗ giữa hai mốc: Phương diện = hạng mục, Chỉ số Kỳ trước + Kỳ này (tự xếp hạng, cao nhất = #1)"),
  defaultSize: { w: 4, h: 4 },
  data: twoOf([vt("Kỳ trước"), vt("Kỳ này")]),
  fields: [
    { key: "beforeLabel", label: vt("Nhãn cột trái"), type: "text", placeholder: vt("TUẦN TRƯỚC"), group: "style" },
    { key: "afterLabel", label: vt("Nhãn cột phải"), type: "text", placeholder: vt("TUẦN NÀY"), group: "style" },
  ],
  defaultSpec: perNote("before", "after"),
  model(rows, ctx) {
    const paint = (rs: M3.SlopeRow[]) => ({ rows: rs.map((r, i) => ({ ...r, fill: ctx.color.label(i, rs.length, r.label) })) });
    if (!ctx.items) return { kind: "ok", model: paint(M3.SAMPLE_SLOPE) };
    const got = pairs(rows, ctx);
    const ra = M3.ranks(got.map((r) => r.values[0] as number));
    const rb = M3.ranks(got.map((r) => r.values[1] as number));
    return okOr(paint(got.map((r, i) => ({ label: labelOf(r), r0: ra[i], r1: rb[i] }))), got.length >= 2, ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Thứ hạng thói quen")), icon: "git-commit", type: vt("Độ dốc thứ hạng"), sub: vt("Thứ hạng đổi chỗ giữa hai mốc"), cls: "pdw-lp-dc-slope" });
    paintSlope(body, m.rows, str(io.config.beforeLabel, vt("TUẦN TRƯỚC")), str(io.config.afterLabel, vt("TUẦN NÀY")));
  },
});

export const dumbbellChart = chart<{ rows: M3.DumbbellRow[] }>({
  type: "dc-dumbbell",
  title: vt("Điểm gắn kết theo phòng ban"),
  icon: "crosshair",
  desc: vt("Khoảng cách giữa hai giá trị mỗi hạng mục: Phương diện = hạng mục, Chỉ số Đầu kỳ + Hiện tại"),
  defaultSize: { w: 4, h: 4 },
  data: twoOf([vt("Đầu kỳ"), vt("Hiện tại")]),
  fields: [
    { key: "max", label: vt("Thang tối đa"), type: "number", placeholder: "100", group: "style" },
    { key: "startLabel", label: vt("Nhãn đầu kỳ"), type: "text", placeholder: vt("Đầu năm"), group: "style" },
    { key: "endLabel", label: vt("Nhãn hiện tại"), type: "text", placeholder: vt("Hiện tại"), group: "style" },
  ],
  defaultSpec: perNote("start", "current"),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { rows: M3.SAMPLE_DUMBBELL } };
    const out = pairs(rows, ctx).map((r) => ({ label: labelOf(r), start: r.values[0] as number, end: r.values[1] as number }));
    return okOr({ rows: out }, out.length > 0, ctx);
  },
  paint(el, m, io) {
    const c = io.config;
    const body = lifeCard(el, { title: titleOf(c, vt("Điểm gắn kết theo phòng ban")), icon: "crosshair", type: vt("Khoảng hai mốc"), sub: vt("Khoảng cách giữa hai giá trị mỗi hạng mục"), cls: "pdw-lp-dc-dumbbell" });
    paintDumbbell(body, m.rows, num(c.max, 100), str(c.startLabel, vt("Đầu năm")), str(c.endLabel, vt("Hiện tại")));
  },
});

export const flowChartWidgets = [heatCalendarChart, heatMatrixChart, heatTableChart, histogramChart, scatterChart, waterfallChart, sankeyChart, ribbonChart, slopeChart, dumbbellChart].map((d) => ({
  ...chartWidget(d as ChartDef<unknown>),
  hugContent: true,
}));
