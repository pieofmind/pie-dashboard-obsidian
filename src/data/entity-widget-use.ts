// #73 (màn 16) — nhãn "Widget dùng: N" của một Entity trong một Dashboard: widget nào dùng nó, và qua Quan hệ nào.
// Module THUẦN. Cùng luật với dashboardEntityIds (#72): Entity gốc / qua View / `<id> › field`, rồi phía một của
// Quan hệ đi ra từ các Entity đó — để Entity nào nằm trong "Chỉ dashboard này" nhờ widget cũng có nhãn widget.
import type { DashboardDef, SavedViewDef, WidgetInstance } from "../types";
import { configRelRefs } from "./relation-model";
import type { RelationDef } from "./relations";

export interface EntityWidgetUse {
  widgets: WidgetInstance[];
  /** Quan hệ dẫn tới Entity, dạng "Đơn hàng → Khách hàng" (rỗng khi mọi widget dùng trực tiếp). */
  via: string[];
}

/** Widget tham chiếu Entity (gốc / View / `<id> › field`) trước; chỉ khi không có mới tính widget kéo nó vào qua Quan hệ
 *  (phía một, như dashboardEntityIds) — để "Widget dùng: N" không đếm mọi widget phía nhiều. */
export function entityWidgetUse(
  d: Pick<DashboardDef, "widgets">,
  entityId: string,
  rels: RelationDef[],
  views: readonly SavedViewDef[],
  nameOf: (id: string) => string
): EntityWidgetUse {
  const refUse: Array<[WidgetInstance, Set<string> | null]> = [];
  const pullUse: Array<[WidgetInstance, Set<string>]> = [];
  for (const w of d.widgets || []) {
    const cfg = w.config || {};
    const own = [cfg.collectionId, views.find((v) => v.id === cfg.viewId)?.collectionId].filter((x): x is string => typeof x === "string");
    const refs = configRelRefs(cfg).map((r) => r.entity);
    const base = new Set([...own, ...refs]);
    if (own.includes(entityId)) refUse.push([w, null]);
    else if (refs.includes(entityId)) refUse.push([w, new Set(own)]);
    else {
      // Cùng vòng lặp với referencedEntityIds: thêm phía một theo thứ tự Quan hệ.
      for (const r of rels) if (base.has(r.fromEntity)) base.add(r.toEntity);
      if (base.has(entityId)) pullUse.push([w, base]);
    }
  }
  const use = refUse.length ? refUse : pullUse;
  const via = new Set<string>();
  for (const [, from] of use) {
    if (!from) continue;
    const rel = rels.find((r) => r.toEntity === entityId && from.has(r.fromEntity)) ?? rels.find((r) => r.fromEntity === entityId && from.has(r.toEntity));
    if (rel) via.add(`${nameOf(rel.fromEntity)} → ${nameOf(rel.toEntity)}`);
  }
  return { widgets: use.map(([w]) => w), via: [...via] };
}
