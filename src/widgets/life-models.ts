// Life tracker — model hiển thị cho 10 widget số liệu (Personal Life). Mỗi `xxxModel()` biến bản ghi
// vault thành đúng hình dữ liệu renderer cần; `SAMPLE_*` là số của prototype (hiện khi CHƯA gắn nguồn).
// Một renderer cho cả hai ⇒ giao diện y hệt prototype dù là mẫu hay dữ liệu thật. File THUẦN.

import type { CollectionItem } from "../data/source-types";
import {
  addDays,
  cashflowByMonth,
  doneDays,
  groupByDay,
  lastDays,
  lastMonths,
  moodLevel,
  parseHm,
  readNum,
  sleepMinutes,
  streakInfo,
  sumByDay,
  weekOf,
} from "../data/day-series";
import { itemDay, readDone } from "../data/day-series";
import { formatCompact, formatEn } from "../data/format-number";
import { str as toText } from "../data/json-read";
import { vt, monthShort, weekdayShort } from "../i18n";

/** Như `String(v ?? "")` cho giá trị property: mảng nối phẩy, object ra "". */
const propStr = (v: unknown): string => (Array.isArray(v) ? v.join(",") : toText(v));

/** "prop:Nhãn, prop2:Nhãn 2" → [{prop, label}] (thiếu nhãn thì dùng tên property). */
export { parsePropLabels } from "../data/life-data-spec";

/* ---------- Giấc ngủ ---------- */
export type SleepStage = "awake" | "rem" | "light" | "deep";
export interface SleepModel {
  minutes: number;
  range: string;
  /** Khối theo thứ tự thời gian (prototype) hoặc theo tỉ lệ pha (khi chỉ có tổng phút mỗi pha). */
  blocks: { stage: SleepStage; minutes: number }[];
  /** Tỉ lệ từng pha cho chú thích; rỗng = không có dữ liệu pha. */
  share: { stage: SleepStage; ratio: number }[];
  quality: "good" | "ok" | "low";
}
export const SAMPLE_SLEEP: SleepModel = {
  minutes: 444,
  range: "23:10 → 06:34",
  blocks: ([["light", 18], ["deep", 26], ["light", 14], ["rem", 20], ["light", 22], ["deep", 16], ["rem", 24], ["awake", 6], ["light", 30], ["rem", 24]] as [SleepStage, number][]).map(([stage, minutes]) => ({ stage, minutes })),
  share: [
    { stage: "awake", ratio: 0.06 },
    { stage: "rem", ratio: 0.22 },
    { stage: "light", ratio: 0.46 },
    { stage: "deep", ratio: 0.26 },
  ],
  quality: "good",
};
const STAGE_ALIASES: Record<string, SleepStage> = { awake: "awake", wake: "awake", thuc: "awake", rem: "rem", light: "light", core: "light", nong: "light", deep: "deep", sau: "deep" };

/** Đêm gần nhất (lùi tối đa 7 ngày) có giờ ngủ + giờ dậy. */
export function sleepModel(
  items: CollectionItem[],
  today: string,
  o: { dateProp: string; startProp: string; endProp: string; stageProps: Record<SleepStage, string>; seqProp: string; goalHours: number }
): SleepModel | null {
  const byDay = groupByDay(items, o.dateProp);
  for (let back = 0; back < 7; back++) {
    for (const it of byDay.get(addDays(today, -back)) ?? []) {
      const start = parseHm(it.properties?.[o.startProp]);
      const end = parseHm(it.properties?.[o.endProp]);
      if (start === null || end === null) continue;
      const minutes = sleepMinutes(start, end);
      const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      const seqRaw = it.properties?.[o.seqProp];
      const seq = typeof seqRaw === "string"
        ? seqRaw.split(",").map((part) => {
            const m = /([a-zA-Zàáạâầấậăằắặèéẹêềếệìíịòóọôồốộơờớợùúụưừứựỳýỵđ]+)\s*[: ]\s*(\d+)/i.exec(part.trim());
            const key = m ? m[1].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace("đ", "d") : ""; // i18n-ignore: chuẩn hoá khoá
            return m && STAGE_ALIASES[key] ? { stage: STAGE_ALIASES[key], minutes: Number(m[2]) } : null;
          }).filter((x): x is { stage: SleepStage; minutes: number } => !!x && x.minutes > 0)
        : [];
      const totals = (["awake", "rem", "light", "deep"] as SleepStage[]).map((stage) => ({
        stage,
        minutes: seq.length ? seq.filter((s) => s.stage === stage).reduce((a, s) => a + s.minutes, 0) : readNum(it, o.stageProps[stage]) ?? 0,
      }));
      const stageSum = totals.reduce((a, t) => a + t.minutes, 0);
      const blocks = seq.length
        ? seq
        : stageSum > 0
          ? (["light", "deep", "rem", "awake"] as SleepStage[]).map((stage) => ({ stage, minutes: totals.find((t) => t.stage === stage)!.minutes })).filter((b) => b.minutes > 0)
          : [{ stage: "light" as SleepStage, minutes }];
      const goal = o.goalHours * 60;
      return {
        minutes,
        range: `${fmt(start)} → ${fmt(end)}`,
        blocks,
        share: stageSum > 0 ? totals.map((t) => ({ stage: t.stage, ratio: t.minutes / stageSum })) : [],
        quality: minutes >= goal ? "good" : minutes >= goal - 60 ? "ok" : "low",
      };
    }
  }
  return null;
}

/* ---------- Uống nước ---------- */
export interface WaterModel { done: number; goal: number; mlPerGlass: number }
export const SAMPLE_WATER: WaterModel = { done: 6, goal: 8, mlPerGlass: 250 };
export function waterModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string; goal: number; mlPerGlass: number }): WaterModel {
  return { done: Math.max(0, Math.round(sumByDay(items, o.prop, o.dateProp).get(today) ?? 0)), goal: o.goal, mlPerGlass: o.mlPerGlass };
}

/* ---------- Tập luyện ---------- */
export interface WorkoutModel { days: { label: string; minutes: number }[]; target: number }
export const SAMPLE_WORKOUT: WorkoutModel = { days: [[weekdayShort(0), 45], [weekdayShort(1), 0], [weekdayShort(2), 60], [weekdayShort(3), 30], [weekdayShort(4), 52], [weekdayShort(5), 75], [weekdayShort(6), 20]].map(([label, minutes]) => ({ label: String(label), minutes: Number(minutes) })), target: 30 };
const WEEK_LABELS = [0, 1, 2, 3, 4, 5, 6].map(weekdayShort);
export function workoutModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string; target: number }): WorkoutModel {
  const sums = sumByDay(items, o.prop, o.dateProp);
  return { days: weekOf(today).map((day, i) => ({ label: WEEK_LABELS[i], minutes: Math.max(0, sums.get(day) ?? 0) })), target: o.target };
}

/* ---------- Tập trung (wFocus) ---------- */
export interface FocusModel { minutes: number; done: number; goal: number }
export const SAMPLE_FOCUS: FocusModel = { minutes: 125, done: 5, goal: 8 };
export function focusModel(items: CollectionItem[], today: string, o: { dateProp: string; minutesProp: string; sessionsProp: string; goal: number }): FocusModel {
  return {
    minutes: Math.max(0, Math.round(sumByDay(items, o.minutesProp, o.dateProp).get(today) ?? 0)),
    done: Math.max(0, Math.round(sumByDay(items, o.sessionsProp, o.dateProp).get(today) ?? 0)),
    goal: o.goal,
  };
}
/** 125 → "2g05" như prototype (dưới 1 giờ: "45p"). */
export function fmtFocus(min: number): string {
  return min >= 60 ? `${Math.floor(min / 60)}g${String(min % 60).padStart(2, "0")}` : `${min}p`;
}

/* ---------- Habit grid ---------- */
export interface HabitGridModel { rows: { label: string; done: boolean[] }[] }
export const SAMPLE_HABITS: HabitGridModel = {
  rows: ([[vt("Thiền"), [1, 1, 1, 0, 1, 1, 1]], [vt("Đọc sách"), [1, 0, 1, 1, 1, 0, 1]], [vt("Tập thể dục"), [1, 1, 0, 1, 1, 1, 0]], [vt("Không đường"), [0, 1, 1, 1, 0, 1, 1]], [vt("Ngủ sớm"), [1, 1, 1, 1, 0, 0, 1]]] as [string, number[]][]).map(([label, d]) => ({ label, done: d.map(Boolean) })),
};
export function habitGridModel(items: CollectionItem[], today: string, o: { dateProp: string; habits: { prop: string; label: string }[] }): HabitGridModel {
  const week = weekOf(today);
  return { rows: o.habits.map((hb) => { const done = doneDays(items, hb.prop, o.dateProp); return { label: hb.label, done: week.map((d) => done.has(d)) }; }) };
}

/* ---------- Streak ---------- */
export interface StreakModel { current: number; record: number; last28: boolean[] }
export const SAMPLE_STREAK: StreakModel = { current: 27, record: 41, last28: Array.from({ length: 28 }, (_, i) => i >= 1) };
export function streakModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string }): StreakModel {
  const done = doneDays(items, o.prop, o.dateProp);
  const s = streakInfo(done, today);
  return { ...s, last28: lastDays(today, 28).map((d) => done.has(d)) };
}

/* ---------- Heatmap 17 tuần ---------- */
export interface HeatModel {
  /** weeks[w][d] — d = 0 (CN) … 6 (T7) như lịch GitHub/prototype; giá trị 0..1, null = ngày tương lai. */
  weeks: (number | null)[][];
  months: { week: number; label: string }[];
}
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}
export const SAMPLE_HEAT: HeatModel = (() => {
  const rand = seeded(42);
  const weeks = Array.from({ length: 17 }, () => Array.from({ length: 7 }, () => Math.pow(rand(), 1.6)));
  return { weeks, months: ["Th1", "Th2", "Th3", "Th4"].map((label, i) => ({ week: i * 4.2, label })) };
})();
export function heatModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string; weeks: number }): HeatModel {
  const values = new Map<string, number>();
  if (o.prop) {
    sumByDay(items, o.prop, o.dateProp).forEach((v, d) => values.set(d, Math.max(0, v)));
    doneDays(items, o.prop, o.dateProp).forEach((d) => values.set(d, Math.max(values.get(d) ?? 0, 1)));
  } else {
    groupByDay(items, o.dateProp).forEach((list, d) => values.set(d, list.length));
  }
  const max = Math.max(1, ...values.values());
  const [y, m, d] = today.split("-").map(Number);
  const firstSunday = addDays(today, -new Date(y, m - 1, d).getDay() - (o.weeks - 1) * 7);
  const weeks: (number | null)[][] = [];
  const months: { week: number; label: string }[] = [];
  let lastMonth = "";
  for (let w = 0; w < o.weeks; w++) {
    const col: (number | null)[] = [];
    for (let k = 0; k < 7; k++) {
      const day = addDays(firstSunday, w * 7 + k);
      col.push(day > today ? null : (values.get(day) ?? 0) / max);
      const month = day.slice(5, 7);
      if (k === 0 && month !== lastMonth) {
        months.push({ week: w, label: vt("Th{n}", { n: Number(month) }) });
        lastMonth = month;
      }
    }
    weeks.push(col);
  }
  return { weeks, months };
}

/* ---------- Tâm trạng ---------- */
export interface MoodWeekModel { days: { label: string; level: number | null }[]; average: number | null }
export const SAMPLE_MOOD_WEEK: MoodWeekModel = { days: [[weekdayShort(0), 3], [weekdayShort(1), 4], [weekdayShort(2), 1], [weekdayShort(3), 2], [weekdayShort(4), 3], [weekdayShort(5), 4], [weekdayShort(6), 2]].map(([label, level]) => ({ label: String(label), level: Number(level) })), average: 3.7 };
/** Điểm tâm trạng mỗi ngày (trung bình nếu nhiều bản ghi). */
function moodByDay(items: CollectionItem[], o: { dateProp: string; prop: string }): Map<string, number> {
  const out = new Map<string, number>();
  groupByDay(items, o.dateProp).forEach((list, day) => {
    const vals = list.map((it) => readNum(it, o.prop)).filter((v): v is number => v !== null);
    if (vals.length) out.set(day, vals.reduce((a, b) => a + b, 0) / vals.length);
  });
  return out;
}
export function moodWeekModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string; scale: number }): MoodWeekModel {
  const moods = moodByDay(items, o);
  const week = weekOf(today);
  const vals = week.map((d) => moods.get(d)).filter((v): v is number => v !== undefined);
  return {
    days: week.map((d, i) => ({ label: WEEK_LABELS[i], level: moods.has(d) ? moodLevel(moods.get(d)!, o.scale) : null })),
    average: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
  };
}
export interface MoodMonthModel { offset: number; days: (number | null)[] }
export const SAMPLE_MOOD_MONTH: MoodMonthModel = (() => {
  const rand = seeded(88);
  return { offset: 0, days: Array.from({ length: 31 }, () => Math.floor(Math.pow(rand(), 0.8) * 5)) };
})();
export function moodMonthModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string; scale: number }): MoodMonthModel {
  const moods = moodByDay(items, o);
  const [y, m] = today.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7; // cột T2 đầu tiên
  const days = Array.from({ length: count }, (_, i) => {
    const day = `${today.slice(0, 8)}${String(i + 1).padStart(2, "0")}`;
    return moods.has(day) ? moodLevel(moods.get(day)!, o.scale) : null;
  });
  return { offset, days };
}

/* ---------- Dòng tiền ---------- */
export interface CashflowModel { months: { label: string; income: number; expense: number }[] }
export const SAMPLE_CASHFLOW: CashflowModel = { months: [monthShort(5), monthShort(6), monthShort(7), monthShort(8), monthShort(9)].map((label, i) => ({ label, income: [18, 19, 17, 20, 21][i] * 1e6, expense: [13, 15, 12, 14, 13][i] * 1e6 })) };
export function cashflowModel(items: CollectionItem[], today: string, o: { dateProp: string; amountProp: string; typeProp: string; incomeValues: string[] }): CashflowModel {
  const rows = cashflowByMonth(items, lastMonths(today, 5), { amountProp: o.amountProp, typeProp: o.typeProp || undefined, incomeValues: o.incomeValues, dateProp: o.dateProp });
  return { months: rows.map((r) => ({ label: monthShort(Number(r.month.slice(5))), income: r.income, expense: r.expense })) };
}
/** ₫ gọn: 21000000 → "₫21M", 450000 → "₫450K". */
export function fmtVnd(v: number): string {
  return `${v < 0 ? "-" : ""}₫${formatCompact(Math.abs(v))}`;
}

/* ---------- Học ngoại ngữ ---------- */
export interface LangModel { xp: number; streak: number; week: boolean[]; level: number; levelXp: number; xpPerLevel: number }
export const SAMPLE_LANG: LangModel = { xp: 1240, streak: 6, week: [true, true, true, true, true, false, true], level: 8, levelXp: 740, xpPerLevel: 1000 };
export function langModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string; xpPerLevel: number }): LangModel {
  const sums = sumByDay(items, o.prop, o.dateProp);
  const xp = Math.round([...sums.values()].reduce((a, b) => a + Math.max(0, b), 0));
  const active = new Set([...sums].filter(([, v]) => v > 0).map(([d]) => d));
  const per = o.xpPerLevel > 0 ? o.xpPerLevel : 1000;
  return { xp, streak: streakInfo(active, today).current, week: weekOf(today).map((d) => active.has(d)), level: Math.floor(xp / per) + 1, levelXp: xp % per, xpPerLevel: per };
}
/** 1240 → "1,240". */
export function fmtThousands(n: number): string {
  return formatEn(n, 0, 0);
}

/* ---------- Screen time ---------- */
export interface ScreenModel { rows: { label: string; minutes: number }[]; delta: number | null }
export const SAMPLE_SCREEN: ScreenModel = { rows: [[vt("Mạng xã hội"), 148], [vt("Công việc"), 92], [vt("Giải trí"), 64], [vt("Đọc & học"), 38], [vt("Khác"), 26]].map(([label, minutes]) => ({ label: String(label), minutes: Number(minutes) })), delta: -12 };
/** Trung bình phút/ngày mỗi nhóm trong 7 ngày gần nhất (ngày có ghi), so với 7 ngày trước đó. */
export function screenModel(items: CollectionItem[], today: string, o: { dateProp: string; categories: { prop: string; label: string }[] }): ScreenModel {
  const avg = (days: string[]) =>
    o.categories.map((cat) => {
      const sums = sumByDay(items, cat.prop, o.dateProp);
      const vals = days.map((d) => sums.get(d)).filter((v): v is number => v !== undefined);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    });
  const cur = avg(lastDays(today, 7));
  const prev = avg(lastDays(addDays(today, -7), 7));
  const curTotal = cur.reduce((a, b) => a + b, 0);
  const prevTotal = prev.reduce((a, b) => a + b, 0);
  return {
    rows: o.categories.map((cat, i) => ({ label: cat.label, minutes: Math.round(cur[i]) })),
    delta: prevTotal > 0 ? Math.round(((curTotal - prevTotal) / prevTotal) * 100) : null,
  };
}

/* ============ Đợt 2: 10 widget còn lại của gallery Personal Life ============ */

/** Chuỗi (ngày tăng dần) các giá trị số của property — mỗi ngày lấy bản ghi cuối. */
function seriesByDay(items: CollectionItem[], prop: string, dateProp: string): { day: string; value: number }[] {
  const byDay = new Map<string, number>();
  for (const it of items) {
    const day = itemDay(it, dateProp);
    const v = readNum(it, prop);
    if (day && v !== null) byDay.set(day, v);
  }
  return [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, value]) => ({ day, value }));
}

/** Tiền gọn KHÔNG ký hiệu ₫: 6500000 → "6.5M", 420000 → "420K", 42000000 → "42M". */
export function fmtTr(v: number): string {
  return formatCompact(v);
}

/* ---------- Nhịp tim ---------- */
export interface HeartModel { rest: number; delta: number | null; spark: number[]; zones: { label: string; minutes: number }[] }
export const SAMPLE_HEART: HeartModel = {
  rest: 55,
  delta: -3,
  spark: [62, 60, 58, 61, 59, 57, 56, 58, 55, 54, 56, 55],
  zones: [[vt("Nghỉ"), 52], [vt("Nhẹ"), 68], ["Cardio", 34], [vt("Đỉnh"), 12]].map(([label, minutes]) => ({ label: String(label), minutes: Number(minutes) })),
};
/** Nhịp nghỉ ngày mới nhất, so với trung bình 7 ngày trước đó; spark 12 lần đo gần nhất; vùng nhịp của ngày mới nhất. */
export function heartModel(items: CollectionItem[], o: { dateProp: string; restProp: string; zones: { prop: string; label: string }[] }): HeartModel | null {
  const series = seriesByDay(items, o.restProp, o.dateProp);
  const last = series[series.length - 1];
  if (!last) return null;
  const prev = series.filter((p) => p.day < last.day && p.day >= addDays(last.day, -7)).map((p) => p.value);
  const avgPrev = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : null;
  const dayItems = items.filter((it) => itemDay(it, o.dateProp) === last.day);
  return {
    rest: Math.round(last.value),
    delta: avgPrev === null ? null : Math.round(last.value - avgPrev),
    spark: series.slice(-12).map((p) => p.value),
    zones: o.zones.map((z) => ({ label: z.label, minutes: Math.round(dayItems.reduce((a, it) => a + (readNum(it, z.prop) ?? 0), 0)) })),
  };
}

/* ---------- Số bước ---------- */
export interface StepsModel { today: number; goal: number; week: { label: string; steps: number }[] }
export const SAMPLE_STEPS: StepsModel = { today: 8240, goal: 10000, week: [[weekdayShort(0), 9200], [weekdayShort(1), 11400], [weekdayShort(2), 7600], [weekdayShort(3), 10800], [weekdayShort(4), 8240], [weekdayShort(5), 5400], [weekdayShort(6), 12100]].map(([label, steps]) => ({ label: String(label), steps: Number(steps) })) };
const WD = [0, 1, 2, 3, 4, 5, 6].map(weekdayShort);
export function stepsModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string; goal: number }): StepsModel {
  const sums = sumByDay(items, o.prop, o.dateProp);
  return { today: sums.get(today) ?? 0, goal: o.goal, week: weekOf(today).map((d, i) => ({ label: WD[i], steps: sums.get(d) ?? 0 })) };
}

/* ---------- Cân nặng ---------- */
export interface WeightModel { values: number[]; goal: number }
export const SAMPLE_WEIGHT: WeightModel = { values: [72.4, 72.1, 71.8, 71.9, 71.4, 71.0, 70.7, 70.5, 70.2, 69.9], goal: 68 };
/** 10 lần cân gần nhất (mỗi ngày 1 số). */
export function weightModel(items: CollectionItem[], o: { dateProp: string; prop: string; goal: number }): WeightModel {
  const vals = seriesByDay(items, o.prop, o.dateProp).slice(-10).map((p) => p.value);
  if (vals.length === 1) return { values: [vals[0], vals[0]], goal: o.goal };
  return { values: vals, goal: o.goal };
}

/* ---------- Ngân sách ---------- */
export interface BudgetModel { rows: { label: string; spent: number; limit: number }[] }
export const SAMPLE_BUDGET: BudgetModel = { rows: [[vt("Ăn uống"), 2800, 3000], [vt("Đi lại"), 1200, 1000], [vt("Giải trí"), 900, 800], [vt("Mua sắm"), 1600, 1500], [vt("Hóa đơn"), 2100, 2100]].map(([label, spent, limit]) => ({ label: String(label), spent: Number(spent) * 1000, limit: Number(limit) * 1000 })) };
/** "Ăn uống: 3tr, Đi lại: 1000000" → [{label, limit}]. Hiểu hậu tố tr/k/N. */
export function parseBudgets(v: unknown): { label: string; limit: number }[] {
  if (typeof v !== "string") return [];
  return v.split(/[,\n]/).map((part) => {
    const m = /^(.+?)\s*[:=]\s*([\d.,]+)\s*(tr|triệu|k|n|nghìn)?\s*$/i.exec(part.trim());
    if (!m) return null;
    const n = Number(m[2].replace(/[.,](?=\d{3}\b)/g, "").replace(",", "."));
    const unit = (m[3] || "").toLowerCase();
    const mult = unit.startsWith("tr") ? 1e6 : unit ? 1e3 : 1;
    return Number.isFinite(n) ? { label: m[1].trim(), limit: n * mult } : null;
  }).filter((x): x is { label: string; limit: number } => !!x);
}
/** Chi tháng này theo danh mục (giao dịch chi: theo loại, hoặc số âm khi không ghi loại). */
export function budgetModel(items: CollectionItem[], today: string, o: { dateProp: string; amountProp: string; categoryProp: string; typeProp: string; incomeValues: string[]; budgets: { label: string; limit: number }[] }): BudgetModel {
  const month = today.slice(0, 7);
  const incomeSet = new Set(o.incomeValues.map((v) => v.trim().toLowerCase()));
  const spent = new Map<string, number>();
  for (const it of items) {
    const day = itemDay(it, o.dateProp);
    const amount = readNum(it, o.amountProp);
    if (!day || day.slice(0, 7) !== month || amount === null) continue;
    const t = propStr(it.properties?.[o.typeProp]).trim().toLowerCase();
    if (t ? incomeSet.has(t) : amount >= 0) continue;
    const cat = propStr(it.properties?.[o.categoryProp]).trim().toLowerCase();
    spent.set(cat, (spent.get(cat) ?? 0) + Math.abs(amount));
  }
  return { rows: o.budgets.map((b) => ({ label: b.label, limit: b.limit, spent: spent.get(b.label.toLowerCase()) ?? 0 })) };
}

/* ---------- Mục tiêu tiết kiệm ---------- */
export interface SavingsModel { goals: { label: string; target: number; saved: number }[] }
export const SAMPLE_SAVINGS: SavingsModel = { goals: [[vt("Du lịch Nhật"), 68, 42], [vt("Quỹ khẩn cấp"), 150, 120], [vt("Laptop mới"), 40, 40]].map(([label, target, saved]) => ({ label: String(label), target: Number(target) * 1e6, saved: Number(saved) * 1e6 })) };
/** Mỗi bản ghi = 1 mục tiêu (tên note) có số đích + số đã để dành. */
export function savingsModel(items: CollectionItem[], o: { targetProp: string; savedProp: string }): SavingsModel {
  return {
    goals: items
      .map((it) => ({ label: it.title, target: readNum(it, o.targetProp) ?? 0, saved: readNum(it, o.savedProp) ?? 0 }))
      .filter((g) => g.target > 0),
  };
}

/* ---------- Tài sản ròng ---------- */
export interface NetWorthModel { values: number[]; labels: string[] }
export const SAMPLE_NETWORTH: NetWorthModel = { values: [210, 218, 225, 222, 234, 240, 238, 252, 265, 278].map((v) => v * 1e6), labels: [monthShort(1), monthShort(2), monthShort(3), monthShort(4), monthShort(5), monthShort(6), monthShort(7), monthShort(8), monthShort(9), monthShort(10)] };
/** Giá trị cuối mỗi tháng (10 tháng gần nhất, tháng chưa ghi thì giữ số tháng trước). */
export function netWorthModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string }): NetWorthModel {
  const series = seriesByDay(items, o.prop, o.dateProp);
  const months = lastMonths(today, 10);
  let carry: number | null = null;
  const values: (number | null)[] = months.map((m) => {
    for (const p of series) if (p.day.slice(0, 7) <= m) carry = p.value;
    return carry;
  });
  const first = values.findIndex((v) => v !== null);
  if (first < 0) return { values: [], labels: [] };
  return { values: values.slice(first) as number[], labels: months.slice(first).map((m) => monthShort(Number(m.slice(5)))) };
}

/* ---------- Hóa đơn ---------- */
export interface BillsModel { bills: { label: string; amount: number; daysLeft: number }[] }
export const SAMPLE_BILLS: BillsModel = { bills: [[vt("Tiền thuê nhà"), 6.5e6, 2], ["Internet + TV", 420e3, 5], [vt("Điện nước"), 850e3, 9], ["Netflix", 260e3, 12], [vt("Bảo hiểm"), 1.2e6, 18]].map(([label, amount, daysLeft]) => ({ label: String(label), amount: Number(amount), daysLeft: Number(daysLeft) })) };
/** Hóa đơn chưa trả, gồm cả đã quá hạn (daysLeft âm), hạn sớm nhất trước (tối đa 5). */
export function billsModel(items: CollectionItem[], today: string, o: { dueProp: string; amountProp: string; paidProp: string }): BillsModel {
  const dayNum = (ymd: string) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / 864e5;
  return {
    bills: items
      .filter((it) => !readDone(it, o.paidProp))
      .map((it) => ({ it, due: itemDay(it, o.dueProp) }))
      .filter((x): x is { it: CollectionItem; due: string } => !!x.due)
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, 5)
      .map(({ it, due }) => ({ label: it.title, amount: readNum(it, o.amountProp) ?? 0, daysLeft: dayNum(due) - dayNum(today) })),
  };
}

/* ---------- Đang đọc ---------- */
export interface ReadingModel { stat1: { label: string; value: number }; finished: number; yearGoal: number; books: { label: string; percent: number }[] }
export const SAMPLE_READING: ReadingModel = { stat1: { label: vt("Trang tuần này"), value: 312 }, finished: 14, yearGoal: 24, books: [["Atomic Habits", 78], ["Deep Work", 45], ["Sapiens", 22]].map(([label, percent]) => ({ label: String(label), percent: Number(percent) })) };
/** Mỗi bản ghi = 1 cuốn: % đọc (hoặc trang hiện tại / tổng trang) + ngày đọc xong. */
export function readingModel(items: CollectionItem[], today: string, o: { progressProp: string; pageProp: string; pagesProp: string; finishedProp: string; yearGoal: number }): ReadingModel {
  const pct = (it: CollectionItem): number | null => {
    const p = readNum(it, o.progressProp);
    if (p !== null) return p <= 1 && p > 0 && !String(it.properties?.[o.progressProp]).includes("%") ? p * 100 : p;
    const cur = readNum(it, o.pageProp);
    const tot = readNum(it, o.pagesProp);
    return cur !== null && tot ? (cur / tot) * 100 : null;
  };
  const year = today.slice(0, 4);
  const finished = items.filter((it) => (itemDay(it, o.finishedProp) ?? "").slice(0, 4) === year && it.properties?.[o.finishedProp] != null).length;
  const reading = items
    .map((it) => ({ label: it.title, percent: Math.round(pct(it) ?? -1) }))
    .filter((b) => b.percent > 0 && b.percent < 100)
    .sort((a, b) => b.percent - a.percent);
  return { stat1: { label: vt("Đang đọc"), value: reading.length }, finished, yearGoal: o.yearGoal, books: reading.slice(0, 3) };
}

/* ---------- Nhật ký biết ơn ---------- */
export interface GratitudeModel { streak: number; entries: { when: string; text: string }[] }
export const SAMPLE_GRATITUDE: GratitudeModel = { streak: 32, entries: [[vt("Hôm nay"), vt("Biết ơn buổi cà phê sáng cùng gia đình")], [vt("Hôm qua"), vt("Hoàn thành dự án đúng hạn")], [vt("2 ngày trước"), vt("Đi bộ dưới nắng chiều rất dễ chịu")]].map(([when, text]) => ({ when, text })) };
export function gratitudeModel(items: CollectionItem[], today: string, o: { dateProp: string; prop: string }): GratitudeModel {
  const byDay = new Map<string, string>();
  for (const it of items) {
    const day = itemDay(it, o.dateProp);
    const raw = it.properties?.[o.prop];
    const text = Array.isArray(raw) ? raw.filter(Boolean).join(" · ") : typeof raw === "string" ? raw.trim() : "";
    if (day && text) byDay.set(day, text);
  }
  const when = (d: string) => (d === today ? vt("Hôm nay") : d === addDays(today, -1) ? vt("Hôm qua") : vt("{v0} ngày trước", { v0: Math.round((Date.parse(today) - Date.parse(d)) / 864e5) }));
  const days = [...byDay.keys()].filter((d) => d <= today).sort().reverse();
  return { streak: streakInfo(new Set(byDay.keys()), today).current, entries: days.slice(0, 3).map((d) => ({ when: when(d), text: byDay.get(d)! })) };
}

/* ---------- Năng lượng trong ngày ---------- */
/** 12 điểm từ 6h, mỗi điểm cách 2/1.55 giờ (đúng trục 6h…20h của prototype). */
export const ENERGY_STEP_H = 2 / 1.55;
export interface EnergyModel { values: (number | null)[] }
export const SAMPLE_ENERGY: EnergyModel = { values: [2, 3, 4, 5, 4, 3, 2, 3, 4, 4, 3, 2] };
/** Trung bình mức năng lượng (thang `scale` quy về 0–5) theo giờ ghi, 14 ngày gần nhất. Giờ lấy từ `timeProp` hoặc phần giờ của ngày. */
export function energyModel(items: CollectionItem[], today: string, o: { dateProp: string; timeProp: string; prop: string; scale: number }): EnergyModel {
  const from = addDays(today, -13);
  const sum = new Array(12).fill(0);
  const cnt = new Array(12).fill(0);
  for (const it of items) {
    const day = itemDay(it, o.dateProp);
    const v = readNum(it, o.prop);
    if (!day || day < from || day > today || v === null) continue;
    const t = parseHm(it.properties?.[o.timeProp]) ?? parseHm(propStr(it.properties?.[o.dateProp]).replace(/^\d{4}-\d{2}-\d{2}[T ]?/, ""));
    if (t === null) continue;
    const idx = Math.round((t / 60 - 6) / ENERGY_STEP_H);
    if (idx < 0 || idx > 11) continue;
    sum[idx] += o.scale > 0 && o.scale !== 5 ? (v / o.scale) * 5 : v;
    cnt[idx]++;
  }
  return { values: sum.map((s, i) => (cnt[i] ? Math.round((s / cnt[i]) * 10) / 10 : null)) };
}
/** "12h" từ chỉ số điểm. */
export function energyHour(i: number): string {
  return `${Math.round(6 + i * ENERGY_STEP_H)}h`;
}
/** Buổi trong ngày theo giờ. */
export function dayPart(hour: number): string {
  return hour < 11 ? vt("buổi sáng") : hour < 14 ? vt("buổi trưa") : hour < 18 ? vt("buổi chiều") : vt("buổi tối");
}

export const HEAT = { gap: 3, labelW: 24, monthH: 16, legendH: 24, minCell: 3, maxCell: 40, maxAutoWeeks: 104 };
/** Cỡ ô + số tuần để lấp kín khung W×H. `fixed` = số tuần người dùng đặt (ô co cho vừa); không đặt → ô theo chiều cao,
 *  số tuần lấp bề ngang (tối đa 104). Thẻ thấp thì bỏ dần chú thích rồi hàng tên tháng để 7 hàng ô vẫn vừa. */
export function heatFit(W: number, H: number, fixed: number | null): { cell: number; weeks: number; legend: boolean; months: boolean } {
  const { gap, labelW, monthH, legendH, minCell, maxCell, maxAutoWeeks } = HEAT;
  const rows = (top: number) => Math.floor((H - top) / 7 - gap);
  const legend = rows(monthH + legendH) >= 10;
  const months = legend || rows(monthH) >= 6;
  const byH = rows((months ? monthH : 0) + (legend ? legendH : 0));
  const colW = (n: number) => Math.floor((W - labelW) / n - gap);
  if (fixed) return { cell: Math.max(minCell, Math.min(byH, colW(fixed), maxCell)), weeks: fixed, legend, months };
  const cell = Math.max(minCell, Math.min(byH, maxCell));
  const weeks = Math.min(maxAutoWeeks, Math.max(4, Math.floor((W - labelW + gap) / (cell + gap))));
  // Chạm trần số tuần ở thẻ rất rộng: không nới ô theo bề ngang quá chiều cao.
  return { cell: Math.max(minCell, Math.min(colW(weeks), cell)), weeks, legend, months };
}
