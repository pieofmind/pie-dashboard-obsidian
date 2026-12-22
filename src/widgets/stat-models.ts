import { vt } from "../i18n";
// #84 — phần TÍNH TOÁN thuần (không DOM) cho 11 Kiểu biểu đồ thống kê: box plot, violin (KDE), Pareto,
// cột xếp chồng, khoảng tin cậy, xu hướng/dự báo, tương quan, SPC, Gantt, nến, Marimekko.
// Kiểm ở scripts/verify-stat-charts.mjs. Phần vẽ ở stat-pack.ts, định nghĩa Kiểu ở stat-charts.ts.

export type Fmt = (n: number) => string;
export interface Row { dimension: string; label?: string; breakdown?: string; values: Array<number | null> }

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
/** Độ lệch chuẩn MẪU (chia n − 1); < 2 giá trị → 0. */
export function sampleSd(a: number[]): number {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
}

/* ---------- Box plot ---------- */
/** Phân vị nội suy tuyến tính trên mảng ĐÃ SẮP tăng dần (như QUARTILE.INC). */
export function quantile(sorted: number[], p: number): number {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
}
export interface BoxStat { label: string; n: number; q1: number; md: number; q3: number; lo: number; hi: number; out: number[] }
/** Hộp: Q1/trung vị/Q3, râu tới giá trị xa nhất trong 1.5·IQR, phần ngoài là ngoại lai. */
export function boxStat(label: string, values: number[]): BoxStat | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const q1 = quantile(s, 0.25), q3 = quantile(s, 0.75), iqr = q3 - q1;
  const inside = s.filter((v) => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);
  const lo = inside[0], hi = inside[inside.length - 1];
  return { label, n: s.length, q1, md: quantile(s, 0.5), q3, lo, hi, out: s.filter((v) => v < lo || v > hi) };
}

/* ---------- Violin (KDE) ---------- */
/** Mật độ nhân Gauss tại n điểm đều từ lo → hi; băng thông Silverman (σ = 0 thì lấy 1/20 khoảng). */
export function kde(values: number[], lo: number, hi: number, n: number): Array<[number, number]> {
  const sd = sampleSd(values);
  const bw = sd > 0 ? 1.06 * sd * Math.pow(values.length, -0.2) : (hi - lo) / 20 || 1;
  return Array.from({ length: n }, (_, k) => {
    const t = lo + ((hi - lo) * k) / (n - 1);
    const d = values.reduce((acc, z) => acc + Math.exp(-0.5 * ((t - z) / bw) ** 2), 0) / (values.length * bw * Math.sqrt(2 * Math.PI));
    return [t, d] as [number, number];
  });
}

/* ---------- Pareto ---------- */
export interface ParetoModel { items: Array<{ label: string; v: number; cum: number }>; cut: number; total: number }
/** Giảm dần + tỉ lệ cộng dồn; `cut` = chỉ số cuối của nhóm đạt 80%. Chỉ lấy số dương. */
export function paretoOf(entries: Array<{ label: string; v: number }>): ParetoModel | null {
  const pos = entries.filter((e) => e.v > 0).sort((a, b) => b.v - a.v);
  if (!pos.length) return null;
  const total = pos.reduce((s, e) => s + e.v, 0);
  let acc = 0;
  const items = pos.map((e) => ({ ...e, cum: (acc += e.v) / total }));
  return { items, cut: Math.max(0, items.findIndex((x) => x.cum >= 0.8 - 1e-9)), total };
}

/* ---------- Cột xếp chồng / Marimekko: gom Phương diện × Breakdown ---------- */
const MAX_SERIES = 5;
const OTHER = vt("Khác");
/** Chuỗi (Breakdown) theo tổng giảm dần, tối đa 5 + "Khác". */
function seriesOf(rows: Row[]): { series: string[]; key: (b: string) => string } {
  const tot = new Map<string, number>();
  rows.forEach((r) => tot.set(r.breakdown ?? "", (tot.get(r.breakdown ?? "") ?? 0) + (r.values[0] ?? 0)));
  const sorted = [...tot.keys()].sort((a, b) => (tot.get(b) ?? 0) - (tot.get(a) ?? 0));
  if (sorted.length <= MAX_SERIES + 1) return { series: sorted, key: (b) => b };
  const keep = new Set(sorted.slice(0, MAX_SERIES));
  return { series: [...sorted.slice(0, MAX_SERIES), OTHER], key: (b) => (keep.has(b) ? b : OTHER) };
}
export interface StackModel { cats: string[]; labels: string[]; series: string[]; vals: number[][]; totals: number[] }
export function stackOf(rows: Row[]): StackModel {
  const { series, key } = seriesOf(rows);
  const cats: string[] = [];
  const labels: string[] = [];
  rows.forEach((r) => {
    if (!cats.includes(r.dimension)) {
      cats.push(r.dimension);
      labels.push(r.label ?? r.dimension);
    }
  });
  const vals = cats.map(() => series.map(() => 0));
  rows.forEach((r) => (vals[cats.indexOf(r.dimension)][series.indexOf(key(r.breakdown ?? ""))] += r.values[0] ?? 0));
  return { cats, labels, series, vals, totals: vals.map((row) => row.reduce((s, v) => s + v, 0)) };
}
export interface MosaicModel { series: string[]; total: number; cols: Array<{ label: string; key: string; total: number; width: number; parts: Array<{ s: string; v: number; share: number }> }> }
export function mosaicOf(rows: Row[]): MosaicModel {
  const st = stackOf(rows);
  const total = st.totals.reduce((s, v) => s + v, 0) || 1;
  return {
    series: st.series,
    total,
    cols: st.cats.map((c, i) => ({
      label: st.labels[i],
      key: c,
      total: st.totals[i],
      width: st.totals[i] / total,
      parts: st.series.map((s, k) => ({ s, v: st.vals[i][k], share: st.vals[i][k] / (st.totals[i] || 1) })),
    })),
  };
}

/* ---------- Khoảng tin cậy 95% ---------- */
export function ciStat(values: number[]): { m: number; e: number; n: number } | null {
  if (!values.length) return null;
  return { m: mean(values), e: values.length < 2 ? 0 : (1.96 * sampleSd(values)) / Math.sqrt(values.length), n: values.length };
}

/* ---------- Xu hướng + dự báo ---------- */
/** Hồi quy y = a + b·x với x = 0..n−1; `res` = sai số chuẩn phần dư (chia n − 2). */
export function linReg(ys: number[]): { a: number; b: number; res: number } {
  const n = ys.length, mx = (n - 1) / 2, my = mean(ys);
  const sxx = ys.reduce((s, _, i) => s + (i - mx) ** 2, 0);
  const b = sxx ? ys.reduce((s, y, i) => s + (i - mx) * (y - my), 0) / sxx : 0;
  const a = my - b * mx;
  const res = n > 2 ? Math.sqrt(ys.reduce((s, y, i) => s + (y - (a + b * i)) ** 2, 0) / (n - 2)) : 0;
  return { a, b, res };
}
export interface TrendModel { a: number; b: number; forecast: Array<{ v: number; lo: number; hi: number }> }
/** Dải dự báo 95% nở theo khoảng cách tới tâm dữ liệu (công thức khoảng dự báo của hồi quy). */
export function trendOf(ys: number[], horizon: number): TrendModel | null {
  if (ys.length < 2) return null;
  const { a, b, res } = linReg(ys);
  const n = ys.length, mx = (n - 1) / 2, sxx = ys.reduce((s, _, i) => s + (i - mx) ** 2, 0) || 1;
  const forecast = Array.from({ length: horizon }, (_, k) => {
    const x = n + k, v = a + b * x;
    const e = 1.96 * res * Math.sqrt(1 + 1 / n + (x - mx) ** 2 / sxx);
    return { v, lo: v - e, hi: v + e };
  });
  return { a, b, forecast };
}

/* ---------- Tương quan ---------- */
/** r Pearson; một dãy không đổi (σ = 0) → NaN, không chia 0 ra số giả. */
export function pearson(xs: number[], ys: number[]): number {
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i] - my);
    sxx += (x - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  });
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
}
/** Ma trận r giữa các cột của `table` (mỗi hàng = một nhóm, mỗi cột = một Chỉ số). */
export function corrMatrix(table: number[][]): number[][] {
  const k = table[0]?.length ?? 0;
  const col = (j: number) => table.map((r) => r[j]);
  return Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : pearson(col(i), col(j)))));
}

/* ---------- SPC ---------- */
export interface SpcModel { mean: number; sd: number; ucl: number; lcl: number; out: number[] }
export function spcOf(values: number[]): SpcModel {
  const m = mean(values), sd = sampleSd(values);
  const ucl = m + 3 * sd, lcl = m - 3 * sd;
  return { mean: m, sd, ucl, lcl, out: sd > 0 ? values.flatMap((v, i) => (v > ucl || v < lcl ? [i] : [])) : [] };
}

/* ---------- Gantt ---------- */
const DAY = 864e5;
/** % lẽ ra phải xong tới `now` nếu làm đều từ start → end. */
export function expectedProgress(start: number, end: number, now: number): number {
  return end <= start ? (now >= end ? 1 : 0) : Math.min(1, Math.max(0, (now - start) / (end - start)));
}
/** Trễ = chưa xong và thấp hơn tiến độ dự kiến quá 10 điểm. */
export const isLate = (p: number, expected: number) => p < 1 && p < expected - 0.1;
export const isMilestone = (start: number, end: number) => end - start <= 2 * DAY;
/** % hoàn thành từ Field: 0–1 giữ nguyên, > 1 coi là thang 100; thiếu = 0. */
export function progressOf(v: number | null | undefined): number {
  if (v === null || v === undefined || !Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v > 1 ? v / 100 : v));
}
