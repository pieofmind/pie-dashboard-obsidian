import { vt } from "../i18n";
// S14.19 — Danh mục icon lucide dùng cho bộ chọn icon (thay ô gõ tay tên icon). File THUẦN,
// không đụng Obsidian/DOM (test được thẳng trong Node — xem scripts/verify-icon-picker.mjs).
//
// Nguyên 2026-07-23: người không biết code không tra được tên icon lucide đúng chính tả
// ("graduation-cap", "file-text"…) — trước đây phải gõ tay, gõ sai icon không hiện, không tự
// biết vì sao. Chỉ chọn icon ĐÃ dùng ở nơi khác trong plugin (chắc chắn có trong bản lucide mà
// Obsidian đang bundle) hoặc icon lucide phổ biến, ổn định từ lâu — tránh chọn icon mới/hiếm
// không có trong bản cũ.

/** Một nhóm icon — nhãn tiếng Việt + danh sách tên icon lucide (kebab-case). */
export interface IconGroup {
  group: string;
  icons: string[];
}

export const ICON_CATALOG: IconGroup[] = [
  {
    group: vt("Học tập"),
    icons: [
      "graduation-cap", "book-open", "book-marked", "book-plus", "library", "pencil",
      "notebook", "clipboard-list", "target", "lightbulb", "calculator", "school",
      "ruler", "atom", "flask-conical", "microscope", "telescope", "puzzle",
    ],
  },
  {
    group: vt("Công việc"),
    icons: [
      "briefcase", "briefcase-business", "building", "building-2", "kanban",
      "layout-dashboard", "bar-chart-3", "pie-chart", "trending-up", "line-chart",
      "handshake", "presentation", "users", "user", "user-plus", "database", "save",
      "layers", "list-checks", "list-plus", "check-square",
    ],
  },
  {
    group: vt("Thời gian"),
    icons: [
      "clock", "calendar", "calendar-days", "calendar-range", "hourglass", "timer",
      "alarm-clock", "sunrise", "sunset", "history",
    ],
  },
  {
    group: vt("Tệp & thư mục"),
    icons: [
      "file", "file-text", "file-plus", "file-check", "folder", "folder-open",
      "folder-plus", "archive", "inbox", "paperclip", "clipboard", "clipboard-check",
      "printer", "image",
    ],
  },
  {
    group: vt("Giao tiếp"),
    icons: [
      "mail", "message-circle", "message-square", "send", "phone", "share-2",
      "link", "link-2", "globe", "wifi", "bell", "video", "mic", "github",
    ],
  },
  {
    group: vt("Khác"),
    icons: [
      "star", "bookmark", "heart", "activity", "flag", "home", "settings", "search", "trash-2",
      "plus", "x", "check", "check-circle", "circle", "sparkles", "zap", "gift",
      "award", "trophy", "leaf", "flame", "sun", "moon", "cloud", "palette", "rocket",
      "compass", "map-pin", "car", "coffee", "utensils", "shopping-cart", "dollar-sign",
      "wallet", "wrench",
    ],
  },
];

/** Bỏ mọi ký tự không phải a-z0-9 (kể cả dấu gạch ngang) để so khớp không phân biệt cách gõ. */
function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Lọc icon theo tên, không phân biệt hoa/thường, bỏ dấu gạch ngang khi so khớp (gõ "graduation"
 * hay "graduationcap" đều ra "graduation-cap"). Query rỗng → trả toàn bộ (đúng thứ tự nhóm).
 */
export function searchIcons(query: string): string[] {
  const all = ICON_CATALOG.flatMap((g) => g.icons);
  const q = normalize(query);
  if (!q) return all;
  return all.filter((icon) => normalize(icon).includes(q));
}

/** Icon có nằm trong danh mục hay không — dùng để quyết định có hiện icon lạ (dữ liệu cũ) hay không. */
export function isKnownIcon(name: string): boolean {
  if (!name) return false;
  return ICON_CATALOG.some((g) => g.icons.includes(name));
}
