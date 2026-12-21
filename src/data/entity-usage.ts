// S21.3 (AD-12 R8, AC2/AC5) — đếm SỐ WIDGET đang dùng một Entity, trên TOÀN BỘ dashboard (không
// chỉ dashboard đang mở — điểm dễ trượt #3 của story: đếm sai thì cảnh báo dùng chung ở AC5 sai
// theo). Module THUẦN — KHÔNG import "obsidian", test được thẳng trong Node (giống mọi module
// data/*, guard verify:layering).
import type { DashboardDef, SavedViewDef } from "../types";

/**
 * Số widget (rải trên MỌI dashboard, không riêng dashboard đang mở) đang trỏ `collectionId` này.
 * Đếm bằng field phẳng `widget.config.collectionId` — đúng field `applySourceToConfig()` ghi
 * (AD-12 R8, `source-binding.ts`), không dò field nguồn khác (nguồn phẳng có thể LỆCH với
 * Entity đã lưu, xem `prefersSavedCollection()` — đếm theo đó sẽ sai với đúng ca lệch nó xử lý).
 */
export function countWidgetsUsingCollection(dashboards: readonly DashboardDef[], collectionId: string): number {
  let count = 0;
  for (const dashboard of dashboards) {
    for (const widget of dashboard.widgets) {
      if (widget.config?.collectionId === collectionId) count++;
    }
  }
  return count;
}

/**
 * S29 — tập viewId mà các widget của 1 dashboard đang trỏ (field phẳng `widget.config.viewId`,
 * đúng field `applySourceToConfig()` ghi — xem lời dặn ở `countWidgetsUsingCollection`). Dùng để
 * lọc tab "Saved View" trong Quản lý dữ liệu khi mở theo phạm vi dashboard đang mở.
 */
export function viewIdsUsedByDashboard(dashboard: DashboardDef): Set<string> {
  const ids = new Set<string>();
  for (const widget of dashboard.widgets) {
    const viewId = widget.config?.viewId;
    if (typeof viewId === "string" && viewId) ids.add(viewId);
  }
  return ids;
}

/**
 * S29 — tập collectionId (Entity) mà 1 dashboard dùng: hợp của (a) `widget.config.collectionId`
 * trực tiếp, và (b) collectionId của mỗi View đang được dùng (viewId → view.collectionId). Cần
 * truyền `views` để tra (b) — an toàn khi viewId không khớp view nào (bỏ qua, không nổ).
 */
export function collectionIdsUsedByDashboard(
  dashboard: DashboardDef,
  views: readonly SavedViewDef[]
): Set<string> {
  const ids = new Set<string>();
  for (const widget of dashboard.widgets) {
    const collectionId = widget.config?.collectionId;
    if (typeof collectionId === "string" && collectionId) ids.add(collectionId);
  }
  const usedViewIds = viewIdsUsedByDashboard(dashboard);
  for (const viewId of usedViewIds) {
    const view = views.find((v) => v.id === viewId);
    if (view?.collectionId) ids.add(view.collectionId);
  }
  return ids;
}

/**
 * S30b — View "của dashboard này" (mặc định tab Saved View bản scoped): owned ∪ used. Sở hữu ≠ sử
 * dụng — dashboard B đang DÙNG View của dashboard A vẫn thấy qua nhánh `used`, không bị "cướp".
 *  - owned: view.dashboardId === scope.dashboardId.
 *  - used:  scope.usedViewIds có view.id (dù chủ là dashboard khác).
 * CỐ Ý KHÔNG gồm shared/orphan (view chưa gán chủ): nghiệm thu cho thấy vault thật có RẤT NHIỀU
 * view orphan (chưa đặt widget) → nếu gộp shared thì mọi dashboard hiện gần hết view, mất tác dụng
 * "chỉ đồ dashboard này". View orphan/không thuộc dashboard nào chỉ hiện ở "Xem tất cả".
 */
export function visibleViewsForScope(
  views: readonly SavedViewDef[],
  scope: { dashboardId: string; usedViewIds: Set<string> }
): SavedViewDef[] {
  return views.filter(
    (view) => view.dashboardId === scope.dashboardId || scope.usedViewIds.has(view.id)
  );
}
