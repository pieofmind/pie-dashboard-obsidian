import { vt } from "../i18n";
// Wizard "Dựng dashboard mới": mục đích → danh sách widget → xếp chỗ trên lưới 12 cột. Thuần, không đụng Obsidian.
export type Purpose = { id: string; icon: string; name: string; desc: string; widgets: string[] };
export type Found = { plugin: string; name: string; desc: string; widget: string; recommended?: boolean };
export type Placed = { type: string; x: number; y: number; w: number; h: number };

export const PURPOSES: Purpose[] = [
  { id: "life", icon: "sun", name: vt("Cuộc sống cá nhân"), desc: vt("Việc, thói quen, tâm trạng, đọc sách"), widgets: ["daily-note", "life-habit-grid", "life-mood-week", "task-table", "life-reading", "calendar"] },
  { id: "study", icon: "graduation-cap", name: vt("Học tập"), desc: vt("Môn học, lịch học, bài tập, ôn tập"), widgets: ["timetable", "academic-calendar", "goal-tracker", "pomodoro", "recent-files", "countdown"] },
  { id: "work", icon: "list-checks", name: vt("Công việc"), desc: vt("Dự án, việc theo trạng thái, hạn chót"), widgets: ["task-table", "reminder-events", "calendar", "routine", "kpi", "recent-files"] },
  { id: "biz", icon: "gauge", name: vt("Kinh doanh"), desc: vt("Doanh thu, KPI, so mục tiêu"), widgets: ["kpi", "dc-kpi-tiles", "line-area", "donut", "bar-rank", "life-cashflow"] },
  { id: "sales", icon: "handshake", name: vt("Bán hàng"), desc: vt("Lead, cơ hội, pipeline"), widgets: ["dc-funnel", "kpi", "bar-rank", "reminder-events", "task-table", "line-area"] },
  { id: "content", icon: "clapperboard", name: vt("Nội dung"), desc: vt("Ý tưởng, lịch đăng, hiệu quả bài"), widgets: ["calendar", "collection", "task-table", "kpi", "recent-files", "markdown"] },
  { id: "money", icon: "wallet", name: vt("Tài chính cá nhân"), desc: vt("Chi tiêu, ngân sách, tiết kiệm"), widgets: ["life-budget", "life-cashflow", "life-savings", "life-bills", "life-networth", "donut"] },
];

/** Plugin dò được trong vault → bật thì thêm 1 widget đọc dữ liệu đó. */
export const FOUND: Found[] = [
  { plugin: "daily-notes", name: "Daily notes", desc: vt("Thẻ note hôm nay, sửa ngay tại chỗ"), widget: "daily-note", recommended: true },
  { plugin: "bookmarks", name: "Bookmarks", desc: vt("Danh sách đánh dấu của Obsidian"), widget: "bookmarks" },
  { plugin: "dataview", name: "Dataview", desc: vt("Khối Dataview kèm truy vấn để sửa"), widget: "plugin-block" },
  { plugin: "templater-obsidian", name: "Templater", desc: vt("Hàng nút tạo note từ mẫu"), widget: "template-buttons" },
  { plugin: "omnisearch", name: "Omnisearch", desc: vt("Ô tìm kiếm toàn văn"), widget: "search-bar" },
];

/** Gộp widget của các mục đích + plugin đã bật, bỏ trùng, giữ thứ tự chọn; chỉ giữ type có trong registry. */
export function pickWidgets(purposeIds: string[], foundPlugins: string[], known: (type: string) => boolean): string[] {
  const out: string[] = [];
  const add = (t: string) => { if (known(t) && !out.includes(t)) out.push(t); };
  for (const p of PURPOSES) if (purposeIds.includes(p.id)) p.widgets.forEach(add);
  for (const f of FOUND) if (foundPlugins.includes(f.plugin)) add(f.widget);
  return out;
}

/** Xếp lần lượt từ trái sang phải, hết 12 cột thì xuống hàng; hàng mới bắt đầu dưới ô cao nhất của hàng trước. */
export function placeWidgets(types: string[], size: (type: string) => { w: number; h: number }, cols = 12): Placed[] {
  const out: Placed[] = [];
  let x = 0, y = 0, rowH = 0;
  for (const type of types) {
    const s = size(type);
    const w = Math.min(Math.max(1, s.w), cols), h = Math.max(1, s.h);
    if (x + w > cols) { y += rowH; x = 0; rowH = 0; }
    out.push({ type, x, y, w, h });
    x += w;
    rowH = Math.max(rowH, h);
  }
  return out;
}
