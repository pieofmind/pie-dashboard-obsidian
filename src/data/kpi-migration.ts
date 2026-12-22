// #34 (ADR-0012) — bảng chuyển đổi migration THEO KIỂU: cấu hình biểu đồ cũ → Phương diện/Chỉ số (dataSpec).
// Mỗi ticket sau thêm một dòng vào CHART_CONFIG_MIGRATIONS. Thuần + bất biến, chạy lại không đổi gì.
import { DC_AGGS, MEASURE_AGGS } from "./source-types";
import { LIFE_DATA, migrateLifeConfig } from "./life-data-spec";
import { GARMIN_TYPES, migrateGarminConfig } from "./garmin-data-spec";
import { at, isObj, type JsonObj } from "./json-read";

type Config = Record<string, unknown>;

/** Chuyển chuỗi y hệt `String(v)` của code cũ (object vẫn ra "[object Object]") — đổi cách chuyển chuỗi sẽ đổi dữ liệu ghi ra đĩa. */
const legacyString = (v: unknown): string => `${v as string}`;

/**
 * kpi: `dataMode: "count"` → `dataSpec` 1 Chỉ số Đếm (bộ lọc riêng `filtersJson` giữ nguyên, nên số giữ nguyên).
 * Không có `dataMode` (mặc định cũ là số tĩnh) → ghi rõ "static", vì KPI mới chưa khai sẽ hiện dữ liệu mẫu.
 * static / percent-done chưa diễn tả được bằng DataSpec → giữ (nhập tay do ticket bảng markdown chuyển).
 */
export function migrateKpiConfig(cfg: Config): Config {
  if (cfg.dataSpec && typeof cfg.dataSpec === "object") return cfg;
  if (cfg.dataMode === undefined) return { ...cfg, dataMode: "static" };
  if (cfg.dataMode !== "count") return cfg;
  const { dataMode: _drop, ...rest } = cfg;
  return { ...rest, dataSpec: { measures: [{ agg: "count" }] } };
}

// #37 — nhóm Tròn + Cột. Mỗi hàm thuần + chạy lại không đổi: chỉ đụng config chưa có ô Kiểu dáng mới
// (`shape` / `barStyle`) — đó là dấu "đã chuyển".
const LEGACY_SPEC_KEYS = ["groupProp", "metricAgg", "metricProp", "breakdownProp", "sortBy", "sortDir", "limit", "valueProp", "labelProp", "top", "donutStyle", "agg"];
const without = (cfg: Config, keys: string[]): Config => Object.fromEntries(Object.entries(cfg).filter(([k]) => !keys.includes(k)));
const str = (v: unknown, fb: string): string => (typeof v === "string" && v.trim() ? v.trim() : fb);
const posInt = (v: unknown, fb: number): number => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.max(1, Math.round(Number(v))) : fb);
const DESC = { by: "measure" as const, measureIndex: 0, dir: "desc" as const };
const measureOf = (prop: string, agg = "sum") => (prop ? { agg, prop } : { agg: "count" });
const AGGS: readonly string[] = MEASURE_AGGS;

/** Spec đã có (v10 thêm cho donut/bar-rank) hoặc suy từ field cũ — cùng luật deriveDataSpec của store. */
function specFrom(cfg: Config): Config {
  if (cfg.dataSpec && typeof cfg.dataSpec === "object") return { ...(cfg.dataSpec as Config) };
  const agg = AGGS.includes(cfg.metricAgg as string) ? (cfg.metricAgg as string) : "count";
  const prop = cfg.metricProp ? legacyString(cfg.metricProp) : "";
  const spec: Config = { measures: [prop ? { agg, prop } : { agg }] };
  if (cfg.groupProp) spec.dimension = { prop: legacyString(cfg.groupProp) };
  if (cfg.breakdownProp) spec.breakdown = { prop: legacyString(cfg.breakdownProp) };
  if (cfg.sortBy === "value" || cfg.sortBy === "label") spec.sort = cfg.sortBy === "label" ? { by: "dimension", dir: cfg.sortDir === "asc" ? "asc" : "desc" } : { ...DESC, dir: cfg.sortDir === "asc" ? "asc" : "desc" };
  return spec;
}

/** donut cũ: thiếu Phương diện thì mặc định status (như render cũ), bỏ Breakdown (Tròn không nhận). */
export function migrateDonutConfig(cfg: Config): Config {
  if (cfg.shape !== undefined) return cfg;
  const { breakdown: _b, ...spec } = specFrom(cfg);
  return { ...without(cfg, LEGACY_SPEC_KEYS), dataSpec: { ...spec, dimension: spec.dimension ?? { prop: "status" } }, shape: "donut" };
}

/** dc-donut: nhóm (mặc định category) + giá trị (trống = Đếm), top N (mặc định 5) + Khác, donutStyle → shape. */
export function migrateDcDonutConfig(cfg: Config): Config {
  if (cfg.shape !== undefined) return cfg;
  const style = str(cfg.donutStyle, "classic");
  return {
    ...without(cfg, LEGACY_SPEC_KEYS),
    dataSpec: { dimension: { prop: str(cfg.groupProp, "category") }, measures: [measureOf(str(cfg.valueProp, ""))], sort: DESC, limit: { n: posInt(cfg.top, 5), others: true } },
    shape: style === "classic" ? "donut" : style,
    caption: typeof cfg.caption === "string" ? cfg.caption : "tổng", // i18n-ignore: migration ghi vào data.json, giữ nguyên mọi ngôn ngữ
  };
}

/** dc-pie: nhóm (mặc định product) + giá trị (trống = Đếm), 3 nhóm lớn nhất + Khác, hình pie. */
export function migrateDcPieConfig(cfg: Config): Config {
  if (cfg.shape !== undefined) return cfg;
  return {
    ...without(cfg, LEGACY_SPEC_KEYS),
    dataSpec: { dimension: { prop: str(cfg.groupProp, "product") }, measures: [measureOf(str(cfg.valueProp, ""))], sort: DESC, limit: { n: 3, others: true, minRest: 2 } },
    shape: "pie",
  };
}

/** bar-rank cũ: thiếu Phương diện → status, thiếu Top N → `limit` cũ hoặc 5, có Breakdown thì Chỉ số ép Đếm (luật cũ). */
export function migrateBarRankConfig(cfg: Config): Config {
  if (cfg.barStyle !== undefined) return cfg;
  const spec = specFrom(cfg);
  const out: Config = { ...spec, dimension: spec.dimension ?? { prop: "status" }, limit: spec.limit ?? posInt(cfg.limit, 5) };
  if (out.breakdown) out.measures = [{ agg: "count" }];
  return { ...without(cfg, LEGACY_SPEC_KEYS), dataSpec: out, barStyle: "rank" };
}

/** dc-leaderboard: nhãn (mặc định title) + điểm (mặc định score) gộp `agg` (mặc định sum), cao nhất trước, top N (mặc định 5). */
export function migrateLeaderboardConfig(cfg: Config): Config {
  if (cfg.barStyle !== undefined) return cfg;
  const agg = AGGS.includes(cfg.agg as string) ? (cfg.agg as string) : "sum";
  return {
    ...without(cfg, LEGACY_SPEC_KEYS),
    dataSpec: { dimension: { prop: str(cfg.labelProp, "title") }, measures: [agg === "count" ? { agg } : { agg, prop: str(cfg.valueProp, "score") }], sort: DESC, limit: posInt(cfg.top, 5) },
    barStyle: "leaderboard",
  };
}

/** group-bars: Đếm theo nhóm (mặc định status), mọi nhóm, tổng + %. */
export function migrateGroupBarsConfig(cfg: Config): Config {
  if (cfg.barStyle !== undefined) return cfg;
  return { ...without(cfg, LEGACY_SPEC_KEYS), dataSpec: { dimension: { prop: str(cfg.groupProp, "status") }, measures: [{ agg: "count" }] }, barStyle: "total" };
}

// #38 — nhóm Đường + Số liệu + phễu / so tháng / thanh dữ liệu / bảng. Dấu "đã chuyển": `lineStyle` (Đường) hoặc
// `dataSpec` (Kiểu giữ id). Mặc định từng ô = mặc định của render cũ, để số hiển thị y hệt.
const LINE_LEGACY_KEYS = [...LEGACY_SPEC_KEYS, "dateGranularity", "metrics", "dataMode"];
const sumOf = (prop: string) => ({ agg: "sum", prop });
const monthDim = (cfg: Config) => ({ prop: str(cfg.dateProp, "date"), granularity: "month" });

/** "prop:Nhãn, prop2:Nhãn 2" → Chỉ số Tổng có nhãn; chưa khai → 1 Chỉ số thiếu Field (khung báo chọn Field). */
function metricMeasures(v: unknown): Config[] {
  const list = (typeof v === "string" ? v.split(",") : [])
    .map((part) => {
      const [prop, ...rest] = part.split(":");
      return { agg: "sum", prop: prop.trim(), label: rest.join(":").trim() || prop.trim() };
    })
    .filter((m) => m.prop);
  return list.length ? list : [{ agg: "sum" }];
}

/** Trục thời gian của line-area / kpi-spark cũ: Phương diện của spec, thiếu thì property ngày + `dateGranularity`. */
function timeDimOf(cfg: Config, spec: Config): Config {
  const dim = (spec.dimension ?? {}) as Config;
  const fb = cfg.dateGranularity === "week" || cfg.dateGranularity === "month" ? cfg.dateGranularity : "day";
  return { prop: str(dim.prop, str(cfg.dateProp, "date")), granularity: dim.granularity ?? fb };
}

/** line-area cũ: render chỉ đọc Phương diện ngày + Chỉ số (+ dateRange); sort/limit/Breakdown bị bỏ qua nên bỏ luôn. */
export function migrateLineAreaConfig(cfg: Config): Config {
  if (cfg.lineStyle !== undefined) return cfg;
  const spec = specFrom(cfg);
  const dataSpec: Config = { dimension: timeDimOf(cfg, spec), measures: spec.measures, ...(spec.dateRange ? { dateRange: spec.dateRange } : {}) };
  return { ...without(cfg, LINE_LEGACY_KEYS), dataSpec, lineStyle: "area" };
}

/** dc-line: tổng `valueProp` (mặc định amount) theo tháng, 10 tháng gần nhất → kiểu thẻ xu hướng. */
export function migrateDcLineConfig(cfg: Config): Config {
  if (cfg.lineStyle !== undefined) return cfg;
  return { ...without(cfg, LINE_LEGACY_KEYS), dataSpec: { dimension: monthDim(cfg), measures: [sumOf(str(cfg.valueProp, "amount"))] }, lineStyle: "card" };
}

/** dc-stacked-area: nhóm (mặc định source) × tháng, giá trị trống = Đếm, 8 tháng, 3 nhóm lớn nhất → miền xếp chồng. */
export function migrateStackedAreaConfig(cfg: Config): Config {
  if (cfg.lineStyle !== undefined) return cfg;
  const dataSpec = { dimension: monthDim(cfg), breakdown: { prop: str(cfg.groupProp, "source") }, measures: [measureOf(str(cfg.valueProp, ""))] };
  return { ...without(cfg, LINE_LEGACY_KEYS), dataSpec, lineStyle: "stacked" };
}

/**
 * kpi-spark: đường luôn Đếm theo mốc (Chỉ số 1); số lớn = Chỉ số đo (Chỉ số 2) khi có phép khác Đếm + Field.
 * `percent-done` (tỉ lệ done) chưa có Chỉ số tương đương → thành KPI tỉ lệ done (migrateWidgets đổi Kiểu).
 */
export function migrateKpiSparkConfig(cfg: Config): Config {
  if (cfg.lineStyle !== undefined) return cfg;
  if (cfg.dataMode === "percent-done") return { ...without(cfg, [...LINE_LEGACY_KEYS, "dateProp", "days", "dataSpec"]), dataMode: "percent-done" };
  const spec = specFrom(cfg);
  const m = (spec.measures as Config[] | undefined)?.[0];
  const measures = [{ agg: "count" }, ...(m && m.agg !== "count" && m.prop ? [m] : [])];
  return { ...without(cfg, LINE_LEGACY_KEYS), dataSpec: { dimension: timeDimOf(cfg, spec), measures }, lineStyle: "spark" };
}

const metricSpec = (cfg: Config) => ({ dimension: { prop: str(cfg.dateProp, "date"), granularity: "day" }, measures: metricMeasures(cfg.metrics) });

/** dc-spark-rows: mỗi chỉ số `prop:Nhãn` = 1 Chỉ số theo ngày, 7 kỳ → danh sách chỉ số. */
export function migrateSparkRowsConfig(cfg: Config): Config {
  if (cfg.lineStyle !== undefined) return cfg;
  return { ...without(cfg, LINE_LEGACY_KEYS), dataSpec: metricSpec(cfg), lineStyle: "rows" };
}

/** dc-scorecard (giữ Kiểu): như danh sách chỉ số, 8 kỳ. */
export function migrateScorecardConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return { ...without(cfg, LINE_LEGACY_KEYS), dataSpec: metricSpec(cfg) };
}

/** dc-funnel (giữ Kiểu): Đếm theo giai đoạn (mặc định stage); thứ tự giai đoạn ở ô `stages`. */
export function migrateFunnelConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return { ...without(cfg, ["stageProp"]), dataSpec: { dimension: { prop: str(cfg.stageProp, "stage") }, measures: [{ agg: "count" }] } };
}

/** dc-grouped-bars (giữ Kiểu): tổng `valueProp` (mặc định amount) theo tháng; mô hình tự so cùng tháng năm trước. */
export function migrateGroupedBarsConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return { ...without(cfg, ["valueProp"]), dataSpec: { dimension: monthDim(cfg), measures: [sumOf(str(cfg.valueProp, "amount"))] } };
}

/** dc-databar (giữ Kiểu): tổng giá trị theo nhãn + Δ% trung bình + số giá trị Δ (phân biệt "không có Δ"). */
export function migrateDataBarConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  const delta = str(cfg.deltaProp, "growth");
  const avg = { agg: "avg", prop: delta };
  const has = { agg: "count-distinct", prop: delta };
  const measures = [sumOf(str(cfg.valueProp, "revenue")), avg, has];
  return { ...without(cfg, ["labelProp", "valueProp", "deltaProp"]), dataSpec: { dimension: { prop: str(cfg.labelProp, "region") }, measures } };
}

/** dc-table → Bảng (collection, Kiểu hiển thị table): cột + tên cột, cột trạng thái thành chip, 8 dòng mặc định. */
export function migrateDcTableConfig(cfg: Config): Config {
  const cols = (typeof cfg.columns === "string" && cfg.columns.trim() ? cfg.columns : "status:Trạng thái") // i18n-ignore: migration ghi vào data.json, giữ nguyên mọi ngôn ngữ
    .split(",")
    .map((part) => {
      const [prop, ...rest] = part.split(":");
      return { prop: prop.trim(), label: rest.join(":").trim() || prop.trim() };
    })
    .filter((c) => c.prop);
  const status = str(cfg.statusProp, "status");
  const types = { ...((cfg.propTypes as Config | undefined) ?? {}), ...(cols.some((c) => c.prop === status) ? { [status]: "status" } : {}) };
  return {
    ...without(cfg, ["columns", "titleHead"]),
    view: "table",
    visibleProps: cols.map((c) => c.prop).join(","),
    propLabels: [...cols.map((c) => `${c.prop}:${c.label}`), `title:${str(cfg.titleHead, "Tên")}`].join(", "), // i18n-ignore: migration ghi vào data.json, giữ nguyên mọi ngôn ngữ
    ...(Object.keys(types).length ? { propTypes: types } : {}),
    limit: posInt(cfg.limit, 8),
  };
}

// #38 (v23) — ba Kiểu giữ id, vào hợp đồng. Dấu "đã chuyển": `dataSpec`. Mặc định = mặc định của render cũ.
const aggOr = (v: unknown, fb: string) => (typeof v === "string" && (DC_AGGS as readonly string[]).includes(v) ? v : fb);

/** dc-combo: cột = Chỉ số 1 (mặc định tổng revenue), đường = Chỉ số 2 (mặc định TB roas); trục ngày (tháng) hoặc Phương diện. */
export function migrateComboConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  const measure = (agg: string, prop: string) => (agg === "count" ? { agg } : { agg, prop });
  const bar = measure(aggOr(cfg.barAgg, "sum"), str(cfg.barProp, "revenue"));
  const line = measure(aggOr(cfg.lineAgg, "avg"), str(cfg.lineProp, "roas"));
  const measures = [bar, line];
  const gran = ["month", "week", "day"].includes(cfg.granularity as string) ? cfg.granularity : "month";
  const cat = str(cfg.categoryProp, "");
  // Phương diện chưa chọn thì bỏ trống: khung báo thiếu thay vì gộp hết vào một nhóm.
  const dimension = cfg.xMode === "category" ? (cat ? { prop: cat } : undefined) : { prop: str(cfg.dateProp, "date"), granularity: gran };
  return { ...without(cfg, ["barProp", "lineProp", "barAgg", "lineAgg", "xMode", "granularity", "categoryProp"]), dataSpec: { ...(dimension ? { dimension } : {}), measures } };
}

/** dc-pivot: nhóm hàng × hàng con × cột, ô = tổng giá trị. */
export function migratePivotConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  const dataSpec = { dimension: { prop: str(cfg.groupProp, "region") }, breakdown: { prop: str(cfg.subProp, "product") }, column: { prop: str(cfg.colProp, "quarter") }, measures: [sumOf(str(cfg.valueProp, "amount"))] };
  return { ...without(cfg, ["groupProp", "subProp", "colProp", "valueProp"]), dataSpec };
}

/** dc-kpi-tiles: nhãn = Phương diện, giá trị + mục tiêu = 2 Chỉ số Tổng; đơn vị/Δ vẫn là property đọc theo bản ghi. */
export function migrateKpiTilesConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  const dataSpec = { dimension: { prop: str(cfg.labelProp, "title") }, measures: [sumOf(str(cfg.valueProp, "value")), sumOf(str(cfg.targetProp, "target"))] };
  return { ...without(cfg, ["labelProp", "valueProp", "targetProp"]), dataSpec };
}


// #42 — nhóm đo/tiến độ. Dấu "đã chuyển": `gaugeStyle` (họ gauge), `ringValue` (họ rings), `dataSpec` (Kiểu giữ id).
// Mặc định từng ô = mặc định của render cũ (mỗi bản ghi một dòng, nhãn = tên note), để số hiển thị y hệt.
const PROGRESS_LEGACY_KEYS = ["labelProp", "valueProp", "targetProp", "agg"];
const titleDim = (cfg: Config) => ({ prop: str(cfg.labelProp, "title") });
const valueTarget = (cfg: Config, value: string) => [sumOf(str(cfg.valueProp, value)), sumOf(str(cfg.targetProp, "target"))];
const marked = (cfg: Config, key: string) => cfg[key] !== undefined;

/** gauge cũ: Chỉ số đầu của spec (bỏ Phương diện), `target` giữ; percent-done giữ `dataMode` (nhánh cũ); số tĩnh giữ `value`. */
export function migrateGaugeConfig(cfg: Config): Config {
  if (marked(cfg, "gaugeStyle")) return cfg;
  const bound = !!cfg.collectionId || !!cfg.sourceKind;
  const keep = cfg.dataMode === "percent-done" ? [] : ["dataMode"];
  const out: Config = { ...without(cfg, [...LEGACY_SPEC_KEYS, ...keep]), gaugeStyle: "single" };
  if (bound && cfg.dataMode !== "percent-done") out.dataSpec = { measures: [(specFrom(cfg).measures as Config[])[0]] };
  return out;
}

/** dc-gauge: một số gộp `agg` (mặc định trung bình) của `valueProp` (mặc định score), thang `max`. */
export function migrateDcGaugeConfig(cfg: Config): Config {
  if (marked(cfg, "gaugeStyle")) return cfg;
  const agg = (DC_AGGS as readonly string[]).includes(cfg.agg as string) ? (cfg.agg as string) : "avg";
  return { ...without(cfg, PROGRESS_LEGACY_KEYS), dataSpec: { measures: [agg === "count" ? { agg } : { agg, prop: str(cfg.valueProp, "score") }] }, gaugeStyle: "zones" };
}

/** Dấu đã chuyển của họ đích: gauge → `gaugeStyle`, rings → `ringValue`. */
const markOf = (style: Config) => ("gaugeStyle" in style ? "gaugeStyle" : "ringValue");
/** Mỗi bản ghi = 1 % (dc-mini-gauges / dc-activity-rings / dc-radial-bars). */
const pctTo = (style: Config, value: string) => (cfg: Config): Config => {
  if (marked(cfg, markOf(style))) return cfg;
  return { ...without(cfg, PROGRESS_LEGACY_KEYS), dataSpec: { dimension: titleDim(cfg), measures: [sumOf(str(cfg.valueProp, value))] }, ...style };
};
/** Mỗi bản ghi = 1 KPI có Mục tiêu (dc-kpi-gauges / dc-kpi-rings). */
const kpiTo = (style: Config) => (cfg: Config): Config => {
  if (marked(cfg, markOf(style))) return cfg;
  return { ...without(cfg, PROGRESS_LEGACY_KEYS), dataSpec: { dimension: titleDim(cfg), measures: valueTarget(cfg, "value") }, ...style };
};

/** rings cũ: % = tỉ trọng trên tổng (luật cũ), spec giữ; `ringStyle` activity/course giữ. */
export function migrateRingsConfig(cfg: Config): Config {
  if (marked(cfg, "ringValue")) return cfg;
  const bound = !!cfg.collectionId || !!cfg.sourceKind;
  return { ...without(cfg, LEGACY_SPEC_KEYS), ...(bound ? { dataSpec: specFrom(cfg) } : {}), ringStyle: cfg.ringStyle === "course" ? "course" : "activity", ringValue: "share" };
}

/** Kiểu giữ id có 2 Chỉ số Giá trị + Mục tiêu (bullet / nhiệt kế / thực tế). */
export function migrateValueTargetConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return { ...without(cfg, PROGRESS_LEGACY_KEYS), dataSpec: { dimension: titleDim(cfg), measures: valueTarget(cfg, "value") } };
}

/** dc-progress-list: Giá trị (mặc định progress), Mục tiêu chỉ khi `targetProp` đã khai (trống = Giá trị đã là %). */
export function migrateProgressListConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  const target = typeof cfg.targetProp === "string" ? cfg.targetProp.trim() : "";
  return { ...without(cfg, PROGRESS_LEGACY_KEYS), dataSpec: { dimension: titleDim(cfg), measures: [sumOf(str(cfg.valueProp, "progress")), ...(target ? [sumOf(target)] : [])] } };
}

/** Kiểu cũ → Kiểu gộp (#37). Kiểu không có ở đây giữ nguyên id. */
// #43 phần 2 — nhóm phân bố + dòng chảy, giữ id. Dấu "đã chuyển" = `dataSpec`; mặc định từng ô = mặc định render cũ.
/** Ô giá trị cũ: trống = đếm bản ghi, có = tổng. */
const valueOrCount = (v: unknown) => (typeof v === "string" && v.trim() ? sumOf(v.trim()) : { agg: "count" });
/** Phần tử đầu của ô "a, b, c"; trống = fallback. */
const firstOf = (v: unknown, fb: string) => (typeof v === "string" ? v.split(",").map((x) => x.trim()).find(Boolean) : undefined) ?? fb;
/** Spec dựng từ ô cũ, bỏ các ô đó. */
const specTo = (spec: (c: Config) => Config, drop: string[]) => (cfg: Config): Config =>
  cfg.dataSpec !== undefined ? cfg : { ...without(cfg, drop), dataSpec: spec(cfg) };

/** dc-heattable: "prop:Nhãn, …" → mỗi chỉ số một Chỉ số Trung bình có tên; chưa khai chỉ số thì để nguyên (mặc định của Kiểu). */
export function migrateHeatTableConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  const metrics = (typeof cfg.metrics === "string" ? cfg.metrics : "")
    .split(",")
    .map((part) => {
      const [prop, ...rest] = part.split(":");
      return { agg: "avg", prop: prop.trim(), label: rest.join(":").trim() || prop.trim() };
    })
    .filter((m) => m.prop);
  if (!metrics.length) return cfg;
  return { ...without(cfg, ["colProp", "metrics"]), dataSpec: { dimension: { prop: str(cfg.colProp, "weekday") }, measures: metrics } };
}

/** dc-waterfall: danh mục → Phương diện, loại thu/chi → Breakdown; "tháng này" → Phạm vi ngày mặc định (sửa được). */
export function migrateWaterfallConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return {
    ...without(cfg, ["amountProp", "categoryProp", "typeProp"]),
    dataSpec: { dimension: { prop: str(cfg.categoryProp, "category") }, breakdown: { prop: str(cfg.typeProp, "type") }, measures: [sumOf(str(cfg.amountProp, "amount"))] },
    ...(cfg.dateRangeDefault === undefined ? { dateRangeProp: str(cfg.dateProp, "date"), dateRangeDefault: { period: "month", offset: 0 } } : {}),
  };
}

export const CHART_TYPE_MERGE: Record<string, string> = {
  "dc-donut": "donut",
  "dc-pie": "donut",
  "dc-leaderboard": "bar-rank",
  "group-bars": "bar-rank",
  // #38
  "dc-line": "line-area",
  "dc-stacked-area": "line-area",
  "kpi-spark": "line-area",
  "dc-spark-rows": "line-area",
  "dc-table": "collection",
  // #42
  "dc-gauge": "gauge",
  "dc-mini-gauges": "gauge",
  "dc-kpi-gauges": "gauge",
  "dc-activity-rings": "rings",
  "dc-kpi-rings": "rings",
  "dc-radial-bars": "rings",
};

/** Kiểu widget (id CŨ) → hàm chuyển config của nó. */
export const CHART_CONFIG_MIGRATIONS: Record<string, (cfg: Config) => Config> = {
  kpi: migrateKpiConfig,
  donut: migrateDonutConfig,
  "dc-donut": migrateDcDonutConfig,
  "dc-pie": migrateDcPieConfig,
  "bar-rank": migrateBarRankConfig,
  "dc-leaderboard": migrateLeaderboardConfig,
  "group-bars": migrateGroupBarsConfig,
  "line-area": migrateLineAreaConfig,
  "dc-line": migrateDcLineConfig,
  "dc-stacked-area": migrateStackedAreaConfig,
  "kpi-spark": migrateKpiSparkConfig,
  "dc-spark-rows": migrateSparkRowsConfig,
  "dc-scorecard": migrateScorecardConfig,
  "dc-funnel": migrateFunnelConfig,
  "dc-grouped-bars": migrateGroupedBarsConfig,
  "dc-databar": migrateDataBarConfig,
  "dc-table": migrateDcTableConfig,
  "dc-combo": migrateComboConfig,
  "dc-pivot": migratePivotConfig,
  "dc-kpi-tiles": migrateKpiTilesConfig,
  gauge: migrateGaugeConfig,
  "dc-gauge": migrateDcGaugeConfig,
  "dc-mini-gauges": pctTo({ gaugeStyle: "mini" }, "percent"),
  "dc-kpi-gauges": kpiTo({ gaugeStyle: "kpi" }),
  rings: migrateRingsConfig,
  "dc-activity-rings": pctTo({ ringStyle: "activity", ringValue: "percent" }, "progress"),
  "dc-radial-bars": pctTo({ ringStyle: "radial", ringValue: "percent" }, "progress"),
  "dc-kpi-rings": kpiTo({ ringStyle: "kpi", ringValue: "percent" }),
  "dc-bullet": migrateValueTargetConfig,
  "dc-kpi-thermo": migrateValueTargetConfig,
  "dc-actual-target": migrateValueTargetConfig,
  "dc-progress-list": migrateProgressListConfig,
  // #43
  "dc-treemap": migrateTreemapConfig,
  "dc-sunburst": migrateSunburstConfig,
  "dc-decomp": migrateDecompConfig,
  // #43 phần 2
  "dc-heat-calendar": specTo((c) => ({ dimension: { prop: str(c.dateProp, "date"), granularity: "day" }, measures: [valueOrCount(c.valueProp)] }), ["valueProp"]),
  "dc-heat-matrix": specTo((c) => ({ dimension: { prop: str(c.dateProp, "date") }, breakdown: { prop: str(c.timeProp, "time") }, measures: [valueOrCount(c.valueProp)] }), ["timeProp", "valueProp"]),
  "dc-heattable": migrateHeatTableConfig,
  "dc-histogram": specTo((c) => ({ dimension: { prop: "title" }, measures: [sumOf(str(c.valueProp, "value"))] }), ["valueProp"]),
  "dc-scatter": specTo((c) => ({ dimension: { prop: "title" }, measures: [sumOf(str(c.xProp, "cost")), sumOf(str(c.yProp, "revenue")), ...(str(c.sizeProp, "") ? [sumOf(str(c.sizeProp, ""))] : [])] }), ["xProp", "yProp", "sizeProp"]),
  "dc-waterfall": migrateWaterfallConfig,
  "dc-sankey": specTo((c) => ({ dimension: { prop: str(c.fromProp, "channel") }, breakdown: { prop: str(c.toProp, "outcome") }, measures: [valueOrCount(c.valueProp)] }), ["fromProp", "toProp", "valueProp"]),
  "dc-ribbon": specTo((c) => ({ dimension: { prop: str(c.dateProp, "date"), granularity: "month" }, breakdown: { prop: str(c.groupProp, "product") }, measures: [valueOrCount(c.valueProp)] }), ["groupProp", "valueProp"]),
  "dc-slope": specTo((c) => ({ dimension: { prop: str(c.labelProp, "title") }, measures: [sumOf(str(c.beforeProp, "before")), sumOf(str(c.afterProp, "after"))] }), ["labelProp", "beforeProp", "afterProp"]),
  // #43 phần 3
  "dc-radar": specTo((c) => ({ dimension: { prop: str(c.labelProp, "title") }, measures: [sumOf(str(c.valueProp, "score")), ...(c.compareProp === "" ? [] : [sumOf(str(c.compareProp, "previous"))])] }), ["labelProp", "valueProp", "compareProp"]),
  // Một yếu tố mỗi widget (Phương diện) — yếu tố thứ 2 trở đi trong `factorProps` bị bỏ (Phương diện chỉ có một).
  "dc-influencers": specTo((c) => ({ dimension: { prop: firstOf(c.factorProps, "channel") }, breakdown: { prop: str(c.outcomeProp, "won") }, measures: [{ agg: "count" }] }), ["factorProps", "outcomeProp"]),
  "dc-tilemap": specTo((c) => ({ dimension: { prop: str(c.regionProp, "region") }, measures: [sumOf(str(c.valueProp, "revenue"))] }), ["regionProp", "valueProp"]),
  "dc-narrative": specTo((c) => ({ dimension: { prop: str(c.dateProp, "date"), granularity: "month" }, ...optDim(c.groupProp), measures: [valueOrCount(c.valueProp)] }), ["groupProp", "valueProp"]),
  "dc-code-visual": specTo((c) => ({ dimension: { prop: "title" }, measures: [sumOf(str(c.xProp, "spend")), sumOf(str(c.yProp, "revenue"))] }), ["xProp", "yProp"]),
  "dc-dumbbell": specTo((c) => ({ dimension: { prop: str(c.labelProp, "title") }, measures: [sumOf(str(c.startProp, "start")), sumOf(str(c.endProp, "current"))] }), ["labelProp", "startProp", "endProp"]),
  // #47 — widget Life (Chuyên dụng): ô property cũ → dataSpec, giữ id.
  ...Object.fromEntries(Object.keys(LIFE_DATA).map((t) => [t, (c: Config) => migrateLifeConfig(t, c)])),
  // #46 — widget Garmin (Chuyên dụng): dateProp → dataSpec với Field mặc định của mô hình, giữ id.
  ...Object.fromEntries(GARMIN_TYPES.map((t) => [t, (c: Config) => migrateGarminConfig(t, c)])),
};

// #43 — nhóm phân cấp. Dấu "đã chuyển" = `dataSpec`. Mặc định từng ô = mặc định render cũ để số hiển thị y hệt.
const optDim = (v: unknown) => (typeof v === "string" && v.trim() ? { breakdown: { prop: v.trim() } } : {});

/** dc-treemap: nhóm cha (mặc định department) → Phương diện, nhóm con (tuỳ chọn) → Breakdown. */
export function migrateTreemapConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return { ...without(cfg, ["groupProp", "subProp", "valueProp"]), dataSpec: { dimension: { prop: str(cfg.groupProp, "department") }, ...optDim(cfg.subProp), measures: [valueOrCount(cfg.valueProp)] } };
}

/** dc-sunburst: tầng cha (category) → Phương diện, tầng con (subcategory) → Breakdown. */
export function migrateSunburstConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return { ...without(cfg, ["parentProp", "childProp", "valueProp"]), dataSpec: { dimension: { prop: str(cfg.parentProp, "category") }, breakdown: { prop: str(cfg.childProp, "subcategory") }, measures: [valueOrCount(cfg.valueProp)] } };
}

/** dc-decomp: nhánh (region) → Phương diện, tổng giá trị (revenue). Nhãn gốc + định dạng giữ. */
export function migrateDecompConfig(cfg: Config): Config {
  if (cfg.dataSpec !== undefined) return cfg;
  return { ...without(cfg, ["splitProp", "valueProp"]), dataSpec: { dimension: { prop: str(cfg.splitProp, "region") }, measures: [sumOf(str(cfg.valueProp, "revenue"))] } };
}

/** Kiểu đích theo config (khi một Kiểu cũ tách hai nơi): kpi-spark tỉ lệ done → KPI (#38). */
function mergedType(type: string, cfg: Config): string {
  if (type === "kpi-spark" && cfg.dataMode === "percent-done") return "kpi";
  return CHART_TYPE_MERGE[type] ?? type;
}

interface WidgetLike {
  type?: unknown;
  config?: unknown;
}

function migrateWidgets<T extends WidgetLike>(widgets: T[]): T[] {
  return widgets.map((w) => {
    const fn = typeof w?.type === "string" ? CHART_CONFIG_MIGRATIONS[w.type] : undefined;
    if (!fn) return w;
    const config = w.config && typeof w.config === "object" ? (w.config as Config) : {};
    return { ...w, type: mergedType(w.type as string, config), config: fn(config) };
  });
}

/** Áp `fix` lên widgets của mọi dashboard + template tự lưu (dữ liệu lưu không kiểu). */
function mapAllWidgets(d: unknown, fix: (widgets: unknown[]) => unknown[]): unknown {
  const o = d as JsonObj | null | undefined;
  const dl = o?.dashboards;
  const tl = o?.customTemplates;
  const dashboards = Array.isArray(dl) ? (dl as unknown[]).map((dash) => (isObj(dash) && Array.isArray(dash.widgets) ? { ...dash, widgets: fix(dash.widgets as unknown[]) } : dash)) : dl;
  const customTemplates = Array.isArray(tl)
    ? (tl as unknown[]).map((t) => {
        const b = at(t, "bundle");
        return isObj(b) && Array.isArray(b.widgets) ? { ...(t as JsonObj), bundle: { ...b, widgets: fix(b.widgets as unknown[]) } } : t;
      })
    : tl;
  return { ...o, dashboards, customTemplates };
}

/** Áp bảng chuyển đổi cho mọi widget của mọi dashboard + template tự lưu. */
export function migrateKpiWidgets(d: unknown): unknown {
  return mapAllWidgets(d, (widgets) => migrateWidgets(widgets as WidgetLike[]));
}

/**
 * #53 (v24) — ô riêng `topN` (+ `sort`) của dc-combo → mục Hiển thị chung (`dataSpec.limit`).
 * Chỉ Phương diện nhóm mới có Top N. Bản cũ cắt SAU khi sắp: Cột tăng dần = N nhỏ nhất (dưới cùng),
 * Theo tên = N tên đầu (sắp theo Phương diện A→Z rồi lấy trên cùng). Đã có `limit` thì giữ.
 */
export function migrateComboLimit(cfg: Config): Config {
  const { topN, ...rest } = cfg;
  const spec = rest.dataSpec as Config | undefined;
  if (!spec || !spec.dimension || at(spec.dimension, "granularity") || spec.limit !== undefined) return "topN" in cfg ? rest : cfg;
  const n = Number.isFinite(Number(topN)) && Number(topN) > 0 ? Math.min(50, Math.round(Number(topN))) : 8;
  if (rest.sort === "label") return { ...rest, dataSpec: { ...spec, sort: { by: "dimension", dir: "asc" }, limit: { n, from: "top" } } };
  return { ...rest, dataSpec: { ...spec, limit: { n, from: rest.sort === "bar-asc" ? "bottom" : "top" } } };
}

/** Áp migrateComboLimit cho mọi dc-combo của mọi dashboard + template tự lưu. */
export function migrateComboLimits(d: unknown): unknown {
  return mapAllWidgets(d, (widgets) =>
    widgets.map((w) => (isObj(w) && w.type === "dc-combo" && w.config && typeof w.config === "object" ? { ...w, config: migrateComboLimit(w.config as Config) } : w)),
  );
}
