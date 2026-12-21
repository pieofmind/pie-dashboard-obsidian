// S21.2 (AC1) — panel Sửa widget cần biết View ĐANG hoạt động của 1 widget instance để ẩn field
// không thuộc View đó (`WidgetField.forView`) — cơ chế TỔNG QUÁT, quét theo khai báo trên field,
// KHÔNG hardcode ánh xạ kiểu "coverProp ⇒ gallery" trong panel (điểm dễ trượt #1: thêm View mới
// không được đòi sửa panel).
//
// Module THUẦN — KHÔNG import "obsidian", test được trong Node (cùng ràng buộc với
// data/source-summary.ts, guard verify:layering). registry.ts (`resolveCollectionSpec`, có
// WidgetCtx/App/Component đầy đủ khi render widget thật) và config-modal.ts (panel Sửa widget,
// KHÔNG có WidgetCtx đầy đủ — modal không sống trong vòng đời render của widget) đều gọi ĐÚNG
// resolveViewType() ở đây — một công thức duy nhất cho "View hiện tại", không tính hai lần lệch
// nhau (registry.ts giờ gọi lại hàm này thay vì tự tính `baseView.view`).
import type { CollectionViewType } from "./source-types";

function isCollectionViewType(v: unknown): v is CollectionViewType {
  return v === "list" || v === "table" || v === "gallery" || v === "calendar" || v === "board" || v === "timeline";
}

/**
 * View ĐANG hoạt động của 1 widget instance. Ưu tiên `c.view` (config phẳng — ghi bởi nút chuyển
 * View trên widget sống, `ctx.updateConfig({view: v})`, xem registry.ts render()), rồi tới
 * `savedViewType` (View đã lưu qua `viewId`, nếu widget bind Entity), rồi mới tới `fallbackView`.
 * KHÔNG BAO GIỜ ném và luôn trả một CollectionViewType hợp lệ — "không đoán" (AC5) nghĩa là ĐỌC
 * ĐÚNG state đã có, không phải từ chối trả lời khi thiếu state.
 */
export function resolveViewType(
  c: Record<string, unknown>,
  savedViewType: CollectionViewType | undefined,
  fallbackView: CollectionViewType = "list"
): CollectionViewType {
  if (isCollectionViewType(c.view)) return c.view;
  return savedViewType ?? fallbackView;
}

/**
 * Field có nên hiện với View hiện tại không (AC1). Field KHÔNG khai `forView` → luôn hiện (hành vi
 * mặc định, không đổi — field dùng chung nhiều View, vd tiêu đề/limit). Field CÓ khai → panel chỉ
 * SO KHỚP danh sách field tự khai, không đoán/hardcode theo tên field.
 */
export function isFieldVisibleForView(
  forView: readonly CollectionViewType[] | undefined,
  currentView: CollectionViewType
): boolean {
  return !forView || forView.includes(currentView);
}
