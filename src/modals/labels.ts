// MS — nhãn dùng chung ≥2 modal (AGG_LABEL, TYPE_SAMPLE_LIMIT).
import { SCHEMA_SAMPLE_LIMIT } from "../data/effective-schema";
import { MeasureAgg } from "../data/source-types";
import { vt } from "../i18n";

/** S9.2 (AD-10) — nhãn tiếng Việt cho control panel "Dữ liệu". */
/* MEASURE_AGGS import từ data/source-types — nguồn sự thật duy nhất (guard verify:agg-registry). */
export const AGG_LABEL: Record<MeasureAgg, string> = {
  count: vt("Đếm"),
  sum: vt("Tổng"),
  avg: vt("Trung bình"),
  min: vt("Nhỏ nhất"),
  max: vt("Lớn nhất"),
  "count-distinct": vt("Đếm phân biệt"),
  median: vt("Trung vị"),
  "percent-of-total": vt("% trên tổng"),
  last: vt("Gần nhất"),
};

/** S10.2 — số item lấy mẫu để suy kiểu field cho chip. Đủ đại diện, không quét nặng. */
export const TYPE_SAMPLE_LIMIT = SCHEMA_SAMPLE_LIMIT;
