// Thanh tìm kiếm: phân loại câu gõ + tính nhẩm + tỷ giá + URL Wikipedia. Hàm thuần, test trong Node.
import { formatEn } from "../data/format-number";
import { evalCalc } from "./calc-eval";
import { vt } from "../i18n";

export type SearchQuery =
  | { kind: "empty" }
  | { kind: "command"; text: string }
  | { kind: "wiki"; text: string }
  | { kind: "fx"; amount: number; from: string; to: string }
  | { kind: "calc"; value: number; text: string }
  | { kind: "tips" }
  | { kind: "tag"; text: string }
  | { kind: "prop"; key: string; value: string }
  | { kind: "text"; text: string };

// i18n-ignore: hậu tố số người dùng gõ, không phải chữ hiển thị
const SUFFIX: Record<string, number> = { k: 1e3, tr: 1e6, ty: 1e9, "tỷ": 1e9 };

/** "350k" → 350000, "1,5tr" → 1500000. Parser nhận cả dấu phẩy thập phân khi người dùng gõ. */
function expandSuffix(s: string): string {
  return s.replace(/(\d+(?:[.,]\d+)?)\s*(k|tr|tỷ|ty)(?![a-zà-ỹ])/gi, (_m, n: string, u: string) =>
    String(Number(n.replace(",", ".")) * SUFFIX[u.toLowerCase()])
  );
}

export function parseFx(q: string): { amount: number; from: string; to: string } | null {
  const m = /^(\d+(?:[.,]\d+)?)\s*(k|tr)?\s*([a-z]{3})\s+(?:to\s+|sang\s+|in\s+|=\s*)?([a-z]{3})$/i.exec(q.trim());
  if (!m) return null;
  const amount = Number(m[1].replace(",", ".")) * (m[2] ? SUFFIX[m[2].toLowerCase()] : 1);
  return { amount, from: m[3].toUpperCase(), to: m[4].toUpperCase() };
}

export function parseQuery(raw: string): SearchQuery {
  const q = raw.trim();
  if (!q) return { kind: "empty" };
  if (q === "?") return { kind: "tips" };
  if (q.startsWith(">")) return { kind: "command", text: q.slice(1).trim() };
  const tag = /^#([^\s#]+)$/.exec(q);
  if (tag) return { kind: "tag", text: tag[1] };
  const prop = /^([a-zA-Z_][\w.-]*):\s*(\S.*)$/.exec(q);
  if (prop) return { kind: "prop", key: prop[1], value: prop[2].trim() };
  const wiki = /^(?:wiki|w)\s+(.+)$/i.exec(q);
  if (wiki) return { kind: "wiki", text: wiki[1].trim() };
  const fx = parseFx(q);
  if (fx) return { kind: "fx", ...fx };
  const expr = expandSuffix(q).replace(/x/gi, "*").replace(/:/g, "/");
  // Chỉ coi là phép tính khi có toán tử hoặc hậu tố k/tr — số trơn "2026" vẫn là tìm note.
  if (/[-+*/%]|\d(k|tr|tỷ|ty)/i.test(q) || expr !== q) {
    const value = evalCalc(expr);
    if (value !== null) return { kind: "calc", value, text: q };
  }
  return { kind: "text", text: q };
}

export function formatNumber(n: number): string {
  return formatEn(n, 0, Math.abs(n) < 1 ? 6 : 2);
}

/** Tỷ giá theo bảng gốc USD (open.er-api.com trả `rates` 1 USD = x đơn vị). */
export function convertFx(rates: Record<string, number>, amount: number, from: string, to: string): number | null {
  const a = from === "USD" ? 1 : rates[from];
  const b = to === "USD" ? 1 : rates[to];
  if (!a || !b) return null;
  return (amount / a) * b;
}

export function wikiSummaryUrl(lang: string, title: string): string | null {
  const l = /^[a-z]{2,3}$/.test(lang) ? lang : "vi";
  const t = title.trim();
  if (!t) return null;
  return `https://${l}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t.replace(/\s+/g, "_"))}`;
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

/** So khớp mờ không dấu: mọi ký tự của câu gõ xuất hiện theo thứ tự. Điểm cao hơn = khớp liền + sớm. null = không khớp. */
export function fuzzyScore(query: string, text: string): number | null {
  const q = fold(query).replace(/\s+/g, "");
  const t = fold(text);
  if (!q) return 0;
  const sub = t.indexOf(fold(query).trim());
  if (sub >= 0) return 1000 - sub;
  let ti = 0, score = 0, prev = -2;
  for (const ch of q) {
    const at = t.indexOf(ch, ti);
    if (at < 0) return null;
    score += at === prev + 1 ? 5 : 1;
    prev = at;
    ti = at + 1;
  }
  return score - t.length / 100;
}

export const FILTER_STYLES = ["hang-nut", "cot-trai", "trong-o-tim", "an"] as const;
export type FilterStyle = typeof FILTER_STYLES[number];
/** Kiểu bộ lọc của widget; cấu hình cũ chỉ có `showChips` (false = ẩn). */
export function filterStyleOf(cfg: Record<string, unknown>): FilterStyle {
  const v = cfg.filterStyle;
  if (typeof v === "string" && (FILTER_STYLES as readonly string[]).includes(v)) return v as FilterStyle;
  return cfg.showChips === false || cfg.showChips === "false" ? "an" : "hang-nut";
}

export type FileKind = "note" | "draw" | "canvas" | "base" | "img" | "video" | "audio" | "pdf" | "doc" | "sheet" | "slide" | "model" | "other";
const EXT: Record<string, FileKind> = {};
const put = (k: FileKind, list: string) => list.split(" ").forEach((e) => (EXT[e] = k));
put("note", "md");
put("canvas", "canvas");
put("base", "base");
put("img", "png jpg jpeg gif webp svg bmp avif heic tif tiff");
put("video", "mp4 mov webm mkv avi m4v ogv");
put("audio", "mp3 wav m4a ogg flac aac opus 3gp");
put("pdf", "pdf");
put("doc", "doc docx odt rtf txt pages");
put("sheet", "xls xlsx ods csv tsv numbers");
put("slide", "ppt pptx odp key");
put("model", "glb gltf obj stl fbx 3mf ply");
/** Loại file theo đường dẫn; loại không biết = "other". */
export function fileKind(path: string): FileKind {
  const p = path.toLowerCase();
  if (p.endsWith(".excalidraw.md") || p.endsWith(".excalidraw")) return "draw";
  return EXT[p.slice(p.lastIndexOf(".") + 1)] ?? "other";
}

const BAD_NAME = /[\\/:*?"<>|#^[\]]/g;
/** Tên note mới từ mẫu: {{query}} = chữ đang gõ, {{date[:FMT]}}, {{time[:FMT]}}. Mẫu trống = chữ đang gõ hoặc "Không tên". */
export function newNoteName(pattern: string, query: string, fmt: (p: string) => string): string {
  const q = query.trim();
  const raw = pattern.trim()
    ? pattern
        .replace(/{{\s*(?:query|prompt)\s*}}/gi, q)
        .replace(/{{\s*date\s*(?::([^}]+))?}}/gi, (_m, f?: string) => fmt(f?.trim() || "YYYY-MM-DD"))
        .replace(/{{\s*time\s*(?::([^}]+))?}}/gi, (_m, f?: string) => fmt(f?.trim() || "HH-mm"))
    : q;
  return raw.replace(BAD_NAME, " ").replace(/\s+/g, " ").trim() || vt("Không tên");
}

/** Vị trí [đầu, cuối) của câu gõ trong `text`, so không dấu; chịu được chữ NFD (dấu tách rời). */
export function matchRange(text: string, query: string): [number, number] | null {
  const q = fold(query).trim();
  if (!q) return null;
  let folded = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const f = fold(text[i]);
    for (let k = 0; k < f.length; k++) { folded += f[k]; at.push(i); }
  }
  const s = folded.indexOf(q);
  if (s < 0) return null;
  const last = at[s + q.length - 1];
  let end = last + 1;
  while (end < text.length && fold(text[end]) === "") end++;
  return [at[s], end];
}

const DAYS = [vt("Chủ nhật"), vt("thứ Hai"), vt("thứ Ba"), vt("thứ Tư"), vt("thứ Năm"), vt("thứ Sáu"), vt("thứ Bảy")];
/** Nhãn thời điểm cho lịch sử tìm: giờ nếu hôm nay, "hôm qua", thứ trong tuần, rồi ngày/tháng. */
export function histLabel(at: number, now: number): string {
  const a = new Date(at), n = new Date(now);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(n) - day(a)) / 86400000);
  const p2 = (x: number) => String(x).padStart(2, "0");
  if (diff <= 0) return `${p2(a.getHours())}:${p2(a.getMinutes())}`;
  if (diff === 1) return vt("hôm qua");
  if (diff < 7) return DAYS[a.getDay()];
  return `${p2(a.getDate())}/${p2(a.getMonth() + 1)}`;
}

/** Đưa câu vừa tìm lên đầu lịch sử, bỏ trùng, giữ tối đa `max`. */
export function pushHistory(list: Array<{ q: string; at: number }>, q: string, at: number, max = 6): Array<{ q: string; at: number }> {
  const t = q.trim();
  if (!t || t === "?") return list;
  return [{ q: t, at }, ...list.filter((x) => x.q !== t)].slice(0, max);
}
