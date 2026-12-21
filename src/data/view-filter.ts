// S22.2 (AD-12 R8, AC3) — lọc Saved View THEO Entity đang bind, hàm THUẦN để test được tách khỏi
// SavedViewPickerModal. Picker nhận toàn bộ views là bug: chọn nhầm View của Entity khác khiến
// widget đọc nguồn A hiển thị kiểu nguồn B, sai lặng lẽ (điểm dễ trượt #1 của story S22.2). Module
// THUẦN — KHÔNG import "obsidian", test được thẳng trong Node (giống mọi module data/*, guard
// verify:layering).
import type { SavedViewDef } from "../types";

/** Chỉ giữ lại View thuộc đúng Entity `collectionId` — dùng trước khi mở SavedViewPickerModal. */
export function filterViewsByCollection(views: readonly SavedViewDef[], collectionId: string): SavedViewDef[] {
  return views.filter((v) => v.collectionId === collectionId);
}
