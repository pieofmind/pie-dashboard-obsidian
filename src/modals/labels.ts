// MS — nhãn dùng chung ≥2 modal (AGG_LABEL, TYPE_SAMPLE_LIMIT).
import { SCHEMA_SAMPLE_LIMIT } from "../data/effective-schema";
import { MeasureAgg } from "../data/source-types";

/** S9.2 (AD-10) — nhãn tiếng Việt cho control panel "Dữ liệu". */
/* MEASURE_AGGS import từ data/source-types — nguồn sự thật duy nhất (guard verify:agg-registry). */
export const AGG_LABEL: Record<MeasureAgg, string> = {
  count: "Đếm",
  sum: "Tổng",
  avg: "Trung bình",
  min: "Nhỏ nhất",
  max: "Lớn nhất",
  "count-distinct": "Đếm phân biệt",
  median: "Trung vị",
  "percent-of-total": "% trên tổng",
  last: "Gần nhất",
};

/** S10.2 — số item lấy mẫu để suy kiểu field cho chip. Đủ đại diện, không quét nặng. */
export const TYPE_SAMPLE_LIMIT = SCHEMA_SAMPLE_LIMIT;
