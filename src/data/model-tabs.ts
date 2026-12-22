// #63 màn 10 — tab dưới của Mô hình dữ liệu (THUẦN): "Tất cả Entity", một tab tự động mỗi Dashboard,
// rồi bố cục "+" người dùng tạo. Tab dashboard suy ra từ widget (không lưu); chỉ vị trí thẻ của nó lưu
// thành ModelLayout id `dash:<dashboardId>`.
import { ALL_LAYOUT_ID, type ModelLayout } from "./relation-model";
import { dashboardEntityIds } from "./dashboard-entities";
import type { RelationDef } from "./relations";
import type { DashboardDef, SavedViewDef } from "../types";
import { vt } from "../i18n";

/** Tiền tố id bố cục giữ vị trí thẻ của tab dashboard. */
export const DASH_TAB_PREFIX = "dash:";

export interface ModelTab {
  id: string;
  kind: "all" | "dashboard" | "layout";
  name: string;
  /** Entity hiện trên tab, theo thứ tự danh sách Entity. */
  entityIds: string[];
}

export const isDashboardTab = (id: string): boolean => id.startsWith(DASH_TAB_PREFIX);

/** Mọi tab: Tất cả Entity → mỗi Dashboard (Entity của Dashboard, #72) → bố cục "+". */
export function modelTabs(dashboards: DashboardDef[], layouts: ModelLayout[], rels: RelationDef[], allEntityIds: string[], views: readonly SavedViewDef[] = []): ModelTab[] {
  const keep = (ids: Iterable<string>) => {
    const set = new Set(ids);
    return allEntityIds.filter((id) => set.has(id));
  };
  return [
    { id: ALL_LAYOUT_ID, kind: "all", name: vt("Tất cả Entity"), entityIds: allEntityIds },
    ...dashboards.map((d): ModelTab => ({ id: DASH_TAB_PREFIX + d.id, kind: "dashboard", name: d.name, entityIds: keep(dashboardEntityIds(d, rels, views)) })),
    ...layouts
      .filter((l) => l.id !== ALL_LAYOUT_ID && !isDashboardTab(l.id) && l.entityIds)
      .map((l): ModelTab => ({ id: l.id, kind: "layout", name: l.name, entityIds: keep(l.entityIds ?? []) })),
  ];
}

/** Quan hệ hiện trên tab: hai đầu đều thuộc tab; `undefined` = Tất cả Entity (mọi Quan hệ). */
export function tabRelations(rels: RelationDef[], entityIds: string[] | undefined): RelationDef[] {
  if (!entityIds) return rels;
  const set = new Set(entityIds);
  return rels.filter((r) => set.has(r.fromEntity) && set.has(r.toEntity));
}

/** Tab mở mặc định: dashboard đang mở màn này → dashboard đang hoạt động → Tất cả Entity. */
export function defaultTabId(tabs: ModelTab[], openedFromDashboardId: string | undefined, activeDashboardId: string | null | undefined): string {
  for (const d of [openedFromDashboardId, activeDashboardId]) {
    if (d && tabs.some((t) => t.id === DASH_TAB_PREFIX + d)) return DASH_TAB_PREFIX + d;
  }
  return ALL_LAYOUT_ID;
}
