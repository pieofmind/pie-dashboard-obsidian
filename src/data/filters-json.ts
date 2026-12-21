import type { CollectionQuery, FilterClause } from "./source-types";

/** Parse filtersJson (mảng FilterClause) — entry thiếu property bị bỏ, op sai mặc định "eq" (không crash). */
export function parseFiltersJson(input: unknown): FilterClause[] {
  let raw: unknown = [];
  if (typeof input === "string" && input.trim()) {
    try { raw = JSON.parse(input); } catch { raw = []; }
  }
  return (Array.isArray(raw) ? raw : [])
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
    .map((f) => ({ property: `${(f.property ?? "") as string}`, op: (f.op as FilterClause["op"]) || "eq", value: f.value }))
    .filter((f) => f.property);
}

/** Nối bộ lọc riêng của widget vào query (AND), giữ nguyên query gốc (View đã lưu / limit). */
export function withLocalFilters(query: CollectionQuery | undefined, filters: FilterClause[]): CollectionQuery | undefined {
  if (!filters.length) return query;
  return { ...(query ?? {}), filter: { ...(query?.filter ?? {}), and: [...(query?.filter?.and ?? []), ...filters] } };
}
