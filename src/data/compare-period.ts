// #59 (ADR-0012) — So với kỳ trước / cùng kỳ năm trước. THUẦN (không DOM/Obsidian).
// Mốc kỳ tính từ HÔM NAY (giống resolveRelativeDate), kỳ đang dở so CÙNG SỐ NGÀY: 23/11 so với 1–23/10.
// Có bộ lọc khoảng ngày trên Dashboard thì so khoảng đó với khoảng lùi đúng độ dài (hoặc lùi 1 năm).
import type { DataSpec, DateGranularity, DatePeriod, DateRange, FilterClause } from "./source-types";
import type { AggRow } from "./query";
import { dayStamp, parseDayStamp, resolveDateRange } from "./date-range";
import { vt, dayMonth, lang } from "../i18n";

export type CompareMode = "off" | "previous" | "yoy";
export type ComparePeriod = "week" | "month" | "quarter" | "year";
export interface CompareSetting {
  mode: CompareMode;
  period: ComparePeriod;
}
export interface DayWindow {
  from: Date;
  to: Date;
}

export const COMPARE_MODES: CompareMode[] = ["off", "previous", "yoy"];
export const COMPARE_PERIODS: ComparePeriod[] = ["week", "month", "quarter", "year"];
export const COMPARE_MODE_LABEL: Record<CompareMode, string> = { off: vt("Tắt"), previous: vt("Kỳ trước"), yoy: vt("Cùng kỳ năm trước") };
export const COMPARE_PERIOD_LABEL: Record<ComparePeriod, string> = { week: vt("Tuần"), month: vt("Tháng"), quarter: vt("Quý"), year: vt("Năm") };
const OFF: CompareSetting = { mode: "off", period: "month" };

/** Kết quả so sánh adapter đưa vào ngữ cảnh mô hình (cùng cách `baseline`). */
export interface CompareResult {
  /** Cùng spec gộp trên kỳ so; khoá mốc ngày đã dời về trục kỳ này. */
  rows?: AggRow[];
  overall?: AggRow[];
  currentText?: string;
  /** "so với 1–23/10". */
  priorText?: string;
  /** Hướng tốt của Measure (ngưỡng Trạng thái); không khai → trung tính. */
  dir?: "up" | "down";
  /** Có lý do = không so được (Entity không có Field ngày). */
  unavailable?: string;
}

export interface Delta {
  pct: number | null;
  text: string;
  note: string;
  tone?: "ok" | "bad";
}

const isMode = (v: unknown): v is CompareMode => COMPARE_MODES.includes(v as CompareMode);
const isPeriod = (v: unknown): v is ComparePeriod => COMPARE_PERIODS.includes(v as ComparePeriod);
const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12);
const DAY = 86400000;
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY);
const addDays = (d: Date, n: number) => noon(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Đọc cài đặt So sánh của Dashboard từ dữ liệu lưu/nhập (không tin cậy). */
export function readCompare(raw: unknown): CompareSetting | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (!isMode(r.mode)) return undefined;
  return { mode: r.mode, period: isPeriod(r.period) ? r.period : "month" };
}

/** Widget ghi đè (`spec.compare`) thắng; không thì theo Dashboard; không có gì = Tắt. */
export function effectiveCompare(spec: DataSpec, dash: CompareSetting | undefined): CompareSetting {
  if (isMode(spec.compare)) return { mode: spec.compare, period: isPeriod(spec.comparePeriod) ? spec.comparePeriod : dash?.period ?? "month" };
  return dash ?? OFF;
}

/** Kỳ hiện tại: đầu kỳ → hôm nay. */
export function currentWindow(period: DatePeriod, now: Date): DayWindow {
  const r = resolveDateRange({ period, offset: 0 }, now);
  const to = r.to;
  return { from: r.from!, to: noon(to.getFullYear(), to.getMonth(), to.getDate()) };
}

/** Lùi 1 năm; 29/2 → 28/2. */
function minusYear(d: Date): Date {
  const y = d.getFullYear() - 1;
  const last = new Date(y, d.getMonth() + 1, 0).getDate();
  return noon(y, d.getMonth(), Math.min(d.getDate(), last));
}

/** Kỳ so. Có `period` = kỳ theo lịch (cùng số ngày, kẹp cuối kỳ trước); không = khoảng tự do lùi đúng độ dài. */
export function priorWindow(cur: DayWindow, mode: "previous" | "yoy", period?: DatePeriod): DayWindow {
  const n = daysBetween(cur.from, cur.to);
  if (mode === "yoy") {
    // Tuần giữ đúng thứ: lùi 52 tuần.
    if (period === "week") return { from: addDays(cur.from, -364), to: addDays(cur.to, -364) };
    return { from: minusYear(cur.from), to: minusYear(cur.to) };
  }
  if (!period) {
    const to = addDays(cur.from, -1);
    return { from: addDays(to, -n), to };
  }
  const prev = resolveDateRange({ period, offset: -1 }, cur.to);
  const end = addDays(prev.to, 0);
  const to = addDays(prev.from!, n);
  return { from: prev.from!, to: to > end ? end : to };
}

const WEEKDAY = [vt("Chủ Nhật"), vt("thứ Hai"), vt("thứ Ba"), vt("thứ Tư"), vt("thứ Năm"), vt("thứ Sáu"), vt("thứ Bảy")];

/** "1–23/11", "1/7–23/8", "thứ Hai 16/11"; năm khác năm của `now` thì ghi thêm năm. */
export function windowText(w: DayWindow, now: Date): string {
  const { from: a, to: b } = w;
  const dm = (d: Date, year = false) => dayMonth(d, { year, pad: false });
  const other = (d: Date) => d.getFullYear() !== now.getFullYear();
  if (dayStamp(a) === dayStamp(b)) return `${WEEKDAY[a.getDay()]} ${dm(a, other(a))}`;
  if (a.getFullYear() !== b.getFullYear()) return `${dm(a, true)}–${dm(b, true)}`;
  if (a.getMonth() !== b.getMonth()) return `${dm(a)}–${dm(b, other(b))}`;
  return lang() === "en" ? `${dm(a)}–${b.getDate()}${other(b) ? `, ${b.getFullYear()}` : ""}` : `${a.getDate()}–${dm(b, other(b))}`;
}

/** % chênh, 1 chữ số thập phân. Kỳ trước trống hoặc 0 → null ("—", không 0% hay ∞). */
export function pctChange(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (typeof cur !== "number" || typeof prev !== "number" || prev === 0) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
}

/** Số kiểu Anh, bỏ dấu (mũi tên mang dấu). */
export const pctText = (pct: number): string => `${Math.abs(pct)}%`;

export function deltaTone(pct: number, dir: "up" | "down" | undefined): "ok" | "bad" | undefined {
  if (!dir) return undefined;
  return (dir === "up") === (pct >= 0) ? "ok" : "bad";
}

/** Chênh lệch của giá trị `cur` so với số kỳ trước `prev` theo kết quả so sánh. */
export function deltaOf(cur: number | null | undefined, prev: number | null | undefined, cmp: CompareResult): Delta {
  if (cmp.unavailable) return { pct: null, text: vt("So sánh không dùng được"), note: cmp.unavailable };
  const pct = pctChange(cur, prev);
  if (pct === null) return { pct: null, text: "—", note: vt("kỳ trước chưa có dữ liệu") };
  const tone = deltaTone(pct, cmp.dir);
  return { pct, text: pctText(pct), note: cmp.priorText ?? "", ...(tone ? { tone } : {}) };
}

export interface CompareQuery {
  /** Bộ lọc của kỳ hiện tại. */
  current: FilterClause[];
  /** Bộ lọc của kỳ so. */
  prior: FilterClause[];
  currentText: string;
  priorText: string;
  /** Cửa sổ vẽ của kỳ hiện tại khi so theo kỳ (không có bộ lọc khoảng ngày). */
  dateRange?: DateRange;
  /** Số ngày dời mốc kỳ so về trục kỳ này. */
  shiftDays: number;
}

const rangeOf = (w: DayWindow, prop: string): FilterClause[] => [
  { property: prop, op: "gte", value: dayStamp(w.from), range: true },
  { property: prop, op: "lte", value: dayStamp(w.to), range: true },
];

/** Bộ lọc hai kỳ cho adapter. `globals` đã qua effectiveDateFilters; `prop` = Field ngày của Widget. */
export function compareQuery(globals: FilterClause[], cmp: CompareSetting, now: Date, prop: string): CompareQuery {
  const mode = cmp.mode === "yoy" ? "yoy" : "previous";
  const gte = globals.find((c) => c.range && c.op === "gte");
  const lte = globals.find((c) => c.range && c.op === "lte");
  const from = gte && parseDayStamp(String(gte.value));
  const to = lte && parseDayStamp(String(lte.value));
  const fixed = from && to ? { from, to } : undefined;
  const cur = fixed ?? currentWindow(cmp.period, now);
  const prior = priorWindow(cur, mode, fixed ? undefined : cmp.period);
  const rest = globals.filter((c) => !c.range);
  const datedProp = gte?.property ?? prop;
  return {
    current: fixed ? globals : [...rest, ...rangeOf(cur, prop)],
    prior: [...rest, ...rangeOf(prior, fixed ? datedProp : prop)],
    currentText: windowText(cur, now),
    priorText: vt("so với {v0}", { v0: windowText(prior, now) }),
    ...(fixed ? {} : { dateRange: { period: cmp.period, offset: 0 } }),
    shiftDays: daysBetween(prior.from, cur.from),
  };
}

/** Dời khoá mốc ("YYYY-MM-DD" / "YYYY-MM") `days` ngày rồi gộp lại theo `g`; khoá quý/năm giữ nguyên. */
export function shiftKey(key: string, g: DateGranularity, days: number): string {
  // shortcut: mốc quý/năm không dời (so theo kỳ quý/năm vẫn đúng tổng, chỉ chuỗi kỳ trước không thẳng hàng) — dời khi cần.
  if (g === "quarter" || g === "year") return key;
  const d = parseDayStamp(key.length === 7 ? `${key}-01` : key);
  if (!d) return key;
  const out = addDays(d, days);
  if (g === "month") return dayStamp(out).slice(0, 7);
  if (g === "week") return dayStamp(addDays(out, -((out.getDay() + 6) % 7)));
  return dayStamp(out);
}
