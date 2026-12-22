// Data & Charts — nhóm 2 (thẻ 9–16): model thuần cho progress list, leaderboard, grouped bars, line,
// histogram, scatter, data table, radial gauge. `SAMPLE_*` = số của prototype (khi CHƯA gắn nguồn).
// File THUẦN (không DOM/Obsidian) để test trong Node.

import type { CollectionItem } from "../data/source-types";
import { itemDay, lastMonths, readNum } from "../data/day-series";
import type { Agg } from "./dc-kit";
import { str as toText } from "../data/json-read";
import { vt, monthShort } from "../i18n";

// Bản thuần của readLabel/groupValues (dc-kit kéo theo "obsidian" nên test Node không import được giá trị).
export function readLabel(item: CollectionItem, labelProp: string): string {
  if (!labelProp || labelProp === "title") return item.title;
  const v = item.properties?.[labelProp];
  if (Array.isArray(v)) return v.map(String).join(", ");
  return v === undefined || v === null || v === "" ? "—" : toText(v);
}
function readLabels(item: CollectionItem, labelProp: string): string[] {
  const v = labelProp && labelProp !== "title" ? item.properties?.[labelProp] : undefined;
  if (!Array.isArray(v)) return [readLabel(item, labelProp)];
  const out = v.map((x) => String(x).trim()).filter(Boolean);
  return out.length ? out : ["—"];
}
/** Gộp theo nhãn (giữ thứ tự gặp đầu); `labelProp` = null → gộp tất cả thành 1 nhóm. */
export function groupValues(items: CollectionItem[], labelProp: string | null, valueProp: string, agg: Agg = "sum"): { label: string; value: number }[] {
  const acc = new Map<string, number[]>();
  for (const it of items) {
    const v = agg === "count" ? 1 : readNum(it, valueProp);
    if (v === null) continue;
    for (const label of labelProp === null ? [""] : readLabels(it, labelProp)) acc.set(label, [...(acc.get(label) ?? []), v]);
  }
  return [...acc].map(([label, vs]) => ({
    label,
    value:
      agg === "avg" ? vs.reduce((a, b) => a + b, 0) / vs.length
      : agg === "last" ? vs[vs.length - 1]
      : agg === "max" ? Math.max(...vs)
      : agg === "min" ? Math.min(...vs)
      : vs.reduce((a, b) => a + b, 0),
  }));
}

const monthLabel = (ym: string) => monthShort(Number(ym.slice(5)));
const prevYear = (ym: string) => `${Number(ym.slice(0, 4)) - 1}${ym.slice(4)}`;

/** Tổng `valueProp` theo tháng "YYYY-MM". */
function sumByMonth(items: CollectionItem[], dateProp: string, valueProp: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const it of items) {
    const day = itemDay(it, dateProp);
    const v = readNum(it, valueProp);
    if (!day || v === null) continue;
    const m = day.slice(0, 7);
    out.set(m, (out.get(m) ?? 0) + v);
  }
  return out;
}

/* ---------- 9. Progress list ---------- */
export interface ProgRow { label: string; percent: number }
export const SAMPLE_PROG: ProgRow[] = [["Marketing", 72], [vt("Kỹ thuật"), 54], [vt("Vận hành"), 88], [vt("Nhân sự"), 41], ["R&D", 63]].map(([label, percent]) => ({ label: String(label), percent: Number(percent) }));
/** % = valueProp; có targetProp thì % = value / target × 100. Gộp theo nhãn. */
export function progressRows(items: CollectionItem[], o: { labelProp: string; valueProp: string; targetProp: string }): ProgRow[] {
  if (!o.targetProp) return groupValues(items, o.labelProp, o.valueProp, "sum").map((g) => ({ label: g.label, percent: Math.round(g.value) }));
  const vals = groupValues(items, o.labelProp, o.valueProp, "sum");
  const tgts = new Map(groupValues(items, o.labelProp, o.targetProp, "sum").map((g) => [g.label, g.value]));
  return vals
    .filter((g) => (tgts.get(g.label) ?? 0) > 0)
    .map((g) => ({ label: g.label, percent: Math.round((g.value / tgts.get(g.label)!) * 100) }));
}

/* ---------- 11. Grouped bars (năm nay vs năm trước) ---------- */
export interface GroupBarsModel { cats: string[]; a: number[]; b: number[]; max: number }
/** 6 tháng gần nhất: tổng tháng đó (năm nay) vs cùng tháng năm trước. */
export function groupedByMonth(items: CollectionItem[], today: string, o: { dateProp: string; valueProp: string }): GroupBarsModel {
  const sums = sumByMonth(items, o.dateProp, o.valueProp);
  const months = lastMonths(today, 6);
  const a = months.map((m) => sums.get(m) ?? 0);
  const b = months.map((m) => sums.get(prevYear(m)) ?? 0);
  return { cats: months.map(monthLabel), a, b, max: Math.max(1, ...a, ...b) * 1.1 };
}

/* ---------- 12. Line + area ---------- */
export interface LineModel { values: number[]; labels: { i: number; text: string }[] }
/** Tổng theo tháng, 10 tháng gần nhất; 5 nhãn trải đều như prototype. */
export function lineByMonth(items: CollectionItem[], today: string, o: { dateProp: string; valueProp: string }): LineModel {
  const sums = sumByMonth(items, o.dateProp, o.valueProp);
  const months = lastMonths(today, 10);
  return {
    values: months.map((m) => sums.get(m) ?? 0),
    labels: [0, 1, 2, 3, 4].map((k) => ({ i: k * 2.25, text: monthLabel(months[Math.round(k * 2.25)]) })),
  };
}

/* ---------- 13. Histogram ---------- */
/** `lo`/`hi` = nhỏ nhất/lớn nhất của dữ liệu đang vẽ (trục số để Thu phóng #56); mẫu không có. */
export interface HistModel { bins: string[]; counts: number[]; max: number; median: number; lo?: number; hi?: number }
export const SAMPLE_HIST: HistModel = { bins: ["0–2", "2–4", "4–6", "6–8", "8–10", "10+"], counts: [6, 15, 28, 34, 19, 8], max: 38, median: 3 };
const fmtBin = (n: number) => String(Math.round(n * 10) / 10);
/** 6 khoảng đều từ min → max của `valueProp`; `median` = chỉ số khoảng chứa trung vị. */
export function histogram(items: CollectionItem[], o: { valueProp: string }): HistModel | null {
  return histogramOf(items.map((it) => readNum(it, o.valueProp)).filter((v): v is number => v !== null));
}
/** Các giá trị số → 6 khoảng đều + khoảng chứa trung vị. `fmt` = chữ mốc khoảng (widget có Định dạng số); thiếu = làm tròn 1 lẻ. */
export function histogramOf(values: number[], fmt: (n: number) => string = fmtBin): HistModel | null {
  const vals = [...values].sort((x, y) => x - y);
  if (!vals.length) return null;
  const lo = vals[0];
  const span = vals[vals.length - 1] - lo || 1;
  const step = span / 6;
  const idx = (v: number) => Math.min(5, Math.floor((v - lo) / step));
  const counts = new Array<number>(6).fill(0);
  vals.forEach((v) => counts[idx(v)]++);
  return {
    bins: counts.map((_, i) => `${fmt(lo + i * step)}–${fmt(lo + (i + 1) * step)}`),
    counts,
    max: Math.max(...counts) * 1.12,
    median: idx(vals[Math.floor((vals.length - 1) / 2)]),
    lo,
    hi: vals[vals.length - 1],
  };
}

/* ---------- 14. Scatter + bubble ---------- */
/** `x` = đoạn dữ liệu của Trục X đang vẽ (để Thu phóng #56 đổi phần bề ngang → giá trị); mẫu không có. */
export interface ScatterModel { pts: [number, number, number][]; xLabel: string; x?: { lo: number; hi: number } }
/** rng() của prototype (LCG) — để số mẫu ra đúng vị trí bong bóng. */
export function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}
export const SAMPLE_SCATTER: ScatterModel = (() => {
  const r = rng(7);
  return { pts: Array.from({ length: 15 }, () => [0.08 + r() * 0.86, 0.08 + r() * 0.84, 0.32 + r() * 0.68] as [number, number, number]), xLabel: vt("chi phí →") };
})();
const norm = (v: number, lo: number, hi: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);
/** Mỗi note = 1 bong bóng (x, y, kích thước tuỳ chọn), quy về khung 0..1 như prototype. */
export function scatter(items: CollectionItem[], o: { xProp: string; yProp: string; sizeProp: string }): ScatterModel {
  const raw = items
    .map((it) => [readNum(it, o.xProp), readNum(it, o.yProp), o.sizeProp ? readNum(it, o.sizeProp) : null] as const)
    .filter((p): p is readonly [number, number, number | null] => p[0] !== null && p[1] !== null);
  return scatterOf(raw, `${o.xProp} →`);
}
/** Điểm (x, y, quy mô|null) → khung 0..1 như prototype. */
export function scatterOf(raw: (readonly [number, number, number | null])[], xLabel: string): ScatterModel {
  const range = (k: 0 | 1 | 2) => {
    const vs = raw.map((p) => p[k]).filter((v): v is number => v !== null);
    return [Math.min(...vs), Math.max(...vs)];
  };
  const [x0, x1] = range(0);
  const [y0, y1] = range(1);
  const [s0, s1] = raw.some((p) => p[2] !== null) ? range(2) : [0, 0];
  return {
    pts: raw.map((p) => [0.08 + norm(p[0], x0, x1) * 0.86, 0.08 + norm(p[1], y0, y1) * 0.84, p[2] === null ? 0.6 : 0.32 + norm(p[2], s0, s1) * 0.68]),
    xLabel,
    x: { lo: x0, hi: x1 },
  };
}

/* ---------- 15. Data table ---------- */
export type Tone = "green" | "amber" | "red" | "muted";
export interface TableModel { heads: { text: string; right: boolean }[]; rows: { text: string; tone?: Tone; mono?: boolean; signed?: "+" | "-" }[][] }
/** Tông chip theo chữ trạng thái (đủ dùng cho cả tiếng Việt lẫn tiếng Anh). */
export function statusTone(v: string): Tone {
  const t = v.toLowerCase();
  if (/(dừng|huỷ|hủy|trễ|lỗi|block|cancel|stop|overdue|fail|rủi ro|risk)/.test(t)) return "red";
  if (/(chờ|đợi|duyệt|review|pending|wait|hold|nháp|draft|kế hoạch|plan)/.test(t)) return "amber";
  if (/(chạy|xong|hoàn|done|active|live|đạt|ok|complete|won|thắng)/.test(t)) return "green";
  return "muted";
}

/* ---------- 16. Radial gauge ---------- */
export interface GaugeModel { value: number; max: number; /** Chữ giá trị theo Định dạng số của widget (dữ liệu thật); thiếu = làm tròn 1 lẻ. */ text?: string }
export const SAMPLE_GAUGE: GaugeModel = { value: 82, max: 100 };
/** Một KPI: gộp `valueProp` của mọi bản ghi theo `agg` (mặc định trung bình). */
export function gaugeValue(items: CollectionItem[], o: { valueProp: string; agg: Agg; max: number }): GaugeModel | null {
  const g = groupValues(items, null, o.valueProp, o.agg);
  return g.length ? { value: g[0].value, max: o.max } : null;
}
