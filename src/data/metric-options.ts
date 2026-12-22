// #55 (ADR-0012) — Chỉ số tuỳ chọn + Thanh trượt chỉ số. THUẦN (không DOM).
// Cả hai là công tắc trong Thiết lập (config.optionalMetrics / config.metricSlider); lựa chọn của người xem là
// Trạng thái tạm (TempMetrics, trong bộ nhớ view), "Đặt lại thao tác" bỏ nó. Chỉ số trong spec = kho; khi bật
// Chỉ số tuỳ chọn, mặc định chỉ vẽ Chỉ số đầu, các Chỉ số còn lại là dự phòng.
import type { DataSpec, Measure } from "./source-types";
import type { AggRow } from "./query";
import { vt } from "../i18n";

export interface TempMetrics {
  /** Chỉ số (theo vị trí trong spec đã lưu) người xem chọn vẽ. */
  pick?: number[];
  /** Khoảng giá trị [thấp, cao] của Chỉ số chính. */
  range?: [number, number];
}

const on = (v: unknown): boolean => v === true || v === "true";
export const optionalOn = (c: Record<string, unknown>): boolean => on(c.optionalMetrics);
export const sliderOn = (c: Record<string, unknown>): boolean => on(c.metricSlider);

/** Vị trí các Chỉ số đang vẽ. Tắt, hoặc chỉ một Chỉ số → vẽ hết (không đổi gì). */
export function drawnIndices(spec: DataSpec, config: Record<string, unknown>, temp?: TempMetrics): number[] {
  const all = spec.measures.map((_, i) => i);
  if (!optionalOn(config) || all.length < 2) return all;
  const pick = (temp?.pick ?? []).filter((i, k, a) => all.includes(i) && a.indexOf(i) === k).sort((a, b) => a - b);
  return pick.length ? pick : [0];
}

/** Spec chỉ còn Chỉ số đang vẽ; sắp xếp theo Chỉ số được đánh lại vị trí (Chỉ số bị ẩn → Chỉ số chính). */
export function metricSpec(spec: DataSpec, config: Record<string, unknown>, temp?: TempMetrics): DataSpec {
  const idx = drawnIndices(spec, config, temp);
  if (idx.length === spec.measures.length) return spec;
  const sort = spec.sort?.by === "measure" ? { ...spec.sort, measureIndex: Math.max(0, idx.indexOf(spec.sort.measureIndex ?? 0)) } : spec.sort;
  return { ...spec, measures: idx.map((i) => spec.measures[i]), ...(sort ? { sort } : {}) };
}

/** Tên một Chỉ số để hiện: nhãn tự đặt → nhãn Field → "Số dòng". */
export const measureName = (m: Measure, fieldLabel: (key: string) => string): string => m.label || (m.prop ? fieldLabel(m.prop) : vt("Số dòng"));

/** [nhỏ nhất, lớn nhất] của Chỉ số chính trên các nhóm; undefined khi không có giá trị số hoặc không có khoảng để kéo. */
export function sliderBounds(rows: AggRow[]): [number, number] | undefined {
  const v = rows.map((r) => r.values[0]).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  if (!v.length) return undefined;
  const [lo, hi] = [Math.min(...v), Math.max(...v)];
  return lo < hi ? [lo, hi] : undefined;
}

/** Giữ nhóm có Chỉ số chính trong khoảng; nhóm trống giá trị bị loại khi đang có khoảng. */
export function filterByRange(rows: AggRow[], range?: [number, number]): AggRow[] {
  if (!range) return rows;
  return rows.filter((r) => typeof r.values[0] === "number" && r.values[0] >= range[0] && r.values[0] <= range[1]);
}

/** Trạng thái tạm sau khi vá một phần; rỗng → undefined (về cấu hình đã lưu). Chọn chỉ còn Chỉ số chính cũng coi là mặc định. */
export function mergeTemp(cur: TempMetrics | undefined, patch: TempMetrics): TempMetrics | undefined {
  const next: TempMetrics = { ...cur, ...patch };
  if (!next.pick?.length || (next.pick.length === 1 && next.pick[0] === 0)) delete next.pick;
  if (!next.range) delete next.range;
  return next.pick || next.range ? next : undefined;
}
