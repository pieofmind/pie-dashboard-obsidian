// S9.2 (AD-10) — Panel "Dữ liệu" (Phương diện / Chỉ số).
// Logic thuần, KHÔNG DOM — config-modal chỉ render theo panelModel() và gọi các setter.
// Mọi setter bất biến: luôn trả object MỚI, không mutate tham số.
import type { DataSpec, Measure, MeasureAgg } from "./source-types";
import { MEASURE_AGGS } from "./source-types";
import { aggsFor, type PropType } from "./field-types";

/** Icon lucide theo kiểu field — dùng cho chip Phương diện/Chỉ số (S10.2, AD-11). */
const TYPE_ICON: Record<PropType, string> = {
  date: "calendar",
  number: "hash",
  text: "type",
  boolean: "toggle-left",
  // S15.3: field CÓ THẬT nhưng chưa đủ bằng chứng suy kiểu — cùng icon "chưa rõ" như kiểu
  // hoàn toàn chưa biết (UNKNOWN_ICON), người dùng vẫn thấy field, chỉ không biết kiểu chính xác.
  unknown: "help-circle",
};
/** Kiểu chưa suy được vẫn phải có icon, nếu không chip vỡ bố cục. */
const UNKNOWN_ICON = "help-circle";

/** Tên icon lucide cho một kiểu field (kiểu lạ/chưa biết → icon "chưa rõ", không bao giờ rỗng). */
export function iconFor(type: PropType | undefined): string {
  return (type && TYPE_ICON[type]) || UNKNOWN_ICON;
}

/** Phép tính KHÔNG cần field (chỉ số "Record Count"). Lọc từ MEASURE_AGGS — cấm khai bản sao. */
function aggsWithoutField(): MeasureAgg[] {
  return MEASURE_AGGS.filter((a) => a === "count" || a === "percent-of-total");
}

/**
 * Phép tính cho phép chọn trên 1 chỉ số:
 * - không field → chỉ phép không cần field;
 * - biết kiểu   → phép hợp lệ của kiểu (aggsFor, nguồn duy nhất ở field-types);
 * - CHƯA biết kiểu → TẤT CẢ. Quyết định sản phẩm: máy không chắc thì đừng khoá người dùng.
 */
function availableAggsFor(prop: string | undefined, type: PropType | undefined): MeasureAgg[] {
  if (!prop) return aggsWithoutField();
  if (!type) return [...MEASURE_AGGS];
  return aggsFor(type);
}

/** Khả năng của 1 loại chart: số phương diện, khoảng [min,max] chỉ số, có breakdown/gộp-theo-ngày không. */
export interface DataCapability {
  dimensions: 0 | 1 | 2;
  measures: [number, number];
  supportsBreakdown?: boolean;
  /** #38 — nhận trục Cột (ma trận). */
  supportsColumn?: boolean;
  dimensionKind?: "any" | "date";
  /** #42 — tên từng ô Chỉ số theo vị trí (vd ["Giá trị", "Mục tiêu"]); thiếu = "Chỉ số". */
  measureNames?: string[];
}

/**
 * S10.4 (AD-11) — chart đích render được ĐÚNG `spec` hiện tại (đổi loại tại chỗ, giữ nguyên
 * dataSpec) khi không làm MẤT bất kỳ phần nào đang dùng: đủ chỗ cho số chỉ số, còn phương diện
 * hoặc breakdown đang có thì đích phải hỗ trợ. Ngược lại (spec không dùng cái gì đó) thì không đòi
 * đích phải có — trống thì đổi qua đâu cũng an toàn.
 */
export function specFitsCapability(spec: DataSpec | undefined, cap: DataCapability): boolean {
  const measureCount = Math.max(1, spec?.measures?.length ?? 0);
  if (measureCount < cap.measures[0] || measureCount > cap.measures[1]) return false;
  if (spec?.dimension && cap.dimensions < 1) return false;
  if (spec?.breakdown && !cap.supportsBreakdown) return false;
  if (spec?.column && !cap.supportsColumn) return false;
  return true;
}

interface DimensionControl {
  prop: string;
  granularity?: import("./source-types").DateGranularity;
  showGranularity: boolean;
  /** S10.2 — chỉ có khi caller truyền bảng kiểu (tham số thứ 3). */
  type?: PropType;
  icon?: string;
}

interface MeasureControl extends Measure {
  displayLabel: string;
  /** S10.2 — chỉ có khi caller truyền bảng kiểu (tham số thứ 3). */
  type?: PropType;
  icon?: string;
  availableAggs?: MeasureAgg[];
  /** #42 — tên ô theo vị trí khi Kiểu khai `measureNames`. */
  slotName?: string;
}

interface PanelModel {
  dimension?: DimensionControl;
  breakdown: DimensionControl | null;
  column: DimensionControl | null;
  measures: MeasureControl[];
  canAddMeasure: boolean;
}

/** Chuẩn hoá spec khả năng thiếu/rỗng: luôn có ít nhất 1 measure count. */
function normalizedMeasures(spec: DataSpec | undefined): Measure[] {
  const measures = spec?.measures;
  if (!measures || measures.length === 0) return [{ agg: "count" }];
  return measures;
}

/** Nhãn hiển thị kiểu Looker: label người dùng > "Record Count" (count không prop) > "AGG(prop)". */
export function displayLabel(agg: MeasureAgg, prop: string | undefined, label: string | undefined): string {
  if (label) return label;
  if (agg === "count" && !prop) return "Record Count";
  return `${agg.toUpperCase()}(${prop})`;
}

function toDimensionControl(
  dim: import("./source-types").Dimension | undefined,
  cap: DataCapability,
  fieldTypes: Record<string, PropType> | undefined,
  withTypes: boolean,
): DimensionControl {
  const prop = dim?.prop ?? "";
  const type = fieldTypes?.[prop];
  const control: DimensionControl = {
    prop,
    granularity: dim?.granularity,
    // Field NGÀY thì luôn cho gộp theo ngày/tuần/tháng, kể cả chart khai dimensionKind="any"
    // (vd donut theo tháng) — đây là thứ người dùng mong đợi khi kéo field ngày vào.
    showGranularity: type === "date" || cap.dimensionKind === "date",
  };
  if (withTypes) {
    control.type = type;
    control.icon = iconFor(type);
  }
  return control;
}

/**
 * Measure + `displayLabel` suy ra (thuộc tính THƯỜNG). Đây là "control" để render,
 * KHÔNG phải thứ đem lưu: config-modal lưu `DataSpec.measures` gốc, không lưu nhãn.
 * (Cố tình không dùng non-enumerable — nhãn sẽ mất khi `{...m}` hoặc JSON round-trip.)
 */
function withDisplayLabel(
  m: Measure,
  fieldTypes: Record<string, PropType> | undefined,
  withTypes: boolean,
): MeasureControl {
  const control: MeasureControl = { ...m, displayLabel: displayLabel(m.agg, m.prop, m.label) };
  if (withTypes) {
    const type = m.prop ? fieldTypes?.[m.prop] : undefined;
    control.type = type;
    control.icon = iconFor(type);
    control.availableAggs = availableAggsFor(m.prop, type);
  }
  return control;
}

/**
 * Mô tả control để config-modal render, theo capability của chart + spec hiện tại.
 *
 * `fieldTypes` (S10.2) TUỲ CHỌN: truyền vào thì mỗi control mang thêm `type`/`icon`/`availableAggs`
 * để vẽ chip và lọc phép tính. Gọi 2 tham số = hành vi cũ y nguyên (không gắn gì thêm) — caller cũ
 * so khớp nguyên object measure nên không được âm thầm thêm field.
 * Truyền `undefined` một cách CÓ CHỦ Ý (widget chưa nạp xong dữ liệu) vẫn nhận đủ control, khi đó
 * mọi phép tính đều chọn được: chưa biết thì không khoá.
 */
export function panelModel(
  cap: DataCapability,
  spec: DataSpec | undefined,
  fieldTypes?: Record<string, PropType>,
): PanelModel {
  const withTypes = arguments.length >= 3;
  const measures = normalizedMeasures(spec).map((m, i) => {
    const control = withDisplayLabel(m, fieldTypes, withTypes);
    const slotName = cap.measureNames?.[i];
    return slotName ? { ...control, slotName } : control;
  });
  return {
    dimension: cap.dimensions > 0 ? toDimensionControl(spec?.dimension, cap, fieldTypes, withTypes) : undefined,
    breakdown: cap.supportsBreakdown ? toDimensionControl(spec?.breakdown, cap, fieldTypes, withTypes) : null,
    column: cap.supportsColumn ? toDimensionControl(spec?.column, cap, fieldTypes, withTypes) : null,
    measures,
    canAddMeasure: measures.length < cap.measures[1],
  };
}

/** Đặt phương diện (prop + granularity tuỳ chọn). Bỏ granularity khi không truyền. */
export function setDimension(
  spec: DataSpec,
  prop: string,
  granularity?: import("./source-types").DateGranularity,
): DataSpec {
  return {
    ...spec,
    dimension: granularity ? { prop, granularity } : { prop },
  };
}

/** Vá (patch) đúng 1 chỉ số theo index, không đụng các chỉ số khác. */
export function setMeasure(spec: DataSpec, index: number, patch: Partial<Measure>): DataSpec {
  return {
    ...spec,
    measures: spec.measures.map((m, i) => (i === index ? { ...m, ...patch } : m)),
  };
}

/** Thêm 1 chỉ số mặc định count, tôn trọng max của capability. */
export function addMeasure(spec: DataSpec, cap: DataCapability): DataSpec {
  if (spec.measures.length >= cap.measures[1]) return { ...spec };
  return { ...spec, measures: [...spec.measures, { agg: "count" }] };
}

/** Xoá 1 chỉ số theo index, tôn trọng min của capability. */
export function removeMeasure(spec: DataSpec, index: number, cap: DataCapability): DataSpec {
  if (spec.measures.length <= cap.measures[0]) return { ...spec };
  return { ...spec, measures: spec.measures.filter((_, i) => i !== index) };
}

/** Đặt breakdown; truyền undefined để bỏ. */
export function setBreakdown(spec: DataSpec, prop: string | undefined): DataSpec {
  const next = { ...spec };
  if (prop === undefined) {
    delete next.breakdown;
  } else {
    next.breakdown = { prop };
  }
  return next;
}

/** #38 — đặt trục Cột (ma trận); undefined để bỏ. */
export function setColumn(spec: DataSpec, prop: string | undefined): DataSpec {
  const { column: _drop, ...rest } = spec;
  return prop === undefined ? rest : { ...rest, column: { prop } };
}

/** Đặt sort. */
export function setSort(spec: DataSpec, sort: DataSpec["sort"]): DataSpec {
  return { ...spec, sort };
}

/** S9.4a — bật/tắt hiện nhóm rỗng. `false` = về mặc định (ẩn) nên xoá hẳn field. */
export function setShowEmpty(spec: DataSpec, showEmpty: boolean): DataSpec {
  const next = { ...spec };
  if (showEmpty) next.showEmpty = true;
  else delete next.showEmpty;
  return next;
}

/** S9.4b — đặt khoảng thời gian; truyền undefined để bỏ (quay về suy từ field `days` cũ). */
export function setDateRange(spec: DataSpec, dateRange: import("./source-types").DateRange | undefined): DataSpec {
  const next = { ...spec };
  if (dateRange === undefined) delete next.dateRange;
  else next.dateRange = dateRange;
  return next;
}

/** Đặt số lượng N (Top/Bottom); truyền undefined để bỏ hẳn limit. Giữ nguyên `from`/`others` đang có. */
export function setLimit(spec: DataSpec, n: number | undefined): DataSpec {
  const next = { ...spec };
  if (n === undefined) {
    delete next.limit;
    return next;
  }
  const cur = spec.limit;
  const from = typeof cur === "object" ? cur.from : undefined;
  const others = typeof cur === "object" ? cur.others : undefined;
  next.limit = from || others ? { n, ...(from ? { from } : {}), ...(others ? { others } : {}) } : n;
  return next;
}

/** S10.3 — chọn lấy N nhóm ĐẦU (mặc định) hay CUỐI theo giá trị measure. Không đổi N/others đang có. */
export function setLimitFrom(spec: DataSpec, from: "top" | "bottom"): DataSpec {
  const cur = spec.limit;
  const n = typeof cur === "object" ? cur.n : cur;
  if (!n) return { ...spec };
  const others = typeof cur === "object" ? cur.others : undefined;
  return { ...spec, limit: { n, from, ...(others ? { others } : {}) } };
}

/** S10.3 — bật/tắt gộp phần bị cắt thành dòng "Khác". Không đổi N/from đang có. */
export function setLimitOthers(spec: DataSpec, others: boolean): DataSpec {
  const cur = spec.limit;
  const n = typeof cur === "object" ? cur.n : cur;
  if (!n) return { ...spec };
  const from = typeof cur === "object" ? cur.from : undefined;
  return { ...spec, limit: { n, ...(from ? { from } : {}), ...(others ? { others: true } : {}) } };
}
