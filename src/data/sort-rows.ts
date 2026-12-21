// #50 (ADR-0012) — Sắp xếp hàng đã gộp theo Phương diện hoặc Chỉ số. THUẦN, không đổi mảng gốc.
// Giá trị trống (null / Phương diện rỗng) luôn xếp cuối, bất kể chiều.
import type { AggRow } from "./query";
import type { DataSpec } from "./source-types";

export type SortSpec = NonNullable<DataSpec["sort"]>;

export function sortRows(rows: AggRow[], sort: SortSpec): AggRow[] {
  const mi = sort.by === "measure" ? sort.measureIndex ?? 0 : 0;
  const sign = sort.dir === "desc" ? -1 : 1;
  const empty = (r: AggRow) => (sort.by === "dimension" ? r.dimension === "" : r.values[mi] == null);
  return [...rows].sort((a, b) => {
    const ea = empty(a);
    const eb = empty(b);
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    const cmp = sort.by === "dimension" ? a.dimension.localeCompare(b.dimension) : (a.values[mi] as number) - (b.values[mi] as number);
    return sign * cmp;
  });
}
