// Hành động của một item link-list — thuần, không đụng Obsidian API (registry nối phần thực thi).
// Cho phép item mở note, chạy command, hoặc mở URL an toàn (chỉ http/https).

export interface LinkItem {
  label?: string;
  icon?: string;
  note?: string;
  command?: string;
  url?: string;
}

export type LinkActionResult =
  | { kind: "note"; value: string }
  | { kind: "command"; value: string }
  | { kind: "url"; value: string }
  | { kind: "none" };

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/**
 * Phân giải hành động khi bấm item. Ưu tiên rõ ràng note > command > url để đoán được.
 * URL chỉ nhận http/https — chặn javascript:/file:/scheme lạ (tránh chèn mã hoặc mở file cục bộ).
 * Không có gì hợp lệ → "none" (item chỉ để hiển thị, bấm không nhảy bậy).
 */
export function linkAction(item: LinkItem | null | undefined): LinkActionResult {
  if (!item || typeof item !== "object") return { kind: "none" };
  const note = clean(item.note);
  if (note) return { kind: "note", value: note };
  const command = clean(item.command);
  if (command) return { kind: "command", value: command };
  const url = clean(item.url);
  if (/^https?:\/\//i.test(url)) return { kind: "url", value: url };
  return { kind: "none" };
}
