// #72 — Entity của Dashboard (CONTEXT.md): danh sách người dùng gắn (`dashboard.entityIds`) cộng Entity
// widget của Dashboard đang dùng (trực tiếp, qua View, qua `<id> › field`, và phía một của Quan hệ). Module THUẦN:
// mọi chỗ tính "Entity của một Dashboard" (Quản lý dữ liệu, tab Mô hình dữ liệu, file/xuất/template) đi qua đây.
import type { DashboardDef, SavedViewDef, WidgetInstance } from "../types";
import { configRelRefs, referencedEntityIds } from "./relation-model";
import type { RelationDef } from "./relations";

type DashboardLike = Pick<DashboardDef, "widgets" | "entityIds">;

/** Danh sách gắn đã lọc: chỉ chuỗi khác rỗng (data.json không qua sanitize). */
export function attachedIds(d: Pick<DashboardDef, "entityIds">): string[] {
  return Array.isArray(d.entityIds) ? d.entityIds.filter((id): id is string => typeof id === "string" && !!id) : [];
}

/** Entity của các View mà widget trỏ tới (viewId → view.collectionId). */
function viewEntityIds(widgets: WidgetInstance[], views: readonly SavedViewDef[]): string[] {
  const ids = new Set(widgets.map((w) => w.config?.viewId).filter((id): id is string => typeof id === "string"));
  return views.filter((v) => ids.has(v.id)).map((v) => v.collectionId);
}

/**
 * Entity của Dashboard. View dashboard sở hữu mà không widget nào dùng KHÔNG tính (Q1: chỉ gắn + widget dùng).
 * Entity chỉ được gắn KHÔNG kéo theo phía một Quan hệ của nó — chỉ Entity widget dùng mới kéo.
 */
export function dashboardEntityIds(d: DashboardLike, rels: RelationDef[], views: readonly SavedViewDef[] = []): Set<string> {
  const widgets = d.widgets || [];
  return new Set([...referencedEntityIds(widgets, rels, viewEntityIds(widgets, views)), ...attachedIds(d)]);
}

/** Entity một widget thật sự tham chiếu: Entity gốc, qua View, qua `<id> › field` (gồm Phương diện của biểu đồ nối). */
function widgetEntityIds(w: WidgetInstance, views: readonly SavedViewDef[]): Set<string> {
  const cfg = w.config || {};
  return new Set([
    ...(typeof cfg.collectionId === "string" ? [cfg.collectionId] : []),
    ...viewEntityIds([w], views),
    ...configRelRefs(cfg).map((r) => r.entity),
  ]);
}

/** Gắn Entity; đã có thì trả nguyên object (idempotent). */
export function attachEntity<T extends DashboardLike>(d: T, entityId: string): T {
  const ids = attachedIds(d);
  return ids.includes(entityId) ? d : { ...d, entityIds: [...ids, entityId] };
}

export type DetachResult<T> = { ok: true; dashboard: T; widgets: [] } | { ok: false; widgets: WidgetInstance[] };

/** Gỡ Entity khỏi danh sách. Còn widget của Dashboard tham chiếu nó → chặn, trả các widget đó. */
export function detachEntity<T extends DashboardLike>(d: T, entityId: string, views: readonly SavedViewDef[] = []): DetachResult<T> {
  const widgets = (d.widgets || []).filter((w) => widgetEntityIds(w, views).has(entityId));
  if (widgets.length) return { ok: false, widgets };
  const ids = attachedIds(d);
  return { ok: true, dashboard: ids.includes(entityId) ? { ...d, entityIds: ids.filter((id) => id !== entityId) } : d, widgets: [] };
}

/** Ánh xạ id Entity (gộp Entity trùng); hai id gộp về một thì giữ một. */
export function remapEntityIds(ids: unknown, map: (id: string) => string): string[] {
  return [...new Set(attachedIds({ entityIds: ids as string[] }).map(map))];
}

/** Danh sách gắn của nội dung nạp/nhập: chỉ giữ id Entity có thật (id lạ bỏ — id Entity là hash nguồn, để lại thì
 *  Entity tạo lại sau sẽ tự gắn lại). Không có danh sách → không thêm khoá. */
export function knownEntityIds(ids: unknown, known: Iterable<{ id: string }>): { entityIds?: string[] } {
  if (!Array.isArray(ids)) return {};
  const set = new Set([...known].map((c) => c.id));
  return { entityIds: attachedIds({ entityIds: ids }).filter((id) => set.has(id)) };
}
