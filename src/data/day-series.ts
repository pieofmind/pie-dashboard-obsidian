// Life tracker — gom bản ghi theo NGÀY cho các widget theo dõi cá nhân (giấc ngủ, nước, thói quen,
// tâm trạng, dòng tiền…). Hợp đồng chung cho MỌI vault: 1 bản ghi = 1 ngày (hoặc 1 giao dịch) có
// property ngày; tên property do widget cấu hình. File THUẦN (không Obsidian/DOM) để test trong Node.

import type { CollectionItem } from "./source-types";
import { readProp } from "./derived-props";
import { toLocalYmd } from "./local-date";

const YMD = /(\d{4})-(\d{2})-(\d{2})/;

/** Ngày `YYYY-MM-DD` của bản ghi: property `dateProp` → `item.date` → ngày trong tên/đường dẫn note (daily note). */
export function itemDay(item: CollectionItem, dateProp = "date"): string | null {
  const candidates = [item.properties?.[dateProp], item.date, item.title, item.path];
  for (const c of candidates) {
    if (c instanceof Date && !Number.isNaN(c.getTime())) return toLocalYmd(c);
    const m = typeof c === "string" ? YMD.exec(c) : null;
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  }
  return null;
}

/** Đọc số từ property: số, chuỗi số ("1,5" → 1.5, "6 ly" → 6). Không đọc được → null. */
export function readNum(item: CollectionItem, prop: string): number | null {
  const v = item.properties ? readProp(item.properties, prop) : undefined;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v !== "string") return null;
  const m = /-?\d+(?:[.,]\d+)?/.exec(v);
  return m ? Number(m[0].replace(",", ".")) : null;
}

/** Thói quen "đã làm": true, số > 0, hoặc chuỗi khẳng định (yes/x/done/✓/có). */
export function readDone(item: CollectionItem, prop: string): boolean {
  const v = item.properties?.[prop];
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v > 0;
  if (typeof v !== "string") return false;
  const t = v.trim().toLowerCase();
  if (!t) return false;
  if (["yes", "y", "x", "done", "true", "✓", "✅", "có", "co", "rồi"].includes(t)) return true; // i18n-ignore: giá trị khớp dữ liệu
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) && n > 0;
}

/** Gom bản ghi theo ngày: nhiều bản ghi cùng ngày giữ cả (caller tự cộng/lấy cuối). */
export function groupByDay(items: CollectionItem[], dateProp = "date"): Map<string, CollectionItem[]> {
  const out = new Map<string, CollectionItem[]>();
  for (const it of items) {
    const day = itemDay(it, dateProp);
    if (!day) continue;
    const list = out.get(day);
    if (list) list.push(it);
    else out.set(day, [it]);
  }
  return out;
}

/** Tổng property số theo ngày (bỏ bản ghi thiếu giá trị). */
export function sumByDay(items: CollectionItem[], prop: string, dateProp = "date"): Map<string, number> {
  const out = new Map<string, number>();
  groupByDay(items, dateProp).forEach((list, day) => {
    const vals = list.map((it) => readNum(it, prop)).filter((v): v is number => v !== null);
    if (vals.length) out.set(day, vals.reduce((a, b) => a + b, 0));
  });
  return out;
}

/** Tập ngày có thói quen `prop` đã làm. */
export function doneDays(items: CollectionItem[], prop: string, dateProp = "date"): Set<string> {
  const out = new Set<string>();
  groupByDay(items, dateProp).forEach((list, day) => {
    if (list.some((it) => readDone(it, prop))) out.add(day);
  });
  return out;
}

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Cộng `n` ngày vào `YYYY-MM-DD` (theo lịch địa phương). */
export function addDays(ymd: string, n: number): string {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + n);
  return toLocalYmd(d);
}

/** 7 ngày Thứ 2 → Chủ nhật của tuần chứa `today`. */
export function weekOf(today: string): string[] {
  const d = parseYmd(today);
  const monday = addDays(today, -((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** `n` ngày liên tiếp kết thúc ở `today` (cũ → mới). */
export function lastDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

/** Chuỗi hiện tại (tính tới hôm nay; hôm nay chưa làm thì tính tới hôm qua) + kỷ lục trong lịch sử. */
export function streakInfo(done: Set<string>, today: string): { current: number; record: number } {
  let cursor = done.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (done.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  let record = 0;
  for (const day of done) {
    if (done.has(addDays(day, -1))) continue; // chỉ đếm từ đầu mỗi chuỗi
    let len = 0;
    let c = day;
    while (done.has(c)) {
      len++;
      c = addDays(c, 1);
    }
    record = Math.max(record, len);
  }
  return { current, record: Math.max(record, current) };
}

/** "23:10" / "6:34" / "23h10" → phút trong ngày. Không hợp lệ → null. */
export function parseHm(v: unknown): number | null {
  const m = typeof v === "string" ? /(\d{1,2})\s*[:hH]\s*(\d{2})/.exec(v) : null;
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Thời lượng ngủ (phút) từ giờ đi ngủ → giờ dậy, qua nửa đêm thì cộng 24h. */
export function sleepMinutes(start: number, end: number): number {
  return end >= start ? end - start : end + 1440 - start;
}

/** Quy điểm tâm trạng thang `scale` (vd 5 hoặc 10) về 5 mức 0..4. */
export function moodLevel(value: number, scale: number): number {
  const s = scale > 1 ? scale : 5;
  const ratio = Math.min(1, Math.max(0, (value - 1) / (s - 1)));
  return Math.min(4, Math.round(ratio * 4));
}

/** "YYYY-MM" của `n` tháng gần nhất tới tháng chứa `today` (cũ → mới). */
export function lastMonths(today: string, n: number): string[] {
  const d = parseYmd(today);
  return Array.from({ length: n }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth() - (n - 1 - i), 1);
    return toLocalYmd(m).slice(0, 7);
  });
}

/**
 * Thu/chi theo tháng. Giao dịch có `amountProp`; bản ghi có giá trị ở `typeProp` thì giá trị nằm trong
 * `incomeValues` là thu, còn lại là chi (lấy trị tuyệt đối); bản ghi không ghi loại thì dương = thu, âm = chi.
 */
export function cashflowByMonth(
  items: CollectionItem[],
  months: string[],
  opts: { amountProp: string; typeProp?: string; incomeValues: string[]; dateProp?: string }
): { month: string; income: number; expense: number }[] {
  const income = new Map<string, number>();
  const expense = new Map<string, number>();
  const incomeSet = new Set(opts.incomeValues.map((v) => v.trim().toLowerCase()).filter(Boolean));
  for (const it of items) {
    const day = itemDay(it, opts.dateProp);
    const amount = readNum(it, opts.amountProp);
    if (!day || amount === null) continue;
    const month = day.slice(0, 7);
    // Có loại thu/chi trên bản ghi thì theo loại; bản ghi không ghi loại thì theo dấu số tiền.
    const t = opts.typeProp ? `${(it.properties?.[opts.typeProp] ?? "") as string}`.trim().toLowerCase() : "";
    const isIncome = t ? incomeSet.has(t) : amount >= 0;
    const target = isIncome ? income : expense;
    target.set(month, (target.get(month) ?? 0) + Math.abs(amount));
  }
  return months.map((month) => ({ month, income: income.get(month) ?? 0, expense: expense.get(month) ?? 0 }));
}
