// #34 (ADR-0012) — HỢP ĐỒNG BIỂU ĐỒ CHUNG kiểu Looker. Một loại biểu đồ chỉ khai: Kiểu, khả năng dữ liệu,
// ô Kiểu dáng, hàm thuần "hàng đã gộp → mô hình" (ok | rỗng kèm lý do), hàm vẽ, dữ liệu mẫu.
// `chartWidget()` biến định nghĩa đó thành WidgetDef bình thường và lo HẾT phần khung: tìm Entity, nạp, hợp bộ
// lọc dashboard, gộp bằng aggregate() chung, gọi mô hình, vẽ khối rỗng/lỗi/mẫu chuẩn, Cross-filter, đăng ký/huỷ.
import { fitChartSvgs } from "./svg-fit";
import type { WidgetCtx, WidgetDef, WidgetField } from "../registry";
import { resolveCollectionSpecOrError } from "../registry";
import type { CollectionItem, DataSpec } from "../data/source-types";
import { compareQuery, effectiveCompare, shiftKey, type CompareResult } from "../data/compare-period";
import type { AggRow } from "../data/query";
import { aggregate, buildCrossFilterClause, mergeGlobalFilters } from "../data/query";
import { applyExprMeasures, applyRowExprMeasures, joinSpec, needsJoin, RelationJoinError, splitRelRef, UNMATCHED_LABEL } from "../data/relations";
import { configRelRefs } from "../data/relation-model";
import { sideFilters } from "../data/join-filters";
import { dateFieldOf, lastDateGap } from "../data/aggregate";
import { effectiveDateFilters, readDateScope } from "../data/date-scope";
import type { DataCapability } from "../data/data-panel";
import { addEditButton, renderWidgetError } from "./widget-error";
import { formatWith, resolveNumberFormat } from "../data/number-format";
import type { FieldSpec } from "../types";
import { categoryColor, roleVar, scaleColor, seriesColor } from "./chart-models";
import { statusLevel, type StatusScale } from "../data/status-scale";
import { matchRule, type CondRule } from "../data/cond-format";
import { aggRowsToCsv, downloadCsv, drillButtons, metricsButton, renderDrillReset, renderWidgetToolbar, sortButton, type ToolbarButton } from "./widget-toolbar";
import { drillSpec, drillState, type DrillState } from "../data/drill";
import { optionLabel } from "../option-labels";
import { drawnIndices, filterByRange, measureName, mergeTemp, metricSpec, optionalOn, sliderBounds, sliderOn, type TempMetrics } from "../data/metric-options";
import { renderMetricSlider } from "./metric-slider";
import { sliceByZoom, type Zoom } from "../data/zoom";
import { parseRefLines, resolveRefLines, type RefLine } from "../data/ref-lines";
import { applyRunningCalcs } from "../data/running-calc";
import { isRollupItems, rawCount } from "../data/rollup";
import { RollupUnsupportedError } from "../data/errors";
import { effectiveFields } from "../data/effective-schema";
import { vt } from "../i18n";

export { sliceByZoom };

/** #64 — đường tham chiếu của `config.refLines` trên dãy giá trị đang vẽ (Chỉ số 1, theo thứ tự trục). */
export function refLinesOf(values: Array<number | null>, ctx: ChartModelCtx): RefLine[] {
  const cfgs = parseRefLines(ctx.config.refLines);
  return cfgs.length ? resolveRefLines(values, cfgs, { format: ctx.format, status: (v) => ctx.color.status(v, 0), target: ctx.target }) : [];
}

/** #64 — Ô Kiểu dáng chung "Đường tham chiếu" (khoá chung, giữ khi đổi loại). */
export const REF_LINES_FIELD: WidgetField = { key: "refLines", label: vt("Đường tham chiếu"), type: "ref-lines", group: "style" };

/** #65 — Ô Kiểu dáng "Định dạng có điều kiện": quy tắc của widget, ghi đè quy tắc của Field cùng tên. */
export const COND_RULES_FIELD: WidgetField = { key: "condRules", label: vt("Định dạng có điều kiện"), type: "cond-rules", group: "style" };

/** Vì sao biểu đồ rỗng — mỗi lý do một câu cho người dùng biết phải làm gì. */
export type EmptyReason = "noRows" | "incompleteSpec" | "allNull" | "noDateField";

/** Câu hiện trong khối rỗng chuẩn. */
export const EMPTY_TEXT: Record<EmptyReason, string> = {
  noRows: vt("Chưa có dòng nào — kiểm tra thư mục, tag hoặc bộ lọc của nguồn"),
  incompleteSpec: vt("Chưa đủ Chỉ số — chọn Field cho Chỉ số trong phần Sửa"),
  allNull: vt("Mọi giá trị đều trống — chọn Field khác cho Chỉ số trong phần Sửa"),
  noDateField: vt("Phép Gần nhất cần Field ngày — chọn Field ngày cho View hoặc thêm Field kiểu ngày vào Entity"),
};

/** Kết quả hàm mô hình: vẽ được, hoặc rỗng kèm lý do. */
export type ModelResult<M> = { kind: "ok"; model: M } | { kind: "empty"; reason: EmptyReason };

/** Nhóm trong bộ đổi loại (ADR-0012): Bản ghi / Biểu đồ (+ nhóm con Số liệu) / Chuyên dụng. */
export type SwitchGroup = "records" | "charts" | "metrics" | "special";

/**
 * Màu theo Vai trò (ADR-0011) — hàm mô hình/vẽ CHỈ lấy màu ở đây, không tự gọi helper sắc.
 * `category` nhận cả nhãn để #45 (Màu theo nhãn) đổi bên trong một chỗ mà không đụng từng biểu đồ.
 */
export interface ChartColors {
  series(i: number, n: number): string;
  category(i: number, label: string): string;
  /** #45 — màu của MỘT NHÃN (lát tròn, nhóm Breakdown): có bản đồ Màu theo nhãn của dashboard thì theo ô của nhãn, không thì theo thứ tự như series. */
  label(i: number, n: number, label: string): string;
  scale(i: number, n: number): string;
  /** Màu Trạng thái của giá trị Chỉ số thứ `measureIndex`; undefined khi Measure không có ngưỡng. */
  status(value: number | null, measureIndex: number): string | undefined;
  /** #65 — màu Trạng thái theo quy tắc định dạng có điều kiện của Field Chỉ số thứ `measureIndex`; undefined = không quy tắc nào khớp. */
  rule?(value: number | null, measureIndex: number): string | undefined;
}

/** Ngữ cảnh cấp cho hàm mô hình — thuần, không DOM, không nạp. */
export interface ChartModelCtx {
  spec: DataSpec;
  color: ChartColors;
  /** Số bản ghi TRƯỚC khi gộp (phân biệt "không có dòng" với "có dòng nhưng giá trị trống"). */
  itemCount: number;
  format: (n: number | null) => string;
  /** Có kiểu định dạng do người dùng khai (widget hoặc Field) — chưa có thì KPI giữ số thô như cũ. */
  formatExplicit?: boolean;
  config: Record<string, unknown>;
  /** #56 — đoạn Thu phóng tạm đang áp (chỉ có khi Thu phóng bật và Kiểu có trục liên tục). */
  zoom?: Zoom;
  /** #64 — ngưỡng "Tốt" của Chỉ số 1 (#21): Mục tiêu khi đường hằng số để trống. */
  target?: number;
  /** Có khi định nghĩa khai `baseline`: cùng spec gộp trên nguồn BỎ bộ lọc riêng (mốc so sánh). */
  baseline?: AggRow[];
  /** Có khi định nghĩa khai `overall`: cùng Chỉ số gộp trên MỌI bản ghi, bỏ Phương diện (số lớn cạnh chuỗi thời gian). Mẫu: không có. */
  overall?: AggRow[];
  /** Bản ghi đã nạp + lọc (mẫu: không có) — chỉ để đọc CHỮ theo bản ghi (đơn vị, Δ) và thứ tự xuất hiện; số vẫn lấy từ `rows`. */
  items?: CollectionItem[];
  /** #59 — có khi So sánh đang bật (widget hoặc Dashboard) và widget đã Bind: cùng spec gộp trên kỳ so. */
  compare?: CompareResult;
  /** #80 — bản ghi là dòng của bảng tổng hợp: đọc `items` ném RollupUnsupportedError (Kiểu cần dòng thô báo rõ). */
  rollup?: boolean;
}

/** Những gì hàm vẽ được dùng; Cross-filter đi qua đây, không tự dựng FilterClause. */
export interface ChartPaintIO {
  ctx: WidgetCtx;
  config: Record<string, unknown>;
  /**
   * Phát lọc chéo trên Phương diện của spec với giá trị `value`. Chỉ gọi từ thao tác người dùng.
   * undefined = không lọc chéo được (tắt `allowCrossFilter` hoặc spec không có Phương diện) → đừng cho bấm.
   */
  crossFilter?: (value: string) => void;
  /** Giá trị Phương diện đang được lọc trên Dashboard (để làm mờ phần không chọn). */
  isSelected(value: string): boolean;
  anySelected: boolean;
  /** #56 — đặt đoạn Thu phóng tạm. undefined = không phóng được (tắt công tắc, chế độ sửa, hoặc Kiểu không có trục liên tục) → đừng nhận thao tác kéo. */
  zoom?: (range: Zoom) => void;
}

/** Định nghĩa một loại biểu đồ trên hợp đồng chung. */
export interface ChartDef<M> {
  type: string;
  title: string;
  icon: string;
  desc?: string;
  defaultSize: { w: number; h: number };
  group: SwitchGroup;
  data: DataCapability;
  /** Ô cấu hình riêng (Kiểu dáng dùng group "style"); khoá chung xem SHARED_STYLE_KEYS ở chart-switch.ts. */
  fields?: WidgetField[];
  /** #56 — Kiểu (theo config) có trục thời gian/liên tục để Thu phóng không. Không khai = không. */
  zoomable?: (config: Record<string, unknown>) => boolean;
  /** Cần mốc so sánh (gộp lại khi bỏ bộ lọc riêng) — vd thanh tỷ lệ của KPI. */
  baseline?: boolean;
  /** Cần số gộp toàn bộ (không Phương diện) — vd số lớn của KPI + sparkline (#38). */
  overall?: boolean;
  model(rows: AggRow[], ctx: ChartModelCtx): ModelResult<M>;
  paint(el: HTMLElement, model: M, io: ChartPaintIO): void;
  /** Hàng đã gộp mẫu — đi qua CÙNG model() khi chưa Bind. */
  sample: AggRow[];
  /** Spec khi config chưa có `dataSpec` (mặc định: 1 Chỉ số Đếm). */
  defaultSpec?: (config: Record<string, unknown>) => DataSpec;
}

/** Spec đang dùng của widget: `config.dataSpec`, thiếu thì mặc định của định nghĩa / Đếm. */
export function chartSpecOf(config: Record<string, unknown>, fallback?: (c: Record<string, unknown>) => DataSpec): DataSpec {
  const s = config.dataSpec;
  if (s && typeof s === "object" && Array.isArray((s as DataSpec).measures)) return s as DataSpec;
  return fallback ? fallback(config) : { measures: [{ agg: "count" }] };
}

/** Chỉ số cần Field mà chưa chọn (count / percent-of-total không cần). */
export function specIncomplete(spec: DataSpec): boolean {
  return spec.measures.some((m) => !m.prop && !m.expr && m.agg !== "count" && m.agg !== "percent-of-total");
}

/** Widget đã Bind Entity chưa. */
export function isBound(c: Record<string, unknown>): boolean {
  return typeof c.collectionId === "string" && !!c.collectionId;
}

/** Định dạng số (#35): widget ghi đè → Field của Chỉ số → mặc định gọn theo độ lớn. `explicit` = có kiểu do người dùng khai. */
function formatterOf(config: Record<string, unknown>, field?: FieldSpec, calc?: DataSpec["measures"][number]["calc"]): { format: (n: number | null) => string; explicit: boolean } {
  // #60 — % chênh lệch là tỉ lệ, luôn in dạng % bất kể đơn vị/định dạng của Field.
  if (calc === "pct-diff") return { format: (n) => formatWith("percent", n), explicit: true };
  const kind = resolveNumberFormat(config.numberFormat, field?.numberFormat, field?.unit);
  return { format: (n) => formatWith(kind, n, field?.unit), explicit: !!kind };
}

/** #50 — công tắc "Thay đổi cách sắp xếp" (mặc định tắt): bật thì thanh công cụ có nút Sắp xếp. */
export const SORT_CHANGE_FIELD: WidgetField = { key: "allowSortChange", label: vt("Thay đổi cách sắp xếp"), type: "toggle", defaultOff: true };

/** #56 — công tắc "Thu phóng" (mặc định tắt). `disabledReason` có thì công tắc mờ kèm lý do (Kiểu không có trục liên tục). */
export function zoomField(disabledReason: WidgetField["disabledReason"]): WidgetField {
  return { key: "allowZoom", label: vt("Thu phóng"), type: "toggle", defaultOff: true, disabledReason };
}

export const NO_ZOOM_REASON = vt("Kiểu này không có trục thời gian/liên tục để phóng to");

function zoomAllowed(c: Record<string, unknown>): boolean {
  return c.allowZoom === true || c.allowZoom === "true";
}

function sortChangeAllowed(c: Record<string, unknown>): boolean {
  return c.allowSortChange === true || c.allowSortChange === "true";
}

/** allowCrossFilter mặc định bật — ô select lưu chuỗi "false", JSON nâng cao có thể lưu boolean. */
function crossFilterAllowed(c: Record<string, unknown>): boolean {
  return c.allowCrossFilter !== false && c.allowCrossFilter !== "false";
}

function colorsOf(spec: DataSpec, propStatus: Record<string, StatusScale> | undefined, labelSlot?: (label: string) => string | undefined, propRules?: Record<string, CondRule[]>): ChartColors {
  return {
    series: seriesColor,
    category: categoryColor,
    label(i, n, label) {
      const slot = labelSlot?.(label);
      return slot ? roleVar(slot) : seriesColor(i, n);
    },
    scale: scaleColor,
    status(value, measureIndex) {
      const prop = spec.measures[measureIndex]?.prop;
      const level = prop ? statusLevel(value, propStatus?.[prop]) : undefined;
      return level ? roleVar(level) : undefined;
    },
    rule(value, measureIndex) {
      const prop = spec.measures[measureIndex]?.prop;
      const level = prop ? matchRule(value, propRules?.[prop]) : undefined;
      return level ? roleVar(level) : undefined;
    },
  };
}

function paintResult<M>(el: HTMLElement, def: ChartDef<M>, result: ModelResult<M>, io: ChartPaintIO, openConfig?: () => void): boolean {
  el.empty();
  if (result.kind === "empty") {
    addEditButton(el.createDiv({ cls: "pd-chart-empty", text: EMPTY_TEXT[result.reason], attr: { "data-reason": result.reason } }), openConfig);
    return false;
  }
  def.paint(el, result.model, io);
  fitChartSvgs(el);
  return true;
}

/** #49 — Thanh công cụ widget (chỉ chế độ xem, chỉ khi vẽ dữ liệu thật). #50/#51/#52 thêm nút vào mảng đầu. */
/** #52 — tên mức Xem chi tiết: mức ngày theo nhãn chung (Năm/Quý…), Phương diện khác theo nhãn Field. */
export function drillLevelName(st: DrillState, level: string, fields: FieldSpec[]): string {
  return st.isDate ? optionLabel(level) : fields.find((f) => f.key === level)?.label || level;
}

function attachToolbar(el: HTMLElement, ctx: WidgetCtx, def: { title: string }, config: Record<string, unknown>, rows: AggRow[], spec: DataSpec, fields: FieldSpec[], drill?: DrillState, saved?: DataSpec): void {
  if (ctx.editMode) return;
  const name = (typeof config.title === "string" && config.title.trim()) || def.title;
  const filters: ToolbarButton = { act: "filters", icon: "filter", tooltip: vt("Bộ lọc đang áp dụng"), run: () => ctx.openAppliedFilters?.() };
  const setDrill = (l: string | undefined) => ctx.setTempDrill?.(l);
  const label = (k: string) => fields.find((f) => f.key === k)?.label || k;
  const setMetrics = (patch: TempMetrics) => ctx.setTempMetrics?.(mergeTemp(ctx.tempMetrics, patch));
  const buttons = [
    ...(saved && optionalOn(config) && saved.measures.length > 1
      ? [metricsButton(saved.measures.map((m) => measureName(m, label)), drawnIndices(saved, config, ctx.tempMetrics), (pick) => setMetrics({ pick }))]
      : []),
    ...(drill ? drillButtons(drill, (l) => drillLevelName(drill, l, fields), setDrill) : []),
    ...(sortChangeAllowed(config) ? [sortButton(spec, fields, ctx.tempSort, (s) => ctx.setTempSort?.(s))] : []),
    filters,
  ];
  const bar = renderWidgetToolbar(el, buttons, [
    { title: vt("Xuất dữ liệu (CSV)"), icon: "download", run: () => downloadCsv(name, aggRowsToCsv(rows, spec, fields)) },
    { title: vt("Đặt lại thao tác"), icon: "undo-2", run: () => ctx.resetInteractions?.() },
    ...(ctx.copyStateLink ? [{ title: vt("Sao chép link trạng thái"), icon: "link", run: () => ctx.copyStateLink?.() }] : []),
  ]);
  if (drill && !drill.isDefault) renderDrillReset(bar, drillLevelName(drill, drill.current, fields), () => setDrill(undefined));
}

/**
 * #63 AC1 — gộp như mọi biểu đồ: Chỉ số biểu thức "Trên từng dòng" tính trước khi gộp, "Sau khi gộp" tính trên giá trị đã gộp;
 * #60 — phép tính chạy sau Chỉ số biểu thức, trên hàng đã sắp xếp (đọc `calc` từ spec gốc, không phải spec đã thay biểu thức).
 */
export function aggregateMeasures(items: CollectionItem[], spec: DataSpec, params: Parameters<typeof applyExprMeasures>[2], dateProp?: string): AggRow[] {
  const r = applyRowExprMeasures(items, spec, params);
  return applyRunningCalcs(applyExprMeasures(aggregate(r.items, r.spec, { dateProp }), spec.measures, params), spec);
}

/** Biến một định nghĩa biểu đồ thành Kiểu widget bình thường (shell/lưới/bộ chọn/registry không đổi). */
export function chartWidget<M>(def: ChartDef<M>): WidgetDef & { switchGroup: SwitchGroup; chart: ChartDef<M> } {
  return {
    chart: def,
    type: def.type,
    title: def.title,
    icon: def.icon,
    desc: def.desc,
    defaultSize: def.defaultSize,
    category: "data",
    switchGroup: def.group,
    data: def.data,
    fields: def.fields,
    render(el, inst, ctx) {
      const config = inst.config;
      const savedSpec = chartSpecOf(config, def.defaultSpec);
      // #52 — mô hình nhận Phương diện ở mức Xem chi tiết đang xem (tạm hoặc mặc định).
      const drill = drillState(savedSpec, config, ctx.tempDrill);
      const spec = metricSpec(drillSpec(savedSpec, drill), config, ctx.tempMetrics);
      const entity = typeof config.collectionId === "string" ? ctx.store?.getCollection(config.collectionId) : undefined;
      const fields = effectiveFields(ctx.data, entity); // Schema hiệu lực — cùng bộ Field với panel
      const calculated = entity?.schema?.calculated;
      const measureProp = spec.measures[0]?.prop;
      const { format, explicit } = formatterOf(config, measureProp ? fields.find((f) => f.key === measureProp) : undefined, spec.measures[0]?.calc);
      const dimProp = spec.dimension?.prop;
      const selected = new Set(
        (ctx.globalFilters || []).filter((c) => dimProp && c.property === dimProp && c.op === "eq").map((c) => String(c.value))
      );
      const zoomOn = !!def.zoomable?.(config) && zoomAllowed(config);
      const zoom = zoomOn ? ctx.tempZoom : undefined;
      const io: ChartPaintIO = {
        ctx,
        config,
        crossFilter:
          dimProp && crossFilterAllowed(config)
            ? (value) => {
                if (value === UNMATCHED_LABEL && splitRelRef(dimProp)) return; // nhóm Không khớp chỉ để xem, không lọc chéo
                const clause = buildCrossFilterClause(dimProp, value, calculated);
                if (clause) ctx.dispatchFilter?.(clause);
              }
            : undefined,
        isSelected: (value) => selected.has(value),
        anySelected: selected.size > 0,
        zoom: zoomOn && !ctx.editMode && ctx.setTempZoom ? (range) => ctx.setTempZoom!(range) : undefined,
      };
      const run = (rows: AggRow[], itemCount: number, color: ChartColors, baseline?: AggRow[], overall?: AggRow[], items?: CollectionItem[], compare?: CompareResult, modelSpec = spec, target?: number): ModelResult<M> => {
        if (specIncomplete(spec)) return { kind: "empty", reason: "incompleteSpec" };
        const mctx: ChartModelCtx = { spec: modelSpec, color, itemCount, format, formatExplicit: explicit, config, zoom, target, baseline, overall, items, compare };
        // #80 — số gộp đã đúng trong `rows`; Kiểu nào còn đọc từng bản ghi thì không tính được từ bảng tổng hợp.
        if (items && isRollupItems(items)) {
          Object.defineProperty(mctx, "items", { get: () => { throw new RollupUnsupportedError("rows"); } });
          mctx.rollup = true;
        }
        return def.model(rows, mctx);
      };
      const ROLLUP = { rollup: true }; // #80 — đường gộp chung đọc được bảng tổng hợp

      if (!isBound(config) || !ctx.data) {
        // shortcut: mẫu chưa có Entity nên không có ngưỡng Trạng thái; đủ vì mẫu chỉ để xem hình dáng.
        paintResult(el, def, run(def.sample, def.sample.length, colorsOf(spec, undefined)), io);
        el.addClass("pd-has-sample");
        el.createSpan({ cls: "pd-chart-sample", text: vt("Mẫu") });
        return;
      }
      const resolved = resolveCollectionSpecOrError(el, def.type, config, ctx, "list");
      if (!resolved) return;
      const data = ctx.data;
      const dateProp = dateFieldOf(resolved.view.dateProp, fields);
      const dateGap = lastDateGap(spec, dateProp);
      if (dateGap) {
        paintResult(el, def, { kind: "empty", reason: dateGap }, io);
        return;
      }
      let cancelled = false;
      const unsub = ctx.requestRerender ? data.subscribe(() => ctx.requestRerender!()) : () => {};
      const scope = readDateScope(config);
      const now = new Date();
      const scoped = effectiveDateFilters(ctx.globalFilters || [], scope, now, dateProp);
      // #59 — So sánh: kỳ hiện tại thay bộ lọc ngày (nếu chưa có), kỳ so gộp thêm một lần.
      const cmpSet = effectiveCompare(spec, ctx.compareDefault);
      const cmpProp = scope.prop ?? dateProp;
      const cq = cmpSet.mode !== "off" && cmpProp ? compareQuery(scoped, cmpSet, now, cmpProp) : undefined;
      const cmpOff = cmpSet.mode !== "off" && !cmpProp ? { unavailable: vt("Entity không có Field ngày") } : undefined;
      const globals = cq ? cq.current : scoped;
      const modelSpec = cq?.dateRange ? { ...spec, dateRange: cq.dateRange } : spec;
      // #63 AC1 — Chỉ số biểu thức: "Trên từng dòng" tính trước khi gộp, "Sau khi gộp" tính trên giá trị đã gộp.
      // #62 — `[@tên]` lấy giá trị Parameter đang chọn của Dashboard; đổi Parameter → view vẽ lại mọi widget.
      const plainAgg = (its: CollectionItem[], sp: typeof spec): AggRow[] => aggregateMeasures(its, sp, ctx.params, dateProp);
      const loadPrior = async (): Promise<CompareResult | undefined> => {
        if (!cq) return cmpOff;
        const items = await data.load(resolved.source, mergeGlobalFilters(resolved.query, cq.prior), resolved.view, ROLLUP);
        const g = spec.dimension?.granularity;
        // #63 — kỳ trước của biểu đồ nối cũng đi đường nối, các phía cùng cửa sổ kỳ trước.
        const joinedPrior = await loadJoined(items, "prior");
        const rows = joinedPrior ?? plainAgg(items, spec).map((r) => (g ? { ...r, dimension: shiftKey(r.dimension, g, cq.shiftDays) } : r));
        const overall = def.overall && !joinedPrior ? plainAgg(items, { measures: spec.measures }) : undefined;
        const dir = measureProp ? resolved.view.propStatus?.[measureProp]?.dir : undefined;
        return { rows, overall, currentText: cq.currentText, priorText: cq.priorText, ...(dir ? { dir } : {}) };
      };
      const load = async () => {
        const items = await data.load(resolved.source, mergeGlobalFilters(resolved.query, globals), resolved.view, ROLLUP);
        const compare = await loadPrior();
        let baseline: AggRow[] | undefined;
        if (def.baseline && config.filtersJson) {
          const all = resolveCollectionSpecOrError(el, def.type, { ...config, filtersJson: undefined }, ctx, "list");
          if (all) baseline = aggregate(await data.load(all.source, mergeGlobalFilters(all.query, globals), all.view, ROLLUP), spec, { dateProp });
        }
        return { items, baseline, compare, joined: await loadJoined(items, "current") };
      };
      // #63 — Field qua Quan hệ → nạp phía một + Entity anh em với CÙNG bộ lọc/khoảng ngày/kỳ, gộp từng bên rồi nối.
      // Không nối được (Quan hệ/Entity đã xoá, bộ lọc không áp được) → ném lỗi, khối lỗi rõ thay vì số sai.
      const loadJoined = async (items: CollectionItem[], period: "current" | "prior"): Promise<AggRow[] | undefined> => {
        if (!needsJoin(spec)) return undefined; // đường gộp thường, không đụng store/app
        const rels = ctx.store?.getRelations() ?? [];
        const own = config.collectionId as string;
        const dimEntity = splitRelRef(spec.dimension?.prop)?.entity;
        const refs = configRelRefs({ d: spec.dimension?.prop, m: spec.measures });
        const measuredEntity = (id: string) => spec.measures.some((m) => splitRelRef(m.prop)?.entity === id || (m.expr ?? "").includes(`[${id} › `));
        const measuredOthers = refs.some((r) => r.entity !== own && measuredEntity(r.entity));
        const localFilter = !!resolved.query?.filter && JSON.stringify(resolved.query.filter) !== "{}";
        const name = (id: string) => ctx.store?.getCollection(id)?.name ?? id;
        if (localFilter && measuredOthers) throw new RelationJoinError(vt("Bộ lọc của widget / View chỉ áp được lên {v0}, không lên Chỉ số qua Quan hệ — bỏ bộ lọc hoặc bỏ Chỉ số đó.", { v0: name(own) }));
        const rowsOf: Record<string, CollectionItem[]> = { [own]: items };
        for (const id of new Set(refs.map((r) => r.entity))) {
          if (id === own) continue;
          const c = ctx.store?.getCollection(id);
          if (!c) continue; // joinSpec báo "Không còn Entity …"
          const measured = id !== dimEntity || measuredEntity(id);
          const f = sideFilters({ widgetGlobals: ctx.globalFilters || [], entityFilters: ctx.filtersForEntity?.(id) ?? [], scope, dateProp: dateFieldOf(undefined, effectiveFields(ctx.data, c)), now, measured, compare: cmpSet, entityName: c.name });
          const clauses = period === "prior" ? f.prior ?? f.current : f.current;
          rowsOf[id] = await data.load(c.source, mergeGlobalFilters(undefined, clauses), { view: "list" }, ROLLUP);
        }
        const resolve = (l: string) => ctx.app.metadataCache.getFirstLinkpathDest(l, "")?.path;
        const joinedSpec = ctx.tempSort && sortChangeAllowed(config) ? { ...spec, sort: ctx.tempSort } : spec;
        const joined = joinSpec(joinedSpec, own, rels, rowsOf, resolve, ctx.params);
        return joined && applyRunningCalcs(joined, joinedSpec);
      };
      load()
        .then(({ items, baseline, compare, joined }) => {
          if (cancelled) return;
          const effSpec = ctx.tempSort && sortChangeAllowed(config) ? { ...spec, sort: ctx.tempSort } : spec;
          const allRows = joined ?? plainAgg(items, effSpec);
          const bounds = sliderOn(config) ? sliderBounds(allRows) : undefined;
          const rows = filterByRange(allRows, bounds ? ctx.tempMetrics?.range : undefined);
          const overall = def.overall && !joined ? plainAgg(items, { measures: spec.measures }) : undefined;
          if (paintResult(el, def, run(rows, rawCount(items), colorsOf(spec, resolved.view.propStatus, ctx.labelSlot, resolved.view.propRules), baseline, overall, items, compare, modelSpec, measureProp ? resolved.view.propStatus?.[measureProp]?.ok : undefined), io, ctx.openConfig)) {
            attachToolbar(el, ctx, def, config, rows, spec, fields, drill, savedSpec);
            if (bounds && !ctx.editMode) renderMetricSlider(el, bounds, ctx.tempMetrics?.range, (n) => format(n), (range) => ctx.setTempMetrics?.(mergeTemp(ctx.tempMetrics, { range })));
          }
        })
        .catch((err) => {
          if (!cancelled) renderWidgetError(el, err, def.type, { openConfig: ctx.openConfig });
        });
      return () => {
        cancelled = true;
        unsub();
      };
    },
  };
}
