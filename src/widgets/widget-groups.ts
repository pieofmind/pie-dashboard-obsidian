// Nhóm hiển thị trong bảng Thêm widget (prototype/picker-popover-v1.html): 6 nhóm theo CHỨC NĂNG, thay cho
// 3 nhóm thô Cá nhân / Kinh doanh / Dữ liệu. Không đổi `category` của widget (gate/catalog còn đọc nó).
import type { WidgetDef } from "../registry";
import { vt } from "../i18n";

export const WIDGET_GROUPS = [
  ["notes", vt("Ghi chú & file"), "file-text"],
  ["plan", vt("Việc & lịch"), "calendar-check"],
  ["data", vt("Số liệu & biểu đồ"), "chart-column"],
  ["life", vt("Thói quen & đời sống"), "heart-pulse"],
  ["decor", vt("Trang trí"), "sparkles"],
  ["tools", vt("Công cụ"), "wrench"],
] as const;
export type WidgetGroup = (typeof WIDGET_GROUPS)[number][0];

const BY_TYPE: Record<string, WidgetGroup> = {
  // Ghi chú & file
  "daily-note": "notes", "recent-files": "notes", bookmarks: "notes", "folder-list": "notes", "note-embed": "notes",
  markdown: "notes", list: "notes", collection: "notes", "cover-card": "notes", "nav-card": "notes", "template-buttons": "notes",
  // Việc & lịch
  calendar: "plan", "academic-calendar": "plan", "task-table": "plan", timetable: "plan", routine: "plan",
  "reminder-events": "plan", countdown: "plan", "life-focus": "plan", "goal-tracker": "plan", "period-progress": "plan",
  pomodoro: "plan",
  // Số liệu đặt ngoài nhóm data cũ
  kpi: "data",
  // Trang trí
  banner: "decor", heading: "decor", image: "decor", collage: "decor", sticker: "decor", "decor-column": "decor",
  polaroid: "decor", album: "decor", "tile-row": "decor",
  quote: "decor", placeholder: "decor",
  // Công cụ
  "search-bar": "tools", "link-list": "tools",
  "plugin-commands": "tools", "plugin-view": "tools", "plugin-block": "tools", "dc-action": "tools", stopwatch: "tools",
  "life-calculator": "tools", "life-counter": "tools", clock: "tools", "life-noise": "tools",
  "life-music": "tools", "life-map": "tools", filter: "tools",
  "vault-stats": "tools",
};

/** Nhóm của một widget: bảng tra trước, rồi suy từ `category` cũ (data → Số liệu, còn lại → Đời sống). */
export function widgetGroup(def: Pick<WidgetDef, "type" | "category">): WidgetGroup {
  return BY_TYPE[def.type] ?? (def.category === "data" || def.category === "business" ? "data" : "life");
}

/** Widget phải gắn nguồn dữ liệu mới chạy (có ô nguồn collectionId). */
export const needsSource = (def: Pick<WidgetDef, "fields">): boolean => (def.fields || []).some((f) => f.key === "collectionId");
