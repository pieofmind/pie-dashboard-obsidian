// S14.22 — chuẩn hoá tên dashboard. File THUẦN (không đụng Obsidian/DOM) để test được thẳng
// trong Node — xem scripts/verify-dashboard-rename.mjs.
//
// Nguyên 2026-07-23: popover switcher có nút Xoá và Ghim nhưng KHÔNG có đường đổi tên, đặt tên
// sai lúc tạo là chịu. Logic để riêng ở đây thay vì trim tại chỗ trong view.ts vì view.ts import
// "obsidian" nên không bundle test được.

/**
 * Chuẩn hoá tên người dùng vừa nhập.
 * Trả `null` = KHÔNG hợp lệ, không được lưu: tên rỗng làm dòng trong switcher trống trơn,
 * không còn gì để bấm vào. Xuống dòng/tab gộp về một khoảng trắng vì dòng switcher cao cố định.
 */
export function normalizeDashboardName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  return name ? name : null;
}
