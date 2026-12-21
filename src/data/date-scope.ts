// #54 (ADR-0012 "Phạm vi ngày") — Phạm vi ngày hiệu lực của một Widget. THUẦN (không DOM/Obsidian).
// Phương diện phạm vi ngày: bộ lọc khoảng ngày của Dashboard áp vào Field ngày NÀY của Widget.
// Bộ lọc mặc định: chỉ áp khi Dashboard chưa có bộ lọc khoảng ngày nào; có thì bộ lọc thắng.
import type { DateRange, FilterClause } from "./source-types";
import { dateRangeToClauses } from "./query";
import { rangeLabel, readRange } from "./date-range";

export interface DateScope {
  /** Field ngày Widget này lọc theo; bỏ trống = theo Field của chính bộ lọc / Field ngày của nguồn. */
  prop?: string;
  /** Mặc định tuỳ chỉnh; bỏ trống = Tự động (mọi ngày có dữ liệu). */
  defaultRange?: DateRange;
}

export interface DateScopeInfo {
  prop: string;
  text: string;
  source: "filter" | "default";
  /** Một clause của nhóm bộ lọc Dashboard — gỡ nó là gỡ cả nhóm. */
  clause?: FilterClause;
}

export function readDateScope(cfg: Record<string, unknown>): DateScope {
  const prop = typeof cfg.dateRangeProp === "string" ? cfg.dateRangeProp.trim() : "";
  const r = readRange(cfg.dateRangeDefault);
  return { ...(prop ? { prop } : {}), ...(r && !("all" in r) ? { defaultRange: r } : {}) };
}

/** Clause filter của control phạm vi ngày hiện có trong `global`. */
const rangeClauses = (global: FilterClause[]) => global.filter((c) => c.range);

/** `fallbackProp` = Field ngày của nguồn, dùng khi Widget chưa chọn Phương diện. */
export function effectiveDateFilters(global: FilterClause[], scope: DateScope, now: Date, fallbackProp?: string): FilterClause[] {
  if (rangeClauses(global).length) {
    return scope.prop ? global.map((c) => (c.range ? { ...c, property: scope.prop! } : c)) : global;
  }
  const prop = scope.prop ?? fallbackProp;
  if (!scope.defaultRange || !prop) return global;
  return [...global, ...dateRangeToClauses(scope.defaultRange, now, prop)];
}

export function effectiveDateInfo(global: FilterClause[], scope: DateScope, now: Date, fallbackProp?: string): DateScopeInfo | undefined {
  const own = rangeClauses(global);
  if (own.length) {
    const from = own.find((c) => c.op === "gte");
    const to = own.find((c) => c.op === "lte");
    if (!from || !to) return undefined;
    return { prop: scope.prop ?? from.property, text: rangeLabel({ from: String(from.value), to: String(to.value) }), source: "filter", clause: from };
  }
  const prop = scope.prop ?? fallbackProp;
  if (!scope.defaultRange || !prop) return undefined;
  return { prop, text: rangeLabel(scope.defaultRange), source: "default" };
}
