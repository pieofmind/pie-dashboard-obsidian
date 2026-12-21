/**
 * Đọc phòng thủ dữ liệu JSON không kiểu (API ngoài, data.json cũ, cấu hình người dùng) mà không cần `any`.
 * Ngữ nghĩa giống chuỗi `?.`: đi qua chỗ không phải object thì ra `undefined`, không bao giờ ném.
 */
export type JsonObj = Record<string, unknown>;

/** `v` là object thường (không phải mảng, không null). */
export function isObj(v: unknown): v is JsonObj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Object để đọc tiếp; không phải object thì ra `{}`. */
export function asObj(v: unknown): JsonObj {
  return isObj(v) ? v : {};
}

/** Mảng để duyệt; không phải mảng thì ra `[]`. */
export function asArr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/** Đi theo khoá: `at(row, "a", "b")` tương đương `row?.a?.b`. */
export function at(v: unknown, ...keys: string[]): unknown {
  let cur = v;
  for (const k of keys) {
    if (!isObj(cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

/** Chuỗi hiển thị của một giá trị nguyên thuỷ; object/mảng/null/undefined ra `fallback`. */
export function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" || typeof v === "bigint" ? String(v) : fallback;
}
