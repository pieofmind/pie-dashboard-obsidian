// #81 — Ngưỡng dữ liệu lớn (Q4 của #69), MỘT chỗ duy nhất. Chốt theo số đo 24/11 trên NocoDB thật (85,147 dòng × 51 cột):
// tải đủ cột > 170 s / ~400 MB; thu hẹp còn 3 cột 10 s / +77 MB. Dưới 20k gộp thẳng trên máy; 20k–100k bảng tổng hợp
// tự dựng (#80) + ghi chú; trên 100k không kéo dòng thô về máy.

/** Dưới mức này: gộp thẳng trên máy từ dòng thô. */
export const RAW_ROWS_MAX = 20_000;
/** Tới mức này: bảng tổng hợp plugin tự dựng. Trên: bắt buộc tổng hợp ở nguồn. */
export const ROLLUP_ROWS_MAX = 100_000;

/** Cách nạp một Entity theo số dòng thô: thô / bảng tổng hợp tự dựng / chặn (không kéo dòng thô). */
export type DataTier = "raw" | "rollup" | "block";

/**
 * Mức của Entity. `rows` undefined = chưa biết (nguồn không đếm rẻ được) → nạp thô rồi quyết sau. Giới hạn của Entity
 * (`limit`) là ý người dùng: ≤ 20k thì nạp thô (kèm ghi chú bị cắt #77), lớn hơn thì xét theo số dòng sẽ tải.
 */
export function dataTier(rows: number | undefined, limit?: number): DataTier {
  if (rows === undefined) return "raw";
  const lim = limit !== undefined && limit > 0 ? limit : undefined;
  if (lim !== undefined && lim <= RAW_ROWS_MAX) return "raw";
  const n = lim !== undefined ? Math.min(rows, lim) : rows;
  return n < RAW_ROWS_MAX ? "raw" : n <= ROLLUP_ROWS_MAX ? "rollup" : "block";
}

/** Sự kiện khối "Entity quá lớn" phát lên view (widget-error.ts không import obsidian, không giữ app/store). */
export const LARGE_DATA_HELP_EVENT = "pd-large-data-help";
export const CHANGE_ENTITY_EVENT = "pd-change-entity";
