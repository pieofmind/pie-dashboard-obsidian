import { vt } from "../i18n";
// Hàm thuần cho widget màn hình nhà: đánh dấu, nhóm loại file, đoạn trích tìm nội dung, mẫu note hằng ngày.

export interface BookmarkItem { type?: string; path?: string; title?: string; url?: string; query?: string; subpath?: string; items?: BookmarkItem[] }
export interface BookmarkRow { kind: "file" | "folder" | "url" | "search"; label: string; target: string; group?: string }

/** Làm phẳng cây Bookmarks lõi Obsidian; nhóm lồng nhau ghi tên nhóm gần nhất. */
export function flattenBookmarks(items: BookmarkItem[] | undefined, group?: string): BookmarkRow[] {
  const out: BookmarkRow[] = [];
  for (const it of items ?? []) {
    if (it.type === "group") { out.push(...flattenBookmarks(it.items, it.title || group)); continue; }
    const base = (p: string) => p.split("/").pop()!.replace(/\.md$/, "");
    if ((it.type === "file" || it.type === "folder") && it.path) {
      const target = it.subpath ? it.path + it.subpath : it.path;
      out.push({ kind: it.type, label: it.title || base(it.path) + (it.subpath ?? ""), target, group });
    } else if (it.type === "url" && it.url) out.push({ kind: "url", label: it.title || it.url, target: it.url, group });
    else if (it.type === "search" && it.query) out.push({ kind: "search", label: it.title || it.query, target: it.query, group });
  }
  return out;
}

export type FileGroup = "note" | "canvas" | "pdf" | "image" | "other";
const IMG = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"];
export function fileGroup(ext: string): FileGroup {
  const e = ext.toLowerCase();
  if (e === "md") return "note";
  if (e === "canvas") return "canvas";
  if (e === "pdf") return "pdf";
  return IMG.includes(e) ? "image" : "other";
}

/** Tìm `q` (không phân biệt hoa thường) trong `text`; trả vị trí + đoạn trích một dòng quanh chỗ khớp. */
export function findSnippet(text: string, q: string, radius = 40): { index: number; snippet: string } | null {
  const needle = q.trim().toLowerCase();
  if (!needle) return null;
  const index = text.toLowerCase().indexOf(needle);
  if (index < 0) return null;
  const a = Math.max(0, index - radius);
  const b = Math.min(text.length, index + needle.length + radius);
  const snippet = (a > 0 ? "…" : "") + text.slice(a, b).replace(/\s+/g, " ").trim() + (b < text.length ? "…" : "");
  return { index, snippet };
}

/** Bỏ frontmatter; trả phần thân + số dòng đã bỏ (để map data-line của bản render về dòng thật). */
export function splitFrontmatter(text: string): { body: string; offset: number } {
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(text);
  if (!m) return { body: text, offset: 0 };
  return { body: text.slice(m[0].length), offset: m[0].split("\n").length - 1 };
}

const TASK_RE = /^\s*(?:[-*+]|\d+[.)])\s+\[.\]/;
/** Số dòng (0-based) của từng dòng việc theo thứ tự xuất hiện, bỏ qua dòng trong khối code ``` / ~~~. */
export function taskLineIndexes(body: string): number[] {
  const out: number[] = [];
  let fence: string | null = null;
  body.split("\n").forEach((line, i) => {
    const f = /^\s*(```|~~~)/.exec(line);
    if (f) { fence = fence === f[1] ? null : fence ?? f[1]; return; }
    if (!fence && TASK_RE.test(line)) out.push(i);
  });
  return out;
}

/** Đảo ô việc ở dòng `line` (0-based): "- [ ]" ↔ "- [x]". Dòng không phải việc thì giữ nguyên. */
export function toggleTaskLine(text: string, line: number): string {
  const lines = text.split("\n");
  const cur = lines[line];
  if (cur === undefined) return text;
  const m = /^(\s*(?:[-*+]|\d+[.)])\s+\[)(.)(\].*)$/.exec(cur);
  if (!m) return text;
  lines[line] = m[1] + (m[2] === " " ? "x" : " ") + m[3];
  return lines.join("\n");
}

/** Biến mẫu kiểu Daily notes lõi: {{date}}, {{date:FMT}}, {{time}}, {{title}}. `fmt(pattern)` lo phần định dạng ngày. */
export function fillDailyTemplate(tpl: string, title: string, fmt: (pattern: string) => string, dateFormat: string): string {
  return tpl
    .replace(/{{\s*date\s*(?::([^}]+))?}}/gi, (_m, f?: string) => fmt(f?.trim() || dateFormat))
    .replace(/{{\s*time\s*(?::([^}]+))?}}/gi, (_m, f?: string) => fmt(f?.trim() || "HH:mm"))
    .replace(/{{\s*title\s*}}/gi, title);
}

export function dailyNotePath(folder: string | undefined, name: string): string {
  const f = (folder ?? "").trim().replace(/^\/+|\/+$/g, "");
  return (f ? `${f}/` : "") + `${name}.md`;
}

/** Nhãn thời điểm sửa: hôm nay = giờ, rồi "hôm qua", "N ngày trước", "N tuần trước", "tháng trước", "N tháng trước". */
export function relWhen(at: number, now: number): string {
  const a = new Date(at), n = new Date(now);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(n) - day(a)) / 86400000);
  if (diff <= 0) return `${a.getHours()}:${String(a.getMinutes()).padStart(2, "0")}`;
  if (diff === 1) return vt("hôm qua");
  if (diff < 7) return vt("{diff} ngày trước", { diff });
  if (diff < 30) return vt("{v0} tuần trước", { v0: Math.floor(diff / 7) });
  const m = Math.max(1, Math.round(diff / 30));
  return m === 1 ? vt("tháng trước") : vt("{m} tháng trước", { m });
}

const TASK_TEXT = /^\s*(?:[-*+]|\d+[.)])\s+\[(.)\]\s?(.*)$/;
/** Tách thân note ngày: việc (dòng, chữ, xong chưa) và phần ghi chú còn lại (bỏ dòng việc, tiêu đề trống). */
export function dailyParts(body: string): { tasks: Array<{ line: number; text: string; done: boolean }>; notes: string } {
  const lines = body.split("\n");
  const idx = new Set(taskLineIndexes(body));
  const tasks = [...idx].map((line) => {
    const m = TASK_TEXT.exec(lines[line]) ?? ["", " ", lines[line]];
    return { line, text: m[2].trim(), done: m[1] !== " " };
  });
  const notes = lines.filter((_, i) => !idx.has(i)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { tasks, notes };
}

/** Số ngày liên tiếp (tính tới hôm nay, hoặc tới hôm qua nếu hôm nay chưa sửa gì) có note được sửa. */
export function dayStreak(mtimes: number[], now: number): number {
  const key = (t: number) => new Date(t).toDateString();
  const days = new Set(mtimes.map(key));
  const d = new Date(now);
  if (!days.has(key(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(key(d.getTime()))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
