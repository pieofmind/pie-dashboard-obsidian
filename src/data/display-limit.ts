// #53 (ADR-0012) — mục "Hiển thị" của tab Thiết lập: N hàng trên/dưới cùng + gom phần còn lại thành "Khác".
// Chỉ đọc/ghi `DataSpec.limit`; việc cắt và gom do aggregate() chung làm (Kiểu nào cũng không tự cắt).
import type { DataSpec } from "./source-types";
import { normalizeLimit } from "./query";

export type DisplayFrom = "all" | "top" | "bottom";
export interface Display {
  from: DisplayFrom;
  n: number;
  others: boolean;
}

const DEFAULT_N = 5;

export function readDisplay(spec: DataSpec): Display {
  const lim = normalizeLimit(spec.limit);
  return lim ? { from: lim.from ?? "top", n: lim.n, others: !!lim.others } : { from: "all", n: DEFAULT_N, others: false };
}

/** Trả spec mới. `from:"all"` hoặc N<=0 bỏ limit; chưa đặt N thì `others` vô nghĩa (không ghi). */
export function setDisplay(spec: DataSpec, patch: Partial<Display>): DataSpec {
  const { limit: _old, ...rest } = spec;
  const cur = readDisplay(spec);
  const next = { ...cur, ...patch };
  if (next.from === "all" || !(next.n > 0)) return rest;
  const prev = normalizeLimit(spec.limit);
  return {
    ...rest,
    limit: {
      n: Math.floor(next.n),
      from: next.from,
      ...(next.others ? { others: true } : {}),
      ...(prev?.minRest ? { minRest: prev.minRest } : {}),
    },
  };
}
