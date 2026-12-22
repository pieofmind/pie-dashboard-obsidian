// Data & Charts — model thuần cho thẻ 1–8 (KPI half-gauge, progress rings, actual vs target, thermometer,
// attainment tiles, scorecard, metric rows, donut). SAMPLE_* = số y nguyên prototype; *Model() biến bản ghi
// vault thành cùng hình dữ liệu → một renderer cho cả mẫu lẫn dữ liệu thật. File THUẦN (test trong Node).

import { formatEn } from "../data/format-number";
import type { CollectionItem } from "../data/source-types";
import { itemDay, readNum } from "../data/day-series";
import { vt, monthShort } from "../i18n";

/* ---------- Chung ---------- */

/** kpiStat() của prototype: màu theo % đạt (≥100 xanh, ≥85 vàng, còn lại đỏ). */
export function kpiStat(a: number, t: number | null): { c: string; pct: number | null } {
  if (t == null || t === 0) return { c: "var(--pd-muted)", pct: null };
  const p = a / t;
  return { c: p >= 1 ? "var(--pd-ok)" : p >= 0.85 ? "var(--pd-warn)" : "var(--pd-bad)", pct: p };
}
export const pctLbl = (p: number | null) => (p == null ? "—" : `${Math.round(p * 100)}%`);

/** Tối đa `digits` lẻ, bỏ .0 thừa: 124 → "124", 106.1 → "106.1", 12400 → "12,400". */
export const fmtNum = (n: number, digits = 1): string => formatEn(n, 0, digits);
/** Số gọn cho scorecard/metric rows: 12400 → "12.4K", 3.2e6 → "3.2M". */
export function fmtCompact(n: number): string {
  const a = Math.abs(n);
  const s = n < 0 ? "-" : "";
  if (a >= 1e9) return `${s}${+(a / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${s}${+(a / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${s}${+(a / 1e3).toFixed(1)}K`;
  return `${s}${+a.toFixed(a < 10 ? 2 : 1)}`;
}
const label = (it: CollectionItem, prop: string) => {
  if (!prop || prop === "title") return it.title;
  const v = it.properties?.[prop];
  return v === undefined || v === null || v === "" ? it.title : `${v as string}`;
};
const text = (it: CollectionItem, prop: string) => {
  const v = prop ? it.properties?.[prop] : undefined;
  return v === undefined || v === null ? "" : `${v as string}`.trim();
};

/* ---------- KPI có mục tiêu (thẻ 1–5): mỗi note = 1 chỉ số ---------- */
export interface KpiRow {
  label: string;
  a: number;
  t: number | null;
  /** Chữ hiển thị giá trị / mục tiêu (mẫu giữ nguyên chữ prototype). */
  v: string;
  /** Số thuần không đơn vị (ô KPI tách số lớn / đơn vị nhỏ); thiếu → dùng v. */
  num?: string;
  goal: string | null;
  unit: string;
  delta?: string;
  dir?: "up" | "down";
}
export interface KpiOpts { labelProp: string; valueProp: string; targetProp: string; unitProp: string; deltaProp: string }
/** Bản ghi thiếu giá trị bị bỏ; thiếu mục tiêu → t=null ("chưa đặt mục tiêu"). */
export function kpiRows(items: CollectionItem[], o: KpiOpts): KpiRow[] {
  const out: KpiRow[] = [];
  for (const it of items) {
    const a = readNum(it, o.valueProp);
    if (a === null) continue;
    const t = readNum(it, o.targetProp);
    const unit = text(it, o.unitProp);
    const sp = unit && !/^[%°]/.test(unit) ? " " : "";
    const delta = text(it, o.deltaProp);
    out.push({
      label: label(it, o.labelProp),
      a,
      t,
      v: `${fmtNum(a)}${sp}${unit}`,
      num: fmtNum(a),
      goal: t === null ? null : `${fmtNum(t)}${sp}${unit}`,
      unit,
      ...(delta ? { delta, dir: delta.startsWith("-") ? ("down" as const) : ("up" as const) } : {}),
    });
  }
  return out;
}

export const SAMPLE_GAUGES: KpiRow[] = [
  { label: vt("Số lượng lead"), v: "266", a: 266, t: 234, goal: "234", unit: "" },
  { label: vt("Chi phí / lead"), v: "466K", a: 466, t: 450, goal: "450K", unit: "" },
  { label: vt("Ngân sách"), v: "124.0M", a: 124, t: 106.1, goal: "106.1M", unit: "" },
  { label: "Mess → Lead", v: "14.7%", a: 14.7, t: 13, goal: "13.0%", unit: "" },
  { label: vt("Doanh số"), v: "312.6M", a: 312.6, t: null, goal: null, unit: "" },
];
/** Tiến độ mục tiêu: chữ dưới vòng = `a+u / t+u` y prototype. */
export const SAMPLE_RINGS: KpiRow[] = [
  { label: vt("Doanh thu"), a: 8.4, t: 9.0, unit: "B", v: "8.4B", goal: "9B" },
  { label: vt("Đơn hàng"), a: 1284, t: 1200, unit: "", v: "1284", goal: "1200" },
  { label: "CSAT", a: 92, t: 95, unit: "%", v: "92%", goal: "95%" },
  { label: vt("Giữ chân"), a: 78, t: 70, unit: "%", v: "78%", goal: "70%" },
];
export const SAMPLE_ACTUAL_TARGET: KpiRow[] = [
  { label: vt("Doanh thu"), a: 8.42, t: 9.0, unit: "", v: "₫8.42B", goal: "₫9B" },
  { label: vt("Lead mới"), a: 266, t: 234, unit: "", v: "266", goal: "234" },
  { label: vt("Chi phí/lead"), a: 466, t: 450, unit: "", v: "466K", goal: "450K" },
  { label: vt("Chuyển đổi"), a: 14.7, t: 13.0, unit: "", v: "14.7%", goal: "13%" },
  { label: "CSAT", a: 92, t: 95, unit: "", v: "92%", goal: "95%" },
];
export const SAMPLE_THERMO: KpiRow[] = [[monthShort(1), 82, 90], [monthShort(2), 96, 90], [monthShort(3), 74, 95], [monthShort(4), 101, 95], [monthShort(5), 88, 100], [monthShort(6), 112, 100]].map(([l, a, t]) => ({
  label: String(l), a: Number(a), t: Number(t), v: String(a), goal: String(t), unit: "",
}));
/** Ô KPI: v = số lớn (không đơn vị), unit = chữ nhỏ cạnh số. */
export const SAMPLE_TILES: KpiRow[] = [
  { label: vt("Doanh số"), v: "₫312.6", unit: "M", a: 312.6, t: 300, goal: "300", delta: "+8%", dir: "up" },
  { label: vt("Khách hàng mới"), v: "1 284", unit: "", a: 1284, t: 1200, goal: "1200", delta: "+6%", dir: "up" },
  { label: vt("Chi phí vận hành"), v: "₫86.4", unit: "M", a: 86.4, t: 90, goal: "90", delta: "-4%", dir: "down" },
  { label: vt("Tỉ lệ hủy"), v: "2.8", unit: "%", a: 2.8, t: 3.5, goal: "3.5", delta: vt("-0.5đ"), dir: "down" },
];

/* ---------- Chuỗi chỉ số theo kỳ (thẻ 6–7): mỗi note = 1 kỳ, mỗi chỉ số = 1 property ---------- */
export interface MetricRow { label: string; v: string; unit: string; delta: string; dir: "up" | "down"; spark: number[] }
/** Giá trị mới nhất, % đổi so kỳ trước, `points` điểm gần nhất (bản ghi sắp theo ngày). */
export function metricRows(items: CollectionItem[], o: { dateProp: string; metrics: { prop: string; label: string }[]; points: number }): MetricRow[] {
  const dated = items
    .map((it) => ({ it, day: itemDay(it, o.dateProp) }))
    .filter((x): x is { it: CollectionItem; day: string } => !!x.day)
    .sort((a, b) => a.day.localeCompare(b.day));
  const out: MetricRow[] = [];
  for (const m of o.metrics) {
    const vals = dated.map((x) => readNum(x.it, m.prop)).filter((v): v is number => v !== null);
    if (!vals.length) continue;
    const last = vals[vals.length - 1];
    const prev = vals.length > 1 ? vals[vals.length - 2] : null;
    const pct = prev ? Math.round(((last - prev) / Math.abs(prev)) * 1000) / 10 : 0;
    out.push({ label: m.label, v: fmtCompact(last), unit: "", delta: `${pct >= 0 ? "+" : ""}${pct}%`, dir: pct < 0 ? "down" : "up", spark: vals.slice(-o.points) });
  }
  return out;
}

/* ---------- Donut cơ cấu (thẻ 8): gộp theo nhóm ---------- */
export interface DonutModel { segs: { key?: string; label: string; pct: number; v?: string }[]; total: string; caption: string }
/** Giãn toạ độ y của nhãn cùng một bên cho cách nhau ≥ gap (giữ thứ tự từ trên xuống). */
export function spreadLabels(ys: number[], gap: number): number[] {
  const idx = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const out = [...ys];
  let prev = -Infinity;
  for (const [y, i] of idx) { out[i] = Math.max(y, prev + gap); prev = out[i]; }
  return out;
}
