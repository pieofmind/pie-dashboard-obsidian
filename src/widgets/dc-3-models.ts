// Data & Charts — nhóm 3 (thẻ 17–24): model hiển thị THUẦN (không Obsidian/DOM) để test trong Node.
// SAMPLE_* = số của prototype (hiện khi CHƯA gắn nguồn); xxxModel() biến bản ghi vault thành đúng
// hình dữ liệu renderer cần. Hợp đồng chung: 1 note = 1 bản ghi, tên property do widget cấu hình.

import type { CollectionItem } from "../data/source-types";
import { readNum, sumByDay, weekOf } from "../data/day-series";
import { str as toText } from "../data/json-read";
import { vt, weekdayShort } from "../i18n";

/** Nhãn bản ghi: property `labelProp` (rỗng/"title" → tên note). */
function label(it: CollectionItem, labelProp: string): string {
  if (!labelProp || labelProp === "title") return it.title;
  const v = it.properties?.[labelProp];
  return v === undefined || v === null || v === "" ? it.title : toText(v);
}

/** Tỉ lệ 0–1 từ số: >1 hiểu là phần trăm (72 → 0.72); kẹp 0..1. */
export function toFrac(v: number): number {
  const f = v > 1 ? v / 100 : v;
  return Math.max(0, Math.min(1, f));
}

export interface PctRow { label: string; frac: number }
/** Mỗi note = 1 hạng mục %: bỏ note thiếu số, giữ thứ tự nguồn, tối đa `limit`. */
export function pctRows(items: CollectionItem[], o: { labelProp: string; valueProp: string; limit: number }): PctRow[] {
  return items
    .map((it) => ({ it, v: readNum(it, o.valueProp) }))
    .filter((x): x is { it: CollectionItem; v: number } => x.v !== null)
    .slice(0, o.limit)
    .map(({ it, v }) => ({ label: label(it, o.labelProp), frac: toFrac(v) }));
}

/* ---------- 17. Vòng hoạt động ---------- */
export const SAMPLE_RINGS: PctRow[] = [[vt("Vận động"), 0.86], [vt("Dinh dưỡng"), 0.72], [vt("Giấc ngủ"), 0.94]].map(([l, f]) => ({ label: String(l), frac: Number(f) }));

/* ---------- 18. Radar ---------- */
export interface RadarModel { axes: string[]; a: number[]; b: number[] | null }
export const SAMPLE_RADAR: RadarModel = {
  axes: [vt("Tốc độ"), vt("Sức bền"), vt("Sức mạnh"), vt("Linh hoạt"), vt("Phục hồi"), vt("Kỹ thuật")],
  a: [0.9, 0.72, 0.6, 0.85, 0.78, 0.68],
  b: [0.65, 0.85, 0.9, 0.55, 0.6, 0.8],
};
/** Mỗi note = 1 trục: giá trị kỳ này `aProp`, kỳ so sánh `bProp` (tuỳ chọn), quy về 0–1 theo `max`. */
export function radarModel(items: CollectionItem[], o: { labelProp: string; aProp: string; bProp: string; max: number }): RadarModel {
  const rows = items.map((it) => ({ l: label(it, o.labelProp), a: readNum(it, o.aProp), b: o.bProp ? readNum(it, o.bProp) : null })).filter((r) => r.a !== null);
  const n = (v: number) => Math.max(0, Math.min(1, v / (o.max > 0 ? o.max : 1)));
  const hasB = rows.some((r) => r.b !== null);
  return { axes: rows.map((r) => r.l), a: rows.map((r) => n(r.a!)), b: hasB ? rows.map((r) => n(r.b ?? 0)) : null };
}

/* ---------- 19. Radial bars ---------- */
export const SAMPLE_RADIAL: PctRow[] = [[vt("Ngủ"), 0.9], [vt("Tập"), 0.72], [vt("Ăn"), 0.64], [vt("Đọc"), 0.5], [vt("Thiền"), 0.82], [vt("Nước"), 0.68]].map(([l, f]) => ({ label: String(l), frac: Number(f) }));

/* ---------- 20. Mini gauges ---------- */
export const SAMPLE_GAUGES: PctRow[] = [["CPU", 0.42], ["RAM", 0.68], [vt("Ổ đĩa"), 0.81], [vt("Băng thông"), 0.35]].map(([l, f]) => ({ label: String(l), frac: Number(f) }));

/* ---------- 21. Bullet ---------- */
export interface BulletRow { label: string; value: number; target: number; max: number; /** Chữ giá trị / mục tiêu theo Định dạng số của widget (dữ liệu thật); thiếu = in số như cũ. */ text?: string; targetText?: string }
export const SAMPLE_BULLET: BulletRow[] = [[vt("Doanh thu"), 78, 72], [vt("Đơn hàng"), 64, 70], ["NPS", 88, 80], [vt("Tỉ lệ giữ chân"), 54, 65]].map(([l, v, t]) => ({ label: String(l), value: Number(v), target: Number(t), max: 100 }));
/** Mỗi note = 1 KPI: giá trị + mục tiêu; thang `maxProp` trên note, thiếu thì `max` chung. */
export function bulletModel(items: CollectionItem[], o: { labelProp: string; valueProp: string; targetProp: string; maxProp: string; max: number }): BulletRow[] {
  return items
    .map((it) => ({ it, v: readNum(it, o.valueProp) }))
    .filter((x): x is { it: CollectionItem; v: number } => x.v !== null)
    .map(({ it, v }) => ({ label: label(it, o.labelProp), value: v, target: readNum(it, o.targetProp) ?? v, max: readNum(it, o.maxProp) ?? o.max }));
}

/* ---------- 22. Dumbbell ---------- */
export interface DumbbellRow { label: string; start: number; end: number }
export const SAMPLE_DUMBBELL: DumbbellRow[] = [[vt("Kinh doanh"), 42, 88], [vt("Kỹ thuật"), 55, 72], ["Marketing", 30, 65], [vt("Vận hành"), 60, 91], ["CSKH", 48, 79]].map(([l, s, e]) => ({ label: String(l), start: Number(s), end: Number(e) }));
/** Mỗi note = 1 hạng mục có 2 mốc số (đầu kỳ / hiện tại); thiếu một trong hai thì bỏ. */
export function dumbbellModel(items: CollectionItem[], o: { labelProp: string; startProp: string; endProp: string }): DumbbellRow[] {
  return items
    .map((it) => ({ label: label(it, o.labelProp), start: readNum(it, o.startProp), end: readNum(it, o.endProp) }))
    .filter((r): r is DumbbellRow => r.start !== null && r.end !== null);
}

/* ---------- 23. Slope ---------- */
export interface SlopeRow { label: string; r0: number; r1: number }
export const SAMPLE_SLOPE: SlopeRow[] = [[vt("Giấc ngủ"), 3, 1], [vt("Vận động"), 1, 2], [vt("Dinh dưỡng"), 4, 3], [vt("Tâm trí"), 2, 4], [vt("Nước"), 5, 5]].map(([l, a, b]) => ({ label: String(l), r0: Number(a), r1: Number(b) }));
/** Thứ hạng (1 = cao nhất) theo giá trị giảm dần; hoà điểm giữ thứ tự nguồn. */
export function ranks(vals: number[]): number[] {
  const order = vals.map((v, i) => ({ v, i })).sort((x, y) => y.v - x.v || x.i - y.i);
  const r = new Array<number>(vals.length).fill(0);
  order.forEach((x, k) => (r[x.i] = k + 1));
  return r;
}
/** Mỗi note = 1 hạng mục có điểm kỳ trước + kỳ này; xếp hạng từng kỳ theo điểm. */
export function slopeModel(items: CollectionItem[], o: { labelProp: string; beforeProp: string; afterProp: string }): SlopeRow[] {
  const rows = items
    .map((it) => ({ l: label(it, o.labelProp), a: readNum(it, o.beforeProp), b: readNum(it, o.afterProp) }))
    .filter((r): r is { l: string; a: number; b: number } => r.a !== null && r.b !== null);
  const ra = ranks(rows.map((r) => r.a));
  const rb = ranks(rows.map((r) => r.b));
  return rows.map((r, i) => ({ label: r.l, r0: ra[i], r1: rb[i] }));
}

/* ---------- 24. Stacked bars ---------- */
/** rng() tất định của prototype (LCG) — để số mẫu cột chồng y hệt. */
export function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}
export interface StackedModel { cats: string[]; days: string[]; data: number[][] }
export const SAMPLE_STACKED: StackedModel = (() => {
  const cats = ["Zone1", "Zone2", "Zone3", "HIIT", "Yoga"];
  const days = [0, 1, 2, 3, 4, 5, 6].map(weekdayShort);
  const rand = rng(7);
  return { cats, days, data: days.map(() => cats.map(() => Math.round(rand() * 40 + 8))) };
})();
/** Tuần chứa `today` (T2→CN): mỗi cột = tổng từng property thành phần của các note trong ngày. */
export function stackedModel(items: CollectionItem[], today: string, o: { dateProp: string; cats: { prop: string; label: string }[] }): StackedModel {
  const week = weekOf(today);
  const sums = o.cats.map((c) => sumByDay(items, c.prop, o.dateProp));
  return {
    cats: o.cats.map((c) => c.label),
    days: [0, 1, 2, 3, 4, 5, 6].map(weekdayShort),
    data: week.map((d) => sums.map((m) => m.get(d) ?? 0)),
  };
}
