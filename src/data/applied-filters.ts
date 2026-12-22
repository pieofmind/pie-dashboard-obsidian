// #51 — Dòng của bảng "Bộ lọc đang áp dụng" cho một Widget. THUẦN (không DOM) để test được.
import { parseFiltersJson } from "./filters-json";
import type { AppliedEntry } from "./filter-session";
import type { FilterClause } from "./source-types";
import type { DateScopeInfo } from "./date-scope";
import { vt } from "../i18n";

export interface AppliedRow {
  /** own = bộ lọc riêng của Widget (chỉ xem); control = Bộ lọc trên Dashboard; cross = Cross-filter. */
  kind: "own" | "control" | "cross" | "drill" | "date" | "metric";
  /** #55 — dòng Chỉ số tuỳ chọn ("pick") / Thanh trượt ("range"): bỏ dòng = bỏ Trạng thái tạm đó. */
  key?: "pick" | "range";
  /** Không có ở dòng mức Xem chi tiết (#52) — bỏ dòng đó là về mức mặc định. */
  clause?: FilterClause;
  text: string;
  removable: boolean;
}

/** `ownJson` = filtersJson của Widget; `entries` = phiên lọc của Dashboard; `label` đổi khoá Field → nhãn. */
/** `drill` = mức Xem chi tiết đang xem (#52); `removable` khi là mức tạm khác mặc định. */
export function appliedFilterRows(
  ownJson: unknown,
  entries: AppliedEntry[],
  label: (key: string) => string,
  drill?: { text: string; removable: boolean },
  /** #54 — phạm vi ngày đang có hiệu lực: gộp cặp clause khoảng ngày thành MỘT dòng. */
  date?: DateScopeInfo,
  /** #55 — Chỉ số tuỳ chọn / khoảng Thanh trượt người xem đang đặt. */
  metrics?: Array<{ key: "pick" | "range"; text: string }>
): AppliedRow[] {
  const text = (c: FilterClause) => `${label(c.property)}: ${(c.value ?? "") as string}`;
  return [
    ...parseFiltersJson(ownJson).map((clause): AppliedRow => ({ kind: "own", clause, text: text(clause), removable: false })),
    ...entries.filter((e) => !(date && e.clause.range)).map((e): AppliedRow => ({ kind: e.kind, clause: e.clause, text: text(e.clause), removable: true })),
    ...(date ? [{ kind: "date" as const, clause: date.clause, text: vt("Phạm vi ngày ({v0}): {text}{v2}", { v0: label(date.prop), text: date.text, v2: date.source === "default" ? vt(" · mặc định") : "" }), removable: !!date.clause }] : []),
    ...(metrics ?? []).map((m): AppliedRow => ({ kind: "metric", key: m.key, text: `${m.key === "pick" ? vt("Chỉ số") : vt("Thanh trượt chỉ số")}: ${m.text}`, removable: true })),
    ...(drill ? [{ kind: "drill" as const, text: vt("Xem chi tiết: {text}", { text: drill.text }), removable: drill.removable }] : []),
  ];
}
