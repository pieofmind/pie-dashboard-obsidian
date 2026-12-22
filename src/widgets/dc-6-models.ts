// Data & Charts — model THUẦN cho 6 thẻ 40–45 (sunburst, slicer, sankey, narrative, action, R/Python).
// Mỗi `xxxModel()` biến bản ghi vault thành đúng hình dữ liệu renderer cần; `SAMPLE_*` là số của
// prototype (hiện khi CHƯA gắn nguồn). Không Obsidian/DOM → test được trong Node.

import { addDays } from "../data/day-series";
import { formatMeasure } from "../data/format-number";
import type { CollectionItem, FilterClause } from "../data/source-types";
import { itemDay, readNum } from "../data/day-series";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/** Nhãn của property (mảng → nối phẩy, rỗng → "—"). */
function propText(it: CollectionItem, prop: string): string {
  if (!prop || prop === "title") return it.title;
  const v = it.properties?.[prop];
  if (Array.isArray(v)) return v.map(String).join(", ") || "—";
  return v === undefined || v === null || toText(v).trim() === "" ? "—" : toText(v).trim();
}
/** Property dạng list → các giá trị riêng (bỏ trùng); còn lại → [propText]. */
function propTexts(it: CollectionItem, prop: string): string[] {
  const v = prop && prop !== "title" ? it.properties?.[prop] : undefined;
  if (!Array.isArray(v)) return [propText(it, prop)];
  const out = [...new Set(v.map((x) => String(x).trim()).filter(Boolean))];
  return out.length ? out : ["—"];
}
/** Giá trị số của bản ghi: `valueProp` rỗng → đếm 1; thiếu số → null (bỏ). */
export function weight(it: CollectionItem, valueProp: string): number | null {
  return valueProp ? readNum(it, valueProp) : 1;
}

/* ---------- 40. Sunburst: cha → con ---------- */
export interface SunGroup { n: string; v: number; ch: [string, number][] }
export const SAMPLE_SUNBURST: SunGroup[] = [
  { n: vt("Sản phẩm"), v: 46, ch: [[vt("Phần cứng"), 26], [vt("Phần mềm"), 20]] },
  { n: vt("Dịch vụ"), v: 33, ch: [[vt("Tư vấn"), 18], [vt("Hỗ trợ"), 15]] },
  { n: vt("Khác"), v: 21, ch: [[vt("Đào tạo"), 12], [vt("Cho thuê"), 9]] },
];
/** Gộp theo 2 tầng property; nhóm cha xếp giảm dần, tối đa 6 (phần dư gộp "Khác"). `v` = % tổng (làm tròn). */
export function sunburstModel(items: CollectionItem[], o: { parentProp: string; childProp: string; valueProp: string }): SunGroup[] {
  const acc = new Map<string, Map<string, number>>();
  let total = 0;
  for (const it of items) {
    const w = weight(it, o.valueProp);
    if (w === null || w <= 0) continue;
    const p = propText(it, o.parentProp);
    const c = propText(it, o.childProp);
    const m = acc.get(p) ?? new Map<string, number>();
    m.set(c, (m.get(c) ?? 0) + w);
    acc.set(p, m);
    total += w;
  }
  if (!total) return [];
  const groups = [...acc.entries()]
    .map(([n, m]) => ({ n, sum: [...m.values()].reduce((a, b) => a + b, 0), ch: [...m.entries()].sort((a, b) => b[1] - a[1]) }))
    .sort((a, b) => b.sum - a.sum);
  const top = groups.slice(0, 5);
  if (groups.length > 5) {
    const rest = groups.slice(5);
    top.push({ n: vt("Khác"), sum: rest.reduce((a, g) => a + g.sum, 0), ch: rest.map((g) => [g.n, g.sum] as [string, number]) });
  }
  return top.map((g) => ({ n: g.n, v: Math.round((g.sum / total) * 100), ch: g.ch.map(([n, v]) => [n, v] as [string, number]) }));
}

/* ---------- 41. Slicer: 3 nhóm lọc → FilterClause ---------- */
export interface SlicerState { chips: string[]; checks: string[]; days: number | null }
/** Giá trị distinct (property mảng → từng phần tử), sort alphabet, tối đa `max`. */
export function distinctOf(items: CollectionItem[], prop: string, max = 12): string[] {
  const set = new Set<string>();
  for (const it of items) {
    const raw = it.properties?.[prop];
    for (const v of Array.isArray(raw) ? raw : [raw]) {
      const s = v === undefined || v === null ? "" : String(v).trim();
      if (s) set.add(s);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b)).slice(0, max);
}
/** Thanh trượt 0..100 → số ngày gần nhất; 100 = không giới hạn (null). */
export function sliderDays(pos: number): number | null {
  if (pos >= 100) return null;
  return Math.max(1, Math.round(1 + (pos / 100) * 364));
}
export function daysToSlider(days: number | null): number {
  return days === null ? 100 : Math.round(((days - 1) / 364) * 100);
}
/** Trạng thái → clause của CHÍNH widget (thay thế cả nhóm qua setFilterGroup). Rỗng = gỡ lọc. */
export function slicerClauses(s: SlicerState, o: { chipProp: string; checkProp: string; dateProp: string }, today: string): FilterClause[] {
  const out: FilterClause[] = [];
  if (o.chipProp && s.chips.length) out.push({ property: o.chipProp, op: "in", value: [...s.chips] });
  if (o.checkProp && s.checks.length) out.push({ property: o.checkProp, op: "in", value: [...s.checks] });
  if (o.dateProp && s.days !== null) {
    out.push({ property: o.dateProp, op: "gte", value: addDaysYmd(today, -(s.days - 1)) });
    out.push({ property: o.dateProp, op: "lte", value: today });
  }
  return out;
}
/** Đọc ngược trạng thái từ clause đã lưu (rerender không mất lựa chọn). */
export function slicerFromClauses(cl: FilterClause[], o: { chipProp: string; checkProp: string; dateProp: string }, today: string): SlicerState {
  const vals = (p: string) => {
    const c = cl.find((x) => x.property === p && x.op === "in");
    return c ? (Array.isArray(c.value) ? c.value : [c.value]).map(String) : [];
  };
  const gte = cl.find((x) => x.property === o.dateProp && x.op === "gte");
  const days = gte ? Math.round((Date.parse(today) - Date.parse(String(gte.value))) / 864e5) + 1 : null;
  return { chips: o.chipProp ? vals(o.chipProp) : [], checks: o.checkProp ? vals(o.checkProp) : [], days };
}
export function addDaysYmd(ymd: string, n: number): string {
  return addDays(ymd, n);
}
/** "2026-07-01" → "01/07". */
export const ddmm = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

/* ---------- 42. Sankey: nguồn → đích ---------- */
export interface SankeyModel { src: [string, number][]; dst: [string, number][]; flows: number[][] }
export const SAMPLE_SANKEY: SankeyModel = {
  src: [[vt("Trực tiếp"), 60], ["Online", 90], [vt("Đại lý"), 50]],
  dst: [[vt("Chốt"), 110], [vt("Rớt"), 90]],
  flows: [60, 90, 50].map((v) => [v * 0.55, v * 0.45]),
};
/** Gom bản ghi theo (nguồn, đích). Tối đa 5 nguồn / 4 đích (phần dư gộp "Khác"), xếp theo tổng giảm dần. */
export function sankeyModel(items: CollectionItem[], o: { fromProp: string; toProp: string; valueProp: string }): SankeyModel {
  const pairs: [string, string, number][] = [];
  for (const it of items) {
    const w = weight(it, o.valueProp);
    if (w === null || w <= 0) continue;
    // List → chia đều trọng số cho từng cặp để tổng dòng chảy không bị nhân lên.
    const from = propTexts(it, o.fromProp), to = propTexts(it, o.toProp);
    for (const f of from) for (const t of to) pairs.push([f, t, w / (from.length * to.length)]);
  }
  return sankeyFromPairs(pairs);
}
/** Cặp (nguồn, đích, trọng số) → 5 nguồn / 4 đích (dư gộp "Khác"), xếp theo tổng giảm dần. */
export function sankeyFromPairs(pairs: [string, string, number][]): SankeyModel {
  const rank = (idx: 0 | 1, max: number) => {
    const tot = new Map<string, number>();
    pairs.forEach((p) => tot.set(p[idx], (tot.get(p[idx]) ?? 0) + p[2]));
    const sorted = [...tot.entries()].sort((a, b) => b[1] - a[1]);
    const keep = sorted.slice(0, max - (sorted.length > max ? 1 : 0)).map((e) => e[0]);
    return (k: string) => (keep.includes(k) ? k : vt("Khác"));
  };
  const fs = rank(0, 5);
  const fd = rank(1, 4);
  const srcNames: string[] = [];
  const dstNames: string[] = [];
  const cell = new Map<string, number>();
  pairs.forEach(([s0, d0, w]) => {
    const s = fs(s0);
    const d = fd(d0);
    if (!srcNames.includes(s)) srcNames.push(s);
    if (!dstNames.includes(d)) dstNames.push(d);
    cell.set(`${s}\u0000${d}`, (cell.get(`${s}\u0000${d}`) ?? 0) + w);
  });
  const sum = (names: string[], f: (n: string) => number) => names.map((n) => [n, f(n)] as [string, number]).sort((a, b) => b[1] - a[1]);
  const src = sum(srcNames, (s) => dstNames.reduce((a, d) => a + (cell.get(`${s}\u0000${d}`) ?? 0), 0));
  const dst = sum(dstNames, (d) => srcNames.reduce((a, s) => a + (cell.get(`${s}\u0000${d}`) ?? 0), 0));
  return { src, dst, flows: src.map(([s]) => dst.map(([d]) => cell.get(`${s}\u0000${d}`) ?? 0)) };
}

/* ---------- 43. Smart narrative: câu tóm tắt tất định ---------- */
/** Đoạn câu: t = chữ thường, hl = số nhấn (màu accent), b = tên đậm. */
export type Seg = { k: "t" | "hl" | "b"; s: string };
export const SAMPLE_NARRATIVE: Seg[] = [
  { k: "t", s: vt("Doanh thu tháng đạt ") }, { k: "hl", s: "₫8.42B" }, { k: "t", s: vt(", tăng ") }, { k: "hl", s: "+12%" },
  { k: "t", s: vt(" so với kỳ trước và vượt mục tiêu ") }, { k: "hl", s: "₫9B" }, { k: "t", s: vt(" tới ") }, { k: "hl", s: "94%" },
  { k: "t", s: vt(". Khu vực ") }, { k: "b", s: vt("Miền Nam") }, { k: "t", s: vt(" đóng góp lớn nhất với ") }, { k: "hl", s: "42%" },
  { k: "t", s: vt(", trong khi ") }, { k: "b", s: vt("Miền Trung") }, { k: "t", s: vt(" giảm ") }, { k: "hl", s: "4%" },
  { k: "t", s: vt(" — điểm cần lưu ý. Kênh ") }, { k: "b", s: vt("giới thiệu") }, { k: "t", s: vt(" có tỉ lệ chốt cao nhất ") },
  { k: "hl", s: "2.4×" }, { k: "t", s: vt(" so với trung bình.") },
];
/**
 * Tóm tắt tháng chứa `today` so với tháng trước: tổng, % đổi, % mục tiêu (nếu có), nhóm đóng góp
 * lớn nhất, nhóm giảm mạnh nhất. Không có số tháng này → [] (renderer hiện dòng trống).
 */
export function narrativeModel(items: CollectionItem[], today: string, o: { label: string; valueProp: string; dateProp: string; groupProp: string; target: number | null }): Seg[] {
  const cur = today.slice(0, 7);
  const prevD = new Date(Date.UTC(+cur.slice(0, 4), +cur.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const byMonth = (m: string) => items.filter((it) => (itemDay(it, o.dateProp) ?? "").slice(0, 7) === m);
  const total = (list: CollectionItem[]) => list.reduce((a, it) => a + (weight(it, o.valueProp) ?? 0), 0);
  const nowItems = byMonth(cur);
  if (!nowItems.length) return [];
  const now = total(nowItems);
  const prev = total(byMonth(prevD));
  const seg: Seg[] = [{ k: "t", s: vt("{label} tháng này đạt ", { label: o.label }) }, { k: "hl", s: formatMeasure(now) }];
  if (prev > 0) {
    const pct = Math.round(((now - prev) / prev) * 100);
    seg.push({ k: "t", s: pct >= 0 ? vt(", tăng ") : vt(", giảm ") }, { k: "hl", s: `${pct >= 0 ? "+" : ""}${pct}%` }, { k: "t", s: vt(" so với tháng trước") });
  }
  if (o.target && o.target > 0) {
    seg.push({ k: "t", s: vt(" và đạt ") }, { k: "hl", s: `${Math.round((now / o.target) * 100)}%` }, { k: "t", s: vt(" mục tiêu ") }, { k: "hl", s: formatMeasure(o.target) });
  }
  seg.push({ k: "t", s: "." });
  if (o.groupProp) seg.push(...groupSegs(nowItems, byMonth(prevD), o, now));
  return seg;
}
function groupSegs(nowItems: CollectionItem[], prevItems: CollectionItem[], o: { valueProp: string; groupProp: string }, now: number): Seg[] {
  const sumBy = (list: CollectionItem[]) => {
    const m = new Map<string, number>();
    list.forEach((it) => m.set(propText(it, o.groupProp), (m.get(propText(it, o.groupProp)) ?? 0) + (weight(it, o.valueProp) ?? 0)));
    return m;
  };
  const a = sumBy(nowItems);
  const b = sumBy(prevItems);
  const top = [...a.entries()].sort((x, y) => y[1] - x[1])[0];
  const out: Seg[] = [];
  if (top && now > 0) out.push({ k: "t", s: vt(" Nhóm ") }, { k: "b", s: top[0] }, { k: "t", s: vt(" đóng góp lớn nhất với ") }, { k: "hl", s: `${Math.round((top[1] / now) * 100)}%` });
  const drops = [...b.entries()]
    .filter(([g, v]) => v > 0 && (a.get(g) ?? 0) < v)
    .map(([g, v]) => [g, Math.round((((a.get(g) ?? 0) - v) / v) * 100)] as [string, number])
    .sort((x, y) => x[1] - y[1]);
  if (drops.length) out.push({ k: "t", s: top ? vt(", trong khi ") : vt(" Nhóm ") }, { k: "b", s: drops[0][0] }, { k: "t", s: vt(" giảm ") }, { k: "hl", s: `${Math.abs(drops[0][1])}%` }, { k: "t", s: vt(" — điểm cần lưu ý.") });
  else if (out.length) out.push({ k: "t", s: "." });
  return out;
}

/* ---------- 45. R / Python visual: scatter + hồi quy tuyến tính ---------- */
/** rng() của prototype (LCG) — để số mẫu y hệt. */
export function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}
/** 40 điểm mẫu của prototype (x 0..1, y = sin + nhiễu). */
export const SAMPLE_CODE_POINTS: [number, number][] = (() => {
  const r = rng(19);
  return Array.from({ length: 40 }, (_, i) => [i / 39, 0.5 + Math.sin(i / 5) * 0.28 + (r() - 0.5) * 0.12] as [number, number]);
})();
export interface RegModel { pts: [number, number][]; slope: number; intercept: number; r: number }
/** Cặp (x, y) số từ 2 property; hồi quy bình phương tối thiểu + hệ số tương quan Pearson. < 2 điểm → null. */
export function regressionModel(items: CollectionItem[], o: { xProp: string; yProp: string }): RegModel | null {
  const pts: [number, number][] = [];
  for (const it of items) {
    const x = readNum(it, o.xProp);
    const y = readNum(it, o.yProp);
    if (x !== null && y !== null) pts.push([x, y]);
  }
  return regressionOf(pts);
}
/** Hồi quy bình phương tối thiểu + Pearson r trên các điểm; < 2 điểm hoặc x không đổi → null. */
export function regressionOf(pts: [number, number][]): RegModel | null {
  if (pts.length < 2) return null;
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [x, y] of pts) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  return { pts, slope, intercept: my - slope * mx, r: syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy) };
}
