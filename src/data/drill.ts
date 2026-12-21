// #52 (ADR-0012) — Xem chi tiết: các mức của Phương diện. THUẦN (không DOM) để test được.
// Phương diện ngày: Năm → Quý → Tháng → Ngày (có sẵn). Phương diện khác: danh sách `drillDims` xếp thứ tự trong
// Thiết lập. Mức mặc định = Phương diện lưu trong Widget (dataSpec.dimension); mức đang xem là Trạng thái tạm.
import type { DataSpec, DateGranularity } from "./source-types";

const DATE_LEVELS: DateGranularity[] = ["year", "quarter", "month", "day"];

export interface DrillState {
  isDate: boolean;
  levels: string[];
  current: string;
  /** Mức mặc định (lưu trong Widget). */
  def: string;
  isDefault: boolean;
  up?: string;
  down?: string;
}

/** Công tắc "Xem chi tiết" (ô toggle lưu chuỗi "true", JSON có thể lưu boolean). */
export function drillOn(c: Record<string, unknown>): boolean {
  return c.drill === true || c.drill === "true";
}

/** Danh sách Phương diện xếp thứ tự (mảng, hoặc chuỗi ngăn phẩy). */
export function drillDimsOf(c: Record<string, unknown>): string[] {
  const raw = Array.isArray(c.drillDims) ? c.drillDims : typeof c.drillDims === "string" ? c.drillDims.split(",") : [];
  return [...new Set(raw.map((s) => String(s).trim()).filter(Boolean))];
}

/** Mức của Widget; undefined = không Xem chi tiết (tắt, không có Phương diện, hoặc chỉ một mức). */
export function drillState(spec: DataSpec, config: Record<string, unknown>, temp?: string): DrillState | undefined {
  const dim = spec.dimension;
  if (!dim || !drillOn(config)) return undefined;
  const isDate = !!dim.granularity;
  const def = isDate ? dim.granularity! : dim.prop;
  const dims = drillDimsOf(config);
  const levels: string[] = isDate
    ? def === "week" ? ["year", "quarter", "month", "week", "day"] : DATE_LEVELS
    : dims.includes(def) ? dims : [def, ...dims];
  if (levels.length < 2) return undefined;
  const current = temp && levels.includes(temp) ? temp : def;
  const i = levels.indexOf(current);
  return { isDate, levels, current, def, isDefault: current === def, up: levels[i - 1], down: levels[i + 1] };
}

/** Spec ở mức đang xem — mô hình chỉ thấy Phương diện đã đổi, không Kiểu nào tự xử lý drill. */
export function drillSpec(spec: DataSpec, st: DrillState | undefined): DataSpec {
  if (!st || st.isDefault || !spec.dimension) return spec;
  const dimension = st.isDate ? { prop: spec.dimension.prop, granularity: st.current as DateGranularity } : { prop: st.current };
  return { ...spec, dimension };
}
