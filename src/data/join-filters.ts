// #63 review P1-3 — bộ lọc cho các Entity khác trong biểu đồ nối qua Quan hệ. THUẦN để test được.
// Mỗi phía phải cùng khoảng ngày / kỳ so sánh / Cross-filter với phía của widget; không áp được thì từ chối rõ,
// không ghép số của hai kỳ khác nhau.
import { compareQuery, type CompareSetting } from "./compare-period";
import { effectiveDateFilters, type DateScope } from "./date-scope";
import { RelationJoinError } from "./relations";
import type { FilterClause } from "./source-types";
import { vt } from "../i18n";

export interface SideFilterInput {
  /** Bộ lọc widget nhận (đã gồm khoảng ngày của Dashboard, clause `range`). */
  widgetGlobals: FilterClause[];
  /** Cross-filter / Bộ lọc Dashboard áp lên chính Entity phía này (đã dịch qua Quan hệ). */
  entityFilters: FilterClause[];
  scope: DateScope;
  /** Field ngày của Entity phía này. */
  dateProp?: string;
  now: Date;
  /** Phía này góp Chỉ số (anh em, hoặc phía một có Chỉ số). Phía một chỉ làm nhãn thì không cần ngày. */
  measured: boolean;
  compare?: CompareSetting;
  entityName: string;
}

export function sideFilters(o: SideFilterInput): { current: FilterClause[]; prior?: FilterClause[] } {
  const base = o.entityFilters.filter((c) => !c.range);
  if (!o.measured) return { current: base, prior: base };
  const ranges = o.widgetGlobals.filter((c) => c.range);
  const cmpOn = !!o.compare && o.compare.mode !== "off";
  if (!o.dateProp) {
    if (ranges.length || o.scope.defaultRange || cmpOn)
      throw new RelationJoinError(vt("{entityName} không có Field ngày — không áp được khoảng ngày / So sánh của widget lên Chỉ số của nó. Bỏ khoảng ngày hoặc bỏ Chỉ số qua Quan hệ.", { entityName: o.entityName }));
    return { current: base };
  }
  const scoped = effectiveDateFilters([...base, ...ranges], { prop: o.dateProp, ...(o.scope.defaultRange ? { defaultRange: o.scope.defaultRange } : {}) }, o.now, o.dateProp);
  if (!cmpOn) return { current: scoped };
  const q = compareQuery(scoped, o.compare!, o.now, o.dateProp);
  return { current: q.current, prior: q.prior };
}
