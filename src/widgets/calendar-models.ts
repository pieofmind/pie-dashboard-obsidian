// Mô hình thuần của widget Lịch (tháng / tuần / ngày / danh sách): lưới ngày, đọc giờ, gom sự kiện. Test trong Node.
import type { CollectionItem } from "../data/source-types";
import { vt, dayMonth, dayRange, lang } from "../i18n";

export type CalView = "month" | "week" | "day" | "list";
export const CAL_VIEWS: Array<[CalView, string]> = [["month", vt("Tháng")], ["week", vt("Tuần")], ["day", vt("Ngày")], ["list", vt("Danh sách")]];
export const WEEKDAYS = [vt("T2", undefined, "weekday"), vt("T3", undefined, "weekday"), vt("T4", undefined, "weekday"), vt("T5", undefined, "weekday"), vt("T6", undefined, "weekday"), vt("T7", undefined, "weekday"), vt("CN", undefined, "weekday")];
/** Tên thứ đầy đủ cho nhãn ngày (Thứ 2 … Chủ nhật), cùng chỉ số với WEEKDAYS. */
const DAY_NAMES = [vt("Thứ 2"), vt("Thứ 3"), vt("Thứ 4"), vt("Thứ 5"), vt("Thứ 6"), vt("Thứ 7"), vt("Chủ nhật")];
export const LIST_DAYS = 14;

export interface CalEvent { date: string; title: string; start?: number; end?: number; path?: string }

const pad = (n: number) => String(n).padStart(2, "0");
const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (ymd: string, n: number) => { const d = parseYmd(ymd); d.setDate(d.getDate() + n); return toYmd(d); };
/** Thứ trong tuần, Thứ 2 = 0 … CN = 6. */
export const weekdayIdx = (ymd: string) => (parseYmd(ymd).getDay() + 6) % 7;

/** "09:30", "9:05", "9h", "9h30", "2026-11-20T09:30" → số phút từ 0h; không đọc được → undefined. */
export function parseTime(v: unknown): number | undefined {
  if (typeof v !== "string" && typeof v !== "number") return undefined;
  const m = /(?:^|T|\s)(\d{1,2})(?::|h)(\d{2})?/i.exec(String(v).trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  return h < 24 && min < 60 ? h * 60 + min : undefined;
}

/** Bản ghi → sự kiện: ngày lấy từ `dateProp` (hoặc ngày của bản ghi), giờ từ `startProp`/`endProp` hoặc phần giờ trong ngày. */
export function itemsToEvents(items: CollectionItem[], o: { dateProp: string; startProp?: string; endProp?: string }): CalEvent[] {
  const out: CalEvent[] = [];
  for (const it of items) {
    const raw = it.properties[o.dateProp] ?? it.date;
    const s = typeof raw === "string" ? raw : raw instanceof Date ? toYmd(raw) : "";
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) continue;
    const start = parseTime(o.startProp ? it.properties[o.startProp] : undefined) ?? (s.length > 10 ? parseTime(s) : undefined);
    const end = parseTime(o.endProp ? it.properties[o.endProp] : undefined);
    out.push({ date: s.slice(0, 10), title: it.title, start, end: end !== undefined && start !== undefined && end > start ? end : undefined, path: it.path });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1));
}

/** Lưới tháng (Thứ 2 đầu tuần): các tuần phủ trọn tháng chứa `ymd`. */
export function monthGrid(ymd: string): string[][] {
  const first = ymd.slice(0, 8) + "01";
  let cur = addDays(first, -weekdayIdx(first));
  const month = ymd.slice(0, 7);
  const weeks: string[][] = [];
  while (weeks.length < 6) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(cur, i));
    weeks.push(week);
    cur = addDays(cur, 7);
    if (cur.slice(0, 7) !== month) break;
  }
  return weeks;
}

/** 7 ngày của tuần chứa `ymd` (Thứ 2 → CN). */
export const weekOf = (ymd: string) => Array.from({ length: 7 }, (_, i) => addDays(ymd, i - weekdayIdx(ymd)));

/** Bước chuyển khi bấm ‹ › theo từng chế độ. */
export function step(view: CalView, ymd: string, dir: 1 | -1): string {
  if (view === "month") { const d = parseYmd(ymd.slice(0, 8) + "01"); d.setMonth(d.getMonth() + dir); return toYmd(d); }
  return addDays(ymd, dir * (view === "week" ? 7 : view === "day" ? 1 : LIST_DAYS));
}

/** Nhãn khoảng đang xem. */
export function rangeLabel(view: CalView, ymd: string): string {
  if (view === "month") return vt("Tháng {v0}, {v1}", { v0: Number(ymd.slice(5, 7)), v1: ymd.slice(0, 4) });
  if (view === "day") return `${DAY_NAMES[weekdayIdx(ymd)]}, ${dayMonth(ymd, { year: true, pad: false })}`;
  const [a, b] = view === "week" ? [weekOf(ymd)[0], weekOf(ymd)[6]] : [ymd, addDays(ymd, LIST_DAYS - 1)];
  return lang() === "en" ? dayRange(a, b) : `${dayMonth(a, { pad: false })} – ${dayMonth(b, { year: true, pad: false })}`;
}

/** Giờ "9:05" từ số phút. */
export const fmtTime = (min: number) => `${Math.floor(min / 60)}:${pad(min % 60)}`;
