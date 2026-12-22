// Dữ liệu cho combo "Doanh thu × hiệu quả" (THUẦN). Trục ngang là NGÀY (ngày/tuần/tháng, số kỳ chọn được) hoặc một
// PHƯƠNG DIỆN (Nhân viên sale, Showroom, Tỉnh thành…; Top N + sắp xếp). Cấu hình cũ (không khoá mới) ra Y HỆT comboModel cũ.
//
// Vì sao KHÔNG gọi thẳng aggregate() của engine: nó tách ngày bằng `new Date(string)` (lệch ngày theo múi giờ) và làm tròn
// avg còn 1 số lẻ — đổi số trên dashboard đang chạy. Ở đây dùng lại các hàm chung `itemDay`/`readNum` (ngày theo chuỗi,
// đọc số) và `groupLabel` (nhãn nhóm, "Khác" cho ô trống) như model cũ.
import { DC_AGGS, type CollectionItem } from "../data/source-types";
import { addDays, itemDay, lastMonths, readNum } from "../data/day-series";
import { groupLabel } from "../data/aggregate";
import { formatCompact, formatEn } from "../data/format-number";
import { monthShort } from "../i18n";

/** Dùng CHUNG danh sách phép tính của dc-* (source-types) — cấm chép bản sao (guard verify:agg-registry). */
export type ComboAgg = (typeof DC_AGGS)[number];
export type ComboXMode = "date" | "category";
export type ComboGranularity = "day" | "week" | "month";
export type ComboSort = "bar-desc" | "bar-asc" | "label";

export interface ComboOpts {
  xMode: ComboXMode;
  dateProp: string;
  granularity: ComboGranularity;
  periods: number;
  categoryProp: string;
  topN: number;
  sort: ComboSort;
  barProp: string;
  lineProp: string;
  barAgg: ComboAgg;
  lineAgg: ComboAgg;
}
export interface ComboSeries { periods: string[]; bars: number[]; line: number[] }

const AGGS: ComboAgg[] = [...DC_AGGS];
const GRANS: ComboGranularity[] = ["day", "week", "month"];
const SORTS: ComboSort[] = ["bar-desc", "bar-asc", "label"];
const MAX_PERIODS = 24;
const MAX_TOPN = 50;

const pick = <T extends string>(v: unknown, list: T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const text = (v: unknown, fb: string): string => (typeof v === "string" && v.trim() ? v.trim() : fb);
function count(v: unknown, fb: number, max: number): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : fb;
}

/** Đọc config widget → tuỳ chọn đầy đủ. Giá trị thiếu/sai rơi về mặc định CŨ (6 tháng, cột cộng, đường trung bình). */
export function parseComboOpts(c: Record<string, unknown>, dateProp: string): ComboOpts {
  return {
    xMode: pick(c.xMode, ["date", "category"], "date"),
    dateProp,
    granularity: pick(c.granularity, GRANS, "month"),
    periods: count(c.periods, 6, MAX_PERIODS),
    categoryProp: text(c.categoryProp, ""),
    topN: count(c.topN, 8, MAX_TOPN),
    sort: pick(c.sort, SORTS, "bar-desc"),
    barProp: text(c.barProp, "revenue"),
    lineProp: text(c.lineProp, "roas"),
    barAgg: pick(c.barAgg, AGGS, "sum"),
    lineAgg: pick(c.lineAgg, AGGS, "avg"),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Gộp các bản ghi của MỘT nhóm: số đọc được của `prop` (item thiếu/không phải số bị bỏ, như model cũ). `count` đếm item. */
function reduce(group: CollectionItem[], prop: string, agg: ComboAgg): number {
  if (agg === "count") return group.length;
  const vs = group.map((it) => readNum(it, prop)).filter((v): v is number => v !== null);
  if (!vs.length) return 0;
  const sum = vs.reduce((a, b) => a + b, 0);
  switch (agg) {
    case "avg": return round2(sum / vs.length);
    case "last": return vs[vs.length - 1];
    case "max": return Math.max(...vs);
    case "min": return Math.min(...vs);
    default: return sum;
  }
}

const dm = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

/** Thứ Hai của tuần chứa `ymd` (tính trên chuỗi ngày, không qua múi giờ). */
function mondayOf(ymd: string): string {
  const dow = new Date(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)).getDay(); // 0 = CN
  return addDays(ymd, -((dow + 6) % 7));
}

function bucketKey(day: string, g: ComboGranularity): string {
  return g === "month" ? day.slice(0, 7) : g === "week" ? mondayOf(day) : day;
}

/** Danh sách khoá kỳ (cũ → mới) + nhãn hiển thị. */
export function periodKeys(today: string, g: ComboGranularity, n: number): { key: string; label: string }[] {
  if (g === "month") return lastMonths(today, n).map((k) => ({ key: k, label: monthShort(Number(k.slice(5))) }));
  const last = g === "week" ? mondayOf(today) : today;
  const step = g === "week" ? 7 : 1;
  return Array.from({ length: n }, (_, i) => {
    const k = addDays(last, -step * (n - 1 - i));
    return { key: k, label: dm(k) };
  });
}

export function comboSeries(items: CollectionItem[], today: string, o: ComboOpts): ComboSeries {
  if (o.xMode === "category") return categorySeries(items, o);
  const periods = periodKeys(today, o.granularity, o.periods);
  const buckets = new Map<string, CollectionItem[]>(periods.map((p) => [p.key, []]));
  for (const it of items) {
    const day = itemDay(it, o.dateProp);
    if (day) buckets.get(bucketKey(day, o.granularity))?.push(it);
  }
  return {
    periods: periods.map((p) => p.label),
    bars: periods.map((p) => reduce(buckets.get(p.key)!, o.barProp, o.barAgg)),
    line: periods.map((p) => reduce(buckets.get(p.key)!, o.lineProp, o.lineAgg)),
  };
}

function categorySeries(items: CollectionItem[], o: ComboOpts): ComboSeries {
  if (!o.categoryProp || !items.length) return { periods: [], bars: [], line: [] };
  const groups = new Map<string, CollectionItem[]>();
  for (const it of items) {
    const k = groupLabel(it, o.categoryProp);
    const g = groups.get(k);
    if (g) g.push(it);
    else groups.set(k, [it]);
  }
  return rankCategories([...groups].map(([label, g]) => ({ label, bar: reduce(g, o.barProp, o.barAgg), line: reduce(g, o.lineProp, o.lineAgg) })), o.sort, o.topN);
}

/** Sắp + cắt Top N các nhóm của trục Phương diện (dùng chung với Kiểu trên hợp đồng). */
export function rankCategories(rows: Array<{ label: string; bar: number; line: number }>, sort: ComboSort, topN: number): ComboSeries {
  // Bằng nhau thì theo tên A→Z để thứ tự cố định (không phụ thuộc thứ tự bản ghi).
  const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "vi");
  const sorted = [...rows].sort((a, b) => (sort === "label" ? byLabel(a, b) : (sort === "bar-asc" ? a.bar - b.bar : b.bar - a.bar) || byLabel(a, b)));
  const top = sorted.slice(0, topN);
  return { periods: top.map((r) => r.label), bars: top.map((r) => r.bar), line: top.map((r) => r.line) };
}

/** Số đầy đủ ("1,250,000", "4.2") hoặc thu gọn ("1.3M", "12.5K", "3.4B"). Tối đa 2 số thập phân, bỏ số 0 thừa. */
export function fmtNum(v: number, mode: "full" | "compact"): string {
  const trim = (n: number) => formatEn(n, 0, 2);
  if (mode === "full") return trim(v);
  return Math.abs(v) >= 1e3 ? formatCompact(v) : trim(v);
}

/** Nhãn trục cho cột rộng `bw` px (chữ mono 9px ≈ 5,4 px/ký tự): đủ chỗ → giữ; thiếu → cắt + "…"; quá hẹp → bỏ (không chồng chữ). */
export function fitLabel(text: string, bw: number): string {
  const max = Math.floor((bw - 4) / 5.4);
  if (max < 2) return "";
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Nhãn số vừa bề ngang một cột (cùng thước đo fitLabel); không vừa thì bỏ hẳn — số cắt dở là số sai. */
export function valueLabelFits(text: string, bw: number): boolean {
  return fitLabel(text, bw) === text;
}

/** Kích thước vùng vẽ (px) từ khung đo được: lấp đầy khung, trừ chỗ nhãn trục + chú thích, kẹp tối thiểu. */
export function chartSize(boxW: number, availH: number): { w: number; h: number } {
  return { w: Math.max(200, Math.round(boxW) || 0), h: Math.max(110, Math.round(availH) - 48 || 0) };
}

export type BarLabelPos = "outside" | "inside-top" | "inside-bottom";
export type LineLabelPos = "above" | "below";
export type LabelOutline = "auto" | "contrast" | "none";
export interface ComboShow { labels: boolean; fmt: "full" | "compact"; barPos: BarLabelPos; linePos: LineLabelPos; outline: LabelOutline }

/**
 * Hiển thị nhãn số. Công tắc trong panel lưu CHUỖI "true"/"false" (widget-config-modal) và hiện BẬT khi chưa đặt
 * (undefined → bật), nên đọc y như vậy; boolean (file JSON viết tay) vẫn hiểu được. So `=== true` sẽ bỏ qua mọi lần bật từ panel.
 */
export function parseComboShow(c: Record<string, unknown>): ComboShow {
  const off = c.showLabels === false || c.showLabels === "false";
  return {
    labels: !off,
    fmt: c.numFormat === "full" ? "full" : "compact",
    barPos: pick(c.barLabelPos, ["outside", "inside-top", "inside-bottom"], "outside"),
    linePos: pick(c.lineLabelPos, ["above", "below"], "above"),
    outline: pick(c.labelOutline, ["auto", "contrast", "none"], "auto"),
  };
}

/** Baseline y (px) của nhãn cột có đỉnh ở `top` trong vùng vẽ cao `H`. Cột quá thấp không chứa nổi nhãn trong → ra ngoài, trên đỉnh. */
export function barLabelY(pos: BarLabelPos, top: number, H: number): number {
  const outside = Math.max(10, top - 4);
  const barH = H - top;
  if (pos === "inside-top") return barH >= 18 ? top + 12 : outside;
  if (pos === "inside-bottom") return barH >= 16 ? H - 5 : outside;
  return outside;
}

/** Baseline y của nhãn điểm đường tại `y`: trên hoặc dưới điểm, kẹp trong vùng vẽ. */
export function lineLabelY(pos: LineLabelPos, y: number, H: number): number {
  return pos === "below" ? Math.min(H, y + 15) : Math.max(8, y - 8);
}

/** Nhãn đường ở `pos`, trừ khi đè nhãn cột cùng kỳ (baseline cách < 11) — khi đó lật sang phía kia của điểm. */
export function dodgeLineLabel(pos: LineLabelPos, y: number, barY: number, H: number): number {
  const ly = lineLabelY(pos, y, H);
  return Math.abs(ly - barY) < 11 ? lineLabelY(pos === "below" ? "above" : "below", y, H) : ly;
}

const HALO = "paint-order:stroke;stroke-width:3px;stroke-linejoin:round;";
/** Style viền chữ nhãn (halo): auto = màu nền thẻ (chữ "chìm" vào nền), contrast = màu chữ chính của theme (viền nổi: sáng ở nền tối, tối ở nền sáng), none = không viền. Chỉ dùng token màu (gate card-style). */
export function outlineStyle(o: LabelOutline): string {
  if (o === "none") return "";
  if (o === "contrast") return `${HALO}stroke:var(--text-normal)`;
  return `${HALO}stroke:var(--pd-card-bg,var(--pd-main-bg))`;
}
