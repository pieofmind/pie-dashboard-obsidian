/* Q18/Q24 — danh mục widget HAI TẦNG cho skill `dashboard-builder`.
   Tầng nhận diện = MỌI Kiểu widget đã đăng ký (agent đọc để hiểu dashboard có sẵn đang có gì).
   Tầng dựng = danh sách dưới đây: những Kiểu agent ĐƯỢC PHÉP thêm mới, vì cấu hình của chúng
   đủ rõ để viết đúng ngay lần đầu. Widget ngoài danh sách: agent giữ nguyên từng chữ cấu hình.

   Thêm một Kiểu vào đây = cam kết cấu hình của nó ổn định cho agent dùng. Danh mục
   `packs/widget-catalog.md` sinh từ chính file này + registry (scripts/gen-widget-catalog.mjs). */

export const BUILDABLE_WIDGETS: Record<string, string[]> = {
  "Khung và điều hướng": ["heading", "banner", "sticker", "link-list", "nav-card", "tile-row", "collage"],
  "Nội dung": ["markdown", "list", "quote", "note-embed", "image"],
  "Thời gian": ["clock", "countdown", "pomodoro", "period-progress", "routine", "life-music"],
  "Theo dõi cá nhân": ["life-habit-grid", "life-streak", "life-mood-week", "life-water", "life-sleep", "life-weight", "life-workout", "life-steps", "garmin-body-battery", "garmin-hypnogram", "garmin-readiness", "garmin-training-status", "garmin-calories", "garmin-steps-flow", "garmin-stress", "garmin-fitness-age", "garmin-vo2max", "garmin-intensity-minutes", "garmin-floors", "garmin-hrv"],
  "Tài chính cá nhân": ["life-budget", "life-cashflow", "life-networth", "life-savings", "life-bills"],
  "Mục tiêu và học tập": ["goal-tracker", "radar", "academic-calendar", "timetable", "reminder-events"],
  "Dữ liệu": ["collection", "kpi", "task-table", "filter"],
  "Tích hợp plugin": ["search-bar", "plugin-block", "heatmap-cal", "plugin-commands", "template-buttons", "plugin-view"],
  "Biểu đồ": ["dc-kpi-tiles", "donut", "dc-funnel", "dc-pivot", "bar-rank", "line-area"],
};

/** Mọi Kiểu widget agent được phép thêm mới, không theo nhóm. */
export const BUILDABLE_TYPES: string[] = Object.values(BUILDABLE_WIDGETS).flat();
