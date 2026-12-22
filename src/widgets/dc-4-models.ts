// Data & Charts — thẻ 25–32 (waterfall, stacked area, combo, heat calendar, heat matrix, pie, treemap,
// ribbon). Model THUẦN: SAMPLE_* = số prototype (hiện khi chưa gắn nguồn); xxxModel(items) = dữ liệu vault.

import type { CollectionItem } from "../data/source-types";
import { addDays, itemDay, lastMonths, parseHm, readNum } from "../data/day-series";
import { str as toText } from "../data/json-read";
import { vt, monthShort, weekdayShort } from "../i18n";

/** Như `String(v ?? "")` cho giá trị property: mảng nối phẩy, object ra "". */
const propStr = (v: unknown): string => (Array.isArray(v) ? v.join(",") : toText(v));

/** rng() của prototype (LCG) — để số mẫu heatmap/matrix trùng y hệt. */
export function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

const label = (it: CollectionItem, prop: string): string => {
  if (!prop || prop === "title") return it.title;
  const v = it.properties?.[prop];
  return v === undefined || v === null || v === "" ? "" : String(Array.isArray(v) ? v[0] : v);
};
/** Tổng theo nhóm, giữ thứ tự tổng giảm dần. `valueProp` rỗng → đếm. */
function sumBy(items: CollectionItem[], key: (it: CollectionItem) => string | null, valueProp: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    const v = valueProp ? readNum(it, valueProp) : 1;
    if (!k || v === null) continue;
    out.set(k, (out.get(k) ?? 0) + v);
  }
  return out;
}
const top = (m: Map<string, number>, n: number) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
const monthLabel = (ym: string) => monthShort(Number(ym.slice(5)));

/* ---------- 25. Waterfall ---------- */
export type StepKind = "base" | "pos" | "neg" | "end";
export interface WaterfallModel { steps: { label: string; value: number; kind: StepKind }[] }
export const SAMPLE_WATERFALL: WaterfallModel = {
  steps: ([[vt("Đầu kỳ"), 6200, "base"], [vt("Lương"), 3400, "pos"], [vt("Thưởng"), 900, "pos"], [vt("Thuê nhà"), -2100, "neg"], [vt("Ăn uống"), -1250, "neg"], [vt("Đầu tư"), -1800, "neg"], [vt("Cuối kỳ"), 5350, "end"]] as const).map(([l, v, k]) => ({ label: l, value: v, kind: k })),
};
/** Giao dịch tháng này gộp theo danh mục (có loại thì theo loại, không thì theo dấu); đầu kỳ cấu hình tay. */
export function waterfallModel(items: CollectionItem[], today: string, o: { dateProp: string; amountProp: string; categoryProp: string; typeProp: string; incomeValues: string[]; opening: number }): WaterfallModel {
  const month = today.slice(0, 7);
  const income = new Set(o.incomeValues.map((v) => v.trim().toLowerCase()));
  const sums = new Map<string, number>();
  for (const it of items) {
    const day = itemDay(it, o.dateProp);
    const a = readNum(it, o.amountProp);
    if (!day || day.slice(0, 7) !== month || a === null) continue;
    const t = o.typeProp ? propStr(it.properties?.[o.typeProp]).trim().toLowerCase() : "";
    const signed = t ? (income.has(t) ? Math.abs(a) : -Math.abs(a)) : a;
    const cat = label(it, o.categoryProp) || vt("Khác");
    sums.set(cat, (sums.get(cat) ?? 0) + signed);
  }
  return waterfallFromSums(sums, o.opening);
}
/** Tổng có dấu theo danh mục → các bước (lớn trước, bỏ 0) giữa Đầu kỳ và Cuối kỳ. */
export function waterfallFromSums(sums: Map<string, number>, opening: number): WaterfallModel {
  const o = { opening };
  const mid = [...sums.entries()].filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1]);
  const end = mid.reduce((a, [, v]) => a + v, o.opening);
  return {
    steps: [
      { label: vt("Đầu kỳ"), value: o.opening, kind: "base" },
      ...mid.map(([l, v]): WaterfallModel["steps"][number] => ({ label: l, value: v, kind: v >= 0 ? "pos" : "neg" })),
      { label: vt("Cuối kỳ"), value: end, kind: "end" },
    ],
  };
}
/** Đoạn from→to của từng bước (y prototype). */
export function waterfallSpans(steps: WaterfallModel["steps"]): { from: number; to: number }[] {
  let run = 0;
  return steps.map((s) => {
    if (s.kind === "base" || s.kind === "end") {
      run = s.value;
      return { from: 0, to: s.value };
    }
    const from = run;
    run += s.value;
    return { from, to: run };
  });
}

/* ---------- 26/32. Chuỗi theo tháng × nhóm (stacked area, ribbon) ---------- */
export interface GroupSeries { periods: string[]; series: { name: string; values: number[] }[] }
/** `months` tháng gần nhất; series = `n` nhóm có tổng lớn nhất. */
export function monthlyGroups(items: CollectionItem[], today: string, o: { dateProp: string; groupProp: string; valueProp: string; months: number; n: number }): GroupSeries {
  const months = lastMonths(today, o.months);
  const inRange = items.filter((it) => months.includes((itemDay(it, o.dateProp) ?? "").slice(0, 7)));
  const names = top(sumBy(inRange, (it) => label(it, o.groupProp) || null, o.valueProp), o.n);
  return {
    periods: months.map(monthLabel),
    series: names.map((name) => {
      const by = sumBy(inRange.filter((it) => label(it, o.groupProp) === name), (it) => (itemDay(it, o.dateProp) ?? "").slice(0, 7), o.valueProp);
      return { name, values: months.map((m) => by.get(m) ?? 0) };
    }),
  };
}
export const SAMPLE_RIBBON: { periods: string[]; cats: { name: string; ranks: number[] }[] } = {
  periods: [monthShort(1), monthShort(2), monthShort(3), monthShort(4), monthShort(5)],
  cats: [{ name: vt("Sản phẩm A"), ranks: [1, 1, 2, 1, 1] }, { name: vt("Sản phẩm B"), ranks: [2, 3, 1, 2, 3] }, { name: vt("Sản phẩm C"), ranks: [3, 2, 3, 4, 2] }, { name: vt("Sản phẩm D"), ranks: [4, 4, 4, 3, 4] }],
};
/** Thứ hạng (1 = lớn nhất) của mỗi nhóm trong từng kỳ. */
export function ribbonModel(g: GroupSeries): typeof SAMPLE_RIBBON {
  const ranks = g.series.map(() => [] as number[]);
  g.periods.forEach((_, p) => {
    const order = g.series.map((s, i) => [s.values[p], i] as [number, number]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    order.forEach(([, i], r) => ranks[i].push(r + 1));
  });
  return { periods: g.periods, cats: g.series.map((s, i) => ({ name: s.name, ranks: ranks[i] })) };
}

/* ---------- 27. Combo ---------- */
export interface ComboModel { periods: string[]; bars: number[]; line: number[] }
export const SAMPLE_COMBO: ComboModel = { periods: [monthShort(2), monthShort(3), monthShort(4), monthShort(5), monthShort(6), monthShort(7)], bars: [42, 55, 48, 63, 58, 71], line: [3.2, 3.6, 3.1, 4.2, 3.9, 4.6] };
/** 6 tháng: cột = tổng `barProp`, đường = trung bình `lineProp`. */
export function comboModel(items: CollectionItem[], today: string, o: { dateProp: string; barProp: string; lineProp: string }): ComboModel {
  const months = lastMonths(today, 6);
  const month = (it: CollectionItem) => (itemDay(it, o.dateProp) ?? "").slice(0, 7);
  const bars = sumBy(items, month, o.barProp);
  const lineSum = sumBy(items, month, o.lineProp);
  const lineCnt = sumBy(items.filter((it) => readNum(it, o.lineProp) !== null), month, "");
  return {
    periods: months.map(monthLabel),
    bars: months.map((m) => bars.get(m) ?? 0),
    line: months.map((m) => (lineCnt.get(m) ? Math.round(((lineSum.get(m) ?? 0) / lineCnt.get(m)!) * 100) / 100 : 0)),
  };
}

/* ---------- 28. Heat calendar 18 tuần ---------- */
export interface HeatCalModel { cells: (number | null)[][]; months: { col: number; text: string }[] }
export const SAMPLE_HEATCAL: HeatCalModel = (() => {
  const r = rng(42);
  const cells = Array.from({ length: 18 }, () => Array.from({ length: 7 }, () => Math.pow(r(), 1.6)));
  return { cells, months: ["Th1", "Th2", "Th3", "Th4"].map((text, i) => ({ col: i * 4.4, text })) };
})();
/** 18 cột tuần (CN→T7 như prototype), ô = tổng ngày ÷ ngày lớn nhất; ngày tương lai = null. */
export function heatCalModel(items: CollectionItem[], today: string, o: { dateProp: string; valueProp: string }): HeatCalModel {
  return heatCalFromSums(sumBy(items, (it) => itemDay(it, o.dateProp), o.valueProp), today);
}
/** Tổng theo ngày (YYYY-MM-DD) → lưới 18 tuần. */
export function heatCalFromSums(sums: Map<string, number>, today: string): HeatCalModel {
  const dow = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)).getDay();
  const start = addDays(today, -dow - 17 * 7);
  const mx = Math.max(1, ...[...sums.values()]);
  const months: HeatCalModel["months"] = [];
  const cells = Array.from({ length: 18 }, (_, w) => {
    const first = addDays(start, w * 7);
    if (w === 0 || first.slice(5, 7) !== addDays(first, -7).slice(5, 7)) months.push({ col: w, text: vt("Th{n}", { n: Number(first.slice(5, 7)) }) });
    return Array.from({ length: 7 }, (_, d) => {
      const day = addDays(first, d);
      return day > today ? null : (sums.get(day) ?? 0) / mx;
    });
  });
  return { cells, months };
}

/* ---------- 29. Heat matrix giờ × ngày ---------- */
export const MATRIX_COLS = ["00h", "04h", "08h", "12h", "16h", "20h"];
export const MATRIX_ROWS = [0, 1, 2, 3, 4, 5, 6].map(weekdayShort);
export const SAMPLE_MATRIX: number[][] = (() => {
  const r = rng(11);
  return MATRIX_ROWS.map(() => MATRIX_COLS.map(() => r()));
})();
/** Đếm (hoặc cộng `valueProp`) theo thứ × khung 4 giờ, chia cho ô lớn nhất. Giờ: `timeProp` hoặc phần giờ của ngày. */
export function heatMatrixModel(items: CollectionItem[], o: { dateProp: string; timeProp: string; valueProp: string }): number[][] | null {
  return heatMatrixFrom(items.map((it) => ({ day: itemDay(it, o.dateProp), time: it.properties?.[o.timeProp], date: it.properties?.[o.dateProp], v: o.valueProp ? readNum(it, o.valueProp) : 1 })));
}
/** Từng mục (ngày, giờ riêng, ngày-giờ, giá trị) → ma trận thứ × khung 4 giờ chia ô lớn nhất; giờ: `time` hoặc phần giờ của `date`. */
export function heatMatrixFrom(entries: { day: string | null; time: unknown; date: unknown; v: number | null }[]): number[][] | null {
  const m = MATRIX_ROWS.map(() => MATRIX_COLS.map(() => 0));
  let any = false;
  for (const { day, time, date, v } of entries) {
    const t = parseHm(time) ?? parseHm(propStr(date).replace(/^\d{4}-\d{2}-\d{2}[T ]?/, ""));
    if (!day || t === null || v === null) continue;
    const row = (new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)).getDay() + 6) % 7;
    m[row][Math.min(5, Math.floor(t / 240))] += v;
    any = true;
  }
  if (!any) return null;
  const mx = Math.max(...m.flat()) || 1;
  return m.map((r) => r.map((v) => v / mx));
}

/* ---------- 31. Treemap ---------- */
export interface TreeRect { x: number; y: number; w: number; h: number; label: string; pct: string; color: number }
export const SAMPLE_TREEMAP: TreeRect[] = [
  [0, 0, 150, 100, vt("Kỹ thuật"), "32%"], [150, 0, 150, 60, vt("Sản phẩm"), "19%"], [150, 60, 90, 40, vt("Bán hàng"), "12%"], [240, 60, 60, 40, "CSKH", "8%"],
  [0, 100, 90, 70, "Marketing", "14%"], [90, 100, 110, 70, vt("Vận hành"), "10%"], [200, 100, 100, 70, vt("Khác"), "5%"],
].map(([x, y, w, h, l, p], i) => ({ x: +x, y: +y, w: +w, h: +h, label: String(l), pct: String(p), color: i }));
/** Lá = (cha[/con]) gộp tổng; tô màu theo cha; xếp kiểu squarified trong khung 300×170. */
export function treemapModel(items: CollectionItem[], o: { groupProp: string; subProp: string; valueProp: string }): TreeRect[] {
  const leaves = sumBy(items, (it) => {
    const g = label(it, o.groupProp);
    if (!g) return null;
    const s = o.subProp ? label(it, o.subProp) : "";
    return s ? `${g}\u0000${s}` : g;
  }, o.valueProp);
  const entries = [...leaves.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (!total) return [];
  const parents: string[] = [];
  const nodes = entries.map(([k, v]) => {
    const [g, s] = k.split("\u0000");
    if (!parents.includes(g)) parents.push(g);
    return { label: s ? `${g} · ${s}` : g, v, color: parents.indexOf(g), pct: `${Math.round((v / total) * 100)}%` };
  });
  return squarify(nodes, 0, 0, 300, 170);
}
function worst(row: number[], side: number): number {
  const s = row.reduce((a, b) => a + b, 0);
  return Math.max(...row.map((r) => Math.max((side * side * r) / (s * s), (s * s) / (side * side * r))));
}
/** Squarified treemap (Bruls et al.) — diện tích tỉ lệ giá trị. */
export function squarify(nodes: { label: string; v: number; color: number; pct: string }[], x: number, y: number, w: number, hgt: number): TreeRect[] {
  const total = nodes.reduce((a, n) => a + n.v, 0);
  const area = nodes.map((n) => (n.v / total) * w * hgt);
  const out: TreeRect[] = [];
  let i = 0;
  while (i < nodes.length) {
    const side = Math.min(w, hgt);
    let row = [area[i]];
    let j = i + 1;
    while (j < nodes.length && worst([...row, area[j]], side) <= worst(row, side)) row = [...row, area[j++]];
    const s = row.reduce((a, b) => a + b, 0);
    const thick = s / side;
    let off = 0;
    row.forEach((a, k) => {
      const len = a / thick;
      const n = nodes[i + k];
      out.push(w >= hgt ? { x, y: y + off, w: thick, h: len, label: n.label, pct: n.pct, color: n.color } : { x: x + off, y, w: len, h: thick, label: n.label, pct: n.pct, color: n.color });
      off += len;
    });
    if (w >= hgt) {
      x += thick;
      w -= thick;
    } else {
      y += thick;
      hgt -= thick;
    }
    i = j;
  }
  return out;
}
