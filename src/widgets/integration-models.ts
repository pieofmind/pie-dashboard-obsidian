// Logic thuần cho widget tích hợp plugin khác (Omnisearch, Tasks, Dataview, Heatmap Calendar,
// Vault Pet, Periodic Notes, Templater). Không import "obsidian" — test trong Node.

import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/** Ngôn ngữ khối mã → plugin cần bật để Obsidian vẽ được khối đó. */
export const BLOCK_PLUGINS: Record<string, { id: string; name: string }> = {
  tasks: { id: "obsidian-tasks-plugin", name: "Tasks" },
  dataview: { id: "dataview", name: "Dataview" },
  dataviewjs: { id: "dataview", name: "Dataview" },
  // Vault Pet tự vẽ con pet vào khối ```vault-pet``` (bỏ qua nội dung khối) — giống cách Hearth nhúng.
  "vault-pet": { id: "vault-pet", name: "Vault Pet" },
};

/** Loại khối không cần truy vấn (plugin tự vẽ toàn bộ). */
export const BLOCK_NO_QUERY = new Set(["vault-pet"]);

/** Plugin gợi sẵn cho widget "Nút lệnh plugin" (id thật trong Obsidian). */
export const COMMAND_PLUGINS: Record<string, string> = {
  "pie-tasks": "Pie Tasks",
  "vault-pet": "Vault Pet",
  "periodic-notes": "Periodic Notes",
  "templater-obsidian": "Templater",
  "daily-notes": vt("Daily notes (lõi Obsidian)"),
};

/** Lệnh của một plugin = id bắt đầu bằng `<pluginId>:`, hoặc đúng bằng id (lệnh lõi `daily-notes`). */
export function commandsOf<T extends { id: string; name: string }>(all: T[], pluginId: string): T[] {
  const pre = pluginId + ":";
  return all.filter((c) => c.id === pluginId || c.id.startsWith(pre));
}

/** Nhãn nút gọn: bỏ tiền tố "Tên plugin: " mà Obsidian gắn vào tên lệnh. */
export function commandLabel(name: string): string {
  const i = name.indexOf(": ");
  return i > 0 ? name.slice(i + 2) : name;
}

/** Khối markdown cho widget "Khối mã plugin". Bỏ dấu ``` trong truy vấn để không đóng khối sớm. */
export function codeBlock(lang: string, query: string): string {
  const safeLang = String(lang || "").replace(/[^\w-]/g, "");
  return "```" + safeLang + "\n" + String(query || "").replace(/```/g, "") + "\n```";
}

/** Đếm (hoặc cộng) theo ngày → entries của Heatmap Calendar. `days` = các ngày YYYY-MM-DD (null bỏ qua). */
export function heatEntries(rows: { day: string | null; value?: number }[]): { date: string; intensity: number }[] {
  const by = new Map<string, number>();
  for (const r of rows) {
    if (!r.day) continue;
    const v = typeof r.value === "number" && Number.isFinite(r.value) ? r.value : 1;
    by.set(r.day, (by.get(r.day) ?? 0) + v);
  }
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([date, intensity]) => ({ date, intensity }));
}

/** Tìm dự phòng khi không có Omnisearch: khớp mọi từ (không phân biệt hoa thường, bỏ dấu) với tên/đường dẫn. */
export function fallbackSearch(paths: string[], query: string, limit = 8): string[] {
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hit = paths.filter((p) => {
    const n = norm(p);
    return words.every((w) => n.includes(w));
  });
  const base = (p: string) => norm(p.split("/").pop() || p);
  return hit.sort((a, b) => Number(base(b).includes(words[0])) - Number(base(a).includes(words[0])) || a.length - b.length).slice(0, limit);
}

/** Đoạn trích Omnisearch là HTML (có <mark>, &amp;…) → chữ trơn để hiện bằng textContent. */
export function excerptText(html: string): string {
  return String(html || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Một nút "Tạo note từ mẫu": nhãn | đường dẫn mẫu | thư mục đích (tuỳ chọn). */
export interface TemplateButton {
  label: string;
  template: string;
  folder: string;
}

/** Đọc ô cấu hình nhiều dòng `Nhãn | mẫu.md | Thư mục`. Dòng thiếu mẫu bị bỏ; thiếu nhãn thì lấy tên mẫu. */
export function parseTemplateButtons(text: unknown): TemplateButton[] {
  return toText(text)
    .split("\n")
    .map((line) => line.split("|").map((x) => x.trim()))
    .filter((p) => p.length >= 2 ? !!p[1] : !!p[0] && /\.md$/i.test(p[0]))
    .map((p) => {
      const template = p.length >= 2 ? p[1] : p[0];
      const base = (template.split("/").pop() || template).replace(/\.md$/i, "");
      return { label: (p.length >= 2 && p[0]) || base, template: /\.md$/i.test(template) ? template : template + ".md", folder: (p[2] || "").replace(/^\/+|\/+$/g, "") };
    });
}

/** Tên note mới: "<nhãn> YYYY-MM-DD", bỏ ký tự cấm trong tên file. */
export function newNoteName(label: string, ymd: string): string {
  return `${label} ${ymd}`.replace(/[\\/:*?"<>|#^[\]]/g, "-").trim();
}

/** Loại màn hình không nhúng: màn hình file (mở bằng note) và chính dashboard (nhúng vào mình = lặp vô hạn). */
const NOT_EMBEDDABLE = new Set(["empty", "markdown", "image", "audio", "video", "pdf", "pie-dashboard-view"]);

/** Loại màn hình plugin nhúng được vào widget, sắp theo tên. */
export function embeddableViewTypes(types: string[]): string[] {
  return types.filter((t) => !NOT_EMBEDDABLE.has(t)).sort((a, b) => a.localeCompare(b));
}
