// #74 — nhãn "Widget dùng: N" của một Entity trên một Dashboard (spec #71, luật nhãn) và Dashboard khác đang dùng
// Entity (hộp Thêm Entity). Module THUẦN, dựa trên dashboard-entities.ts (#72) để cùng cách tính với danh sách.
import type { DashboardDef, SavedViewDef, WidgetInstance } from "../types";
import { dashboardEntityIds, detachEntity } from "./dashboard-entities";
import type { RelationDef } from "./relations";

/** Widget của Dashboard dùng Entity: tên widget + nhãn Quan hệ "A → B" khi widget tới Entity này qua Quan hệ. */
export interface EntityWidgetUse {
  widgets: string[];
  via: string[];
}

const widgetName = (w: WidgetInstance): string => (typeof w.config?.title === "string" && w.config.title ? w.config.title : w.type);

/** Widget tham chiếu thẳng Entity (gốc, qua View, qua `<id> › field`) — đúng tập widget chặn gỡ (#72). */
function directWidgets(d: DashboardDef, entityId: string, views: readonly SavedViewDef[]): WidgetInstance[] {
  const res = detachEntity(d, entityId, views);
  return res.ok ? [] : res.widgets;
}

/**
 * Widget dùng Entity trên Dashboard: trực tiếp, hoặc qua Quan hệ X → Entity khi widget dùng X (cùng luật
 * `referencedEntityIds`: phía một của Entity widget dùng là Entity của Dashboard).
 */
export function entityWidgetUse(d: DashboardDef, entityId: string, rels: RelationDef[], views: readonly SavedViewDef[], nameOf: (id: string) => string): EntityWidgetUse {
  const seen = new Set<WidgetInstance>(directWidgets(d, entityId, views));
  const via: string[] = [];
  for (const r of rels) {
    if (r.toEntity !== entityId || r.fromEntity === entityId) continue;
    const ws = directWidgets(d, r.fromEntity, views);
    if (!ws.length) continue;
    via.push(`${nameOf(r.fromEntity)} → ${nameOf(entityId)}`);
    for (const w of ws) seen.add(w);
  }
  return { widgets: [...seen].map(widgetName), via };
}

/** Dashboard khác (không phải `currentId`) có Entity này trong Entity của Dashboard. */
export function dashboardsUsing(dashboards: DashboardDef[], entityId: string, currentId: string, rels: RelationDef[], views: readonly SavedViewDef[]): DashboardDef[] {
  return dashboards.filter((d) => d.id !== currentId && dashboardEntityIds(d, rels, views).has(entityId));
}
