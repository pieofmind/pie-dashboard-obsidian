// #68 — Đánh giá Measure của Entity theo ngưỡng Trạng thái (#21), để Pie Agent gọi theo lịch và báo khi xấu đi.
// THUẦN: nhận Field hiệu lực + các dòng, trả mức từng Measure có ngưỡng. Lịch chạy, lưu mức lần trước và gửi
// thông báo là việc của Pie Agent (hợp đồng gọi: docs/api-contracts.md).
import type { FieldSpec } from "../types";
import type { CollectionItem, MeasureAgg } from "./source-types";
import { aggregate } from "./query";
import { parseStatusScale, statusLevel, type StatusLevel, type StatusScale } from "./status-scale";

export interface MeasureStatus {
  /** Khoá Field của Measure. */
  field: string;
  label: string;
  unit?: string;
  /** Phép gộp đã dùng: gộp mặc định của Field, không khai thì `sum`. */
  agg: MeasureAgg;
  /** Giá trị đã gộp trên mọi dòng; `null` = không dòng nào có giá trị (KHÔNG coi là 0). */
  value: number | null;
  /** Mức Trạng thái; `null` khi `value` là `null`. */
  level: StatusLevel | null;
  scale: StatusScale;
}

/** Mức của mọi Measure CÓ ngưỡng hợp lệ trong `fields`, gộp trên `rows`. Field không ngưỡng bị bỏ qua. */
export function evaluateMeasures(fields: readonly FieldSpec[], rows: CollectionItem[]): MeasureStatus[] {
  const out: MeasureStatus[] = [];
  for (const f of fields) {
    const scale = parseStatusScale(f.status);
    if (!scale) continue;
    const agg: MeasureAgg = f.defaultAgg ?? "sum";
    const value = aggregate(rows, { measures: [{ agg, prop: f.key }] })[0]?.values[0] ?? null;
    out.push({ field: f.key, label: f.label, unit: f.unit, agg, value, level: statusLevel(value, scale) ?? null, scale });
  }
  return out;
}

const RANK: Record<StatusLevel, number> = { over: 3, ok: 2, warn: 1, bad: 0 };

/**
 * Có cần báo không: mức mới là Cảnh báo/Xấu VÀ xấu hơn mức lần trước (chưa có lần trước cũng báo).
 * Giữ nguyên mức, tốt lên, Vượt → Tốt, hoặc mất dữ liệu (`next` rỗng) thì không báo.
 */
export function statusWorsened(prev: StatusLevel | null | undefined, next: StatusLevel | null | undefined): boolean {
  if (!next || RANK[next] > RANK.warn) return false;
  return !prev || RANK[next] < RANK[prev];
}
