// Data & Charts nhóm 5 (thẻ 33–39): model THUẦN cho pivot, bảng thanh, bảng nhiệt, tile map,
// cây phân tích, yếu tố ảnh hưởng, phễu. `SAMPLE_*` = số prototype (hiện khi CHƯA gắn nguồn).

import type { CollectionItem } from "../data/source-types";
import { readDone, readNum } from "../data/day-series";
import { readLabel, readLabels } from "./dc-kit";
import { vt, weekdayShort } from "../i18n";

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const natural = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true });

/* ---------- 33. Ma trận (pivot) ---------- */
/** `*Texts` = chữ từng ô theo Định dạng số của widget (dữ liệu thật); thiếu = mẫu, in số nhóm nghìn. */
export interface PivotModel { cols: string[]; groups: { g: string; sub: [string, number[]][]; tot: number[]; subTexts?: string[][]; totTexts?: string[] }[]; grand: number[]; grandTexts?: string[] }
/** Gắn chữ đã định dạng cho mọi ô của ma trận (không đổi số). */
export function pivotTexts(m: PivotModel, fmt: (n: number) => string): PivotModel {
  return {
    ...m,
    groups: m.groups.map((g) => ({ ...g, subTexts: g.sub.map(([, v]) => v.map(fmt)), totTexts: g.tot.map(fmt) })),
    grandTexts: m.grand.map(fmt),
  };
}
export const SAMPLE_PIVOT: PivotModel = {
  cols: ["Q1", "Q2", "Q3", "Q4", vt("Tổng")],
  groups: [
    { g: vt("Miền Bắc"), sub: [["Laptop", [42, 48, 51, 60, 201]], [vt("Phụ kiện"), [18, 20, 22, 25, 85]]], tot: [60, 68, 73, 85, 286] },
    { g: vt("Miền Nam"), sub: [["Laptop", [55, 60, 58, 70, 243]], [vt("Phụ kiện"), [22, 24, 26, 30, 102]]], tot: [77, 84, 84, 100, 345] },
  ],
  grand: [137, 152, 157, 185, 631],
};
/** Nhóm hàng = groupProp, hàng con = subProp, cột = colProp (sắp tự nhiên), ô = tổng valueProp; thêm cột + dòng "Tổng". */
export function pivotModel(items: CollectionItem[], o: { groupProp: string; subProp: string; colProp: string; valueProp: string }): PivotModel {
  const cells = new Map<string, Map<string, Map<string, number>>>();
  const colSet = new Set<string>();
  for (const it of items) {
    const v = readNum(it, o.valueProp);
    if (v === null) continue;
    const g = readLabel(it, o.groupProp);
    const s = readLabel(it, o.subProp);
    const col = readLabel(it, o.colProp);
    colSet.add(col);
    if (!cells.has(g)) cells.set(g, new Map());
    const subs = cells.get(g)!;
    if (!subs.has(s)) subs.set(s, new Map());
    subs.get(s)!.set(col, (subs.get(s)!.get(col) ?? 0) + v);
  }
  const cols = [...colSet].sort(natural);
  const groups = [...cells].map(([g, subs]) => {
    const sub = [...subs].map(([s, m]) => {
      const vals = cols.map((c) => m.get(c) ?? 0);
      return [s, [...vals, sum(vals)]] as [string, number[]];
    });
    const tot = cols.map((_, i) => sum(sub.map(([, v]) => v[i])));
    return { g, sub, tot: [...tot, sum(tot)] };
  });
  const grand = [...cols, vt("Tổng")].map((_, i) => sum(groups.map((g) => g.tot[i])));
  return { cols: [...cols, vt("Tổng")], groups, grand };
}

/* ---------- 34. Bảng thanh dữ liệu ---------- */
export interface DataBarModel { rows: { label: string; value: number; delta: string; /** Chữ giá trị theo Định dạng số của widget (dữ liệu thật); thiếu = in số nhóm nghìn. */ text?: string }[] }
/** Tổng valueProp theo nhãn; Δ = trung bình deltaProp (số %) của nhóm, thiếu → "—". */
export function dataBarModel(items: CollectionItem[], o: { labelProp: string; valueProp: string; deltaProp: string }): DataBarModel {
  const acc = new Map<string, { value: number; deltas: number[] }>();
  for (const it of items) {
    const v = readNum(it, o.valueProp);
    if (v === null) continue;
    const label = readLabel(it, o.labelProp);
    const row = acc.get(label) ?? { value: 0, deltas: [] };
    row.value += v;
    const d = o.deltaProp ? readNum(it, o.deltaProp) : null;
    if (d !== null) row.deltas.push(d);
    acc.set(label, row);
  }
  return {
    rows: [...acc].map(([label, r]) => {
      const d = r.deltas.length ? Math.round(sum(r.deltas) / r.deltas.length) : null;
      return { label, value: r.value, delta: d === null ? "—" : `${d > 0 ? "+" : ""}${d}%` };
    }),
  };
}

/* ---------- 35. Bảng nhiệt điều kiện ---------- */
export interface HeatTableModel { cols: string[]; rows: { label: string; values: (number | null)[]; /** Chữ đã định dạng theo widget (dữ liệu thật); thiếu = mẫu, in số làm tròn. */ texts?: string[] }[] }
export const SAMPLE_HEATTABLE: HeatTableModel = {
  cols: [0, 1, 2, 3, 4].map(weekdayShort),
  rows: [[vt("Đơn hàng"), [0.9, 0.7, 0.5, 0.85, 0.95]], [vt("Doanh thu"), [0.6, 0.8, 0.4, 0.7, 0.9]], [vt("Hoàn tất"), [0.75, 0.5, 0.3, 0.6, 0.8]], [vt("Hài lòng"), [0.85, 0.9, 0.7, 0.88, 0.92]]].map(([label, v]) => ({ label: String(label), values: (v as number[]).map((x) => x * 100) })),
};
/** Hàng = chỉ số (property số), cột = giá trị colProp (sắp tự nhiên), ô = trung bình chỉ số trong cột. */
export function heatTableModel(items: CollectionItem[], o: { colProp: string; metrics: { prop: string; label: string }[] }): HeatTableModel {
  const cols = [...new Set(items.map((it) => readLabel(it, o.colProp)))].sort(natural);
  return {
    cols,
    rows: o.metrics.map((m) => ({
      label: m.label,
      values: cols.map((c) => {
        const vs = items.filter((it) => readLabel(it, o.colProp) === c).map((it) => readNum(it, m.prop)).filter((v): v is number => v !== null);
        return vs.length ? sum(vs) / vs.length : null;
      }),
    })),
  };
}
/** Mẫu số tô màu từng hàng: mẫu prototype thang 100; dữ liệu thật = max của hàng (ô lớn nhất đậm nhất). */
export function heatScale(m: HeatTableModel, sample: boolean): number[] {
  return m.rows.map((r) => (sample ? 100 : Math.max(0, ...r.values.map((v) => v ?? 0)) || 1));
}

/* ---------- 36. Tile map ---------- */
/** Ô lưới 5×6 của prototype: [cột, hàng, mã, tên đầy đủ]. */
export const MAP_TILES: [number, number, string, string][] = [
  [2, 0, "HN", vt("Hà Nội")], [3, 0, "HP", vt("Hải Phòng")], [1, 1, vt("ĐB"), vt("Điện Biên")], [2, 1, "BN", vt("Bắc Ninh")], [3, 1, "QN", vt("Quảng Ninh")],
  [2, 2, "TH", vt("Thanh Hóa")], [3, 2, "NA", vt("Nghệ An")], [2, 3, vt("ĐN"), vt("Đà Nẵng")], [3, 3, "KH", vt("Khánh Hòa")], [1, 4, "BD", vt("Bình Dương")],
  [2, 4, "HCM", vt("Hồ Chí Minh")], [3, 4, "VT", vt("Vũng Tàu")], [1, 5, "CT", vt("Cần Thơ")], [2, 5, "CM", vt("Cà Mau")],
];
export interface MapModel { level: Record<string, number>; others: { label: string; value: number; /** Chữ theo Định dạng số của widget (dữ liệu thật); thiếu = in số nhóm nghìn. */ text?: string }[] }
export const SAMPLE_MAP: MapModel = { level: { HN: 0.9, HP: 0.6, ĐB: 0.4, BN: 0.55, QN: 0.5, TH: 0.45, NA: 0.35, ĐN: 0.7, KH: 0.5, BD: 0.85, HCM: 1, VT: 0.6, CT: 0.5, CM: 0.3 }, others: [] };
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/^(tp\.?|thanh pho)\s*/, "").replace(/[^a-z0-9]/g, "");
/** Mã ô cho tên vùng (mã "HN"/"HCM" hoặc tên "Hà Nội", "TP.HCM", "TP. Hồ Chí Minh"…); không khớp → null. */
export function tileCode(region: string): string | null {
  const n = norm(region);
  if (n === "hcm" || n === "saigon") return "HCM";
  const t = MAP_TILES.find(([, , code, name]) => norm(code) === n || norm(name) === n);
  return t ? t[2] : null;
}
/** Tổng valueProp theo vùng; mức tô = giá trị / max; vùng ngoài lưới → danh sách `others`. */
export function mapModel(items: CollectionItem[], o: { regionProp: string; valueProp: string }): MapModel {
  return mapFrom(items.map((it) => ({ region: readLabel(it, o.regionProp), v: readNum(it, o.valueProp) })));
}
/** (vùng, số) → mức tô theo mã ô + danh sách vùng ngoài lưới. */
export function mapFrom(entries: { region: string; v: number | null }[]): MapModel {
  const byCode = new Map<string, number>();
  const others = new Map<string, number>();
  for (const { region, v } of entries) {
    if (v === null) continue;
    const code = tileCode(region);
    const target = code ? byCode : others;
    const key = code ?? region;
    target.set(key, (target.get(key) ?? 0) + v);
  }
  const mx = Math.max(0, ...byCode.values());
  const level: Record<string, number> = {};
  byCode.forEach((v, k) => (level[k] = mx > 0 ? v / mx : 0));
  return { level, others: [...others].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value) };
}

/* ---------- 37. Cây phân tích ---------- */
export interface DecompModel { root: string; total: number; children: { label: string; value: number; pct: number }[] }
export const SAMPLE_DECOMP: DecompModel = { root: vt("Tổng doanh thu"), total: 8.4e9, children: [[vt("Miền Bắc"), 3.1e9, 37], [vt("Miền Trung"), 1.8e9, 21], [vt("Miền Nam"), 3.5e9, 42]].map(([label, value, pct]) => ({ label: String(label), value: Number(value), pct: Number(pct) })) };
/** Gốc = tổng valueProp; nhánh = tổng theo splitProp (lớn trước, tối đa 5) + % so tổng. */
export function decompModel(items: CollectionItem[], o: { root: string; splitProp: string; valueProp: string }): DecompModel {
  const acc = new Map<string, number>();
  for (const it of items) {
    const v = readNum(it, o.valueProp);
    if (v !== null) acc.set(readLabel(it, o.splitProp), (acc.get(readLabel(it, o.splitProp)) ?? 0) + v);
  }
  const total = sum([...acc.values()]);
  const children = [...acc]
    .map(([label, value]) => ({ label, value, pct: total ? Math.round((value / total) * 100) : 0 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  return { root: o.root, total, children };
}

/* ---------- 38. Yếu tố ảnh hưởng chính ---------- */
export interface InfluenceModel { factors: { label: string; lift: number }[] }
export const SAMPLE_INFLUENCE: InfluenceModel = { factors: [[vt("Phản hồi < 2 giờ"), 2.4], [vt("Có video demo"), 1.8], [vt("Giá dưới ₫5tr"), 1.5], [vt("Kênh: giới thiệu"), 1.2], [vt("Khu vực: TP.HCM"), 0.9]].map(([label, lift]) => ({ label: String(label), lift: Number(lift) })) };
/**
 * Với mỗi giá trị v của từng property yếu tố: lift = tỉ lệ đạt (outcomeProp đúng) khi có v ÷ tỉ lệ khi không có v.
 * Làm trơn Laplace (+1/+2) để nhóm nhỏ không ra ∞; cần ≥2 bản ghi có v. Lấy 5 lift cao nhất.
 */
export function influenceModel(items: CollectionItem[], o: { outcomeProp: string; factorProps: string[] }): InfluenceModel {
  const rate = (xs: CollectionItem[]) => (xs.filter((it) => readDone(it, o.outcomeProp)).length + 1) / (xs.length + 2);
  const factors: { label: string; lift: number }[] = [];
  for (const prop of o.factorProps) {
    const has = (it: CollectionItem, v: string) => readLabels(it, prop).includes(v);
    const values = new Set(items.flatMap((it) => readLabels(it, prop)).filter((v) => v !== "—"));
    for (const v of values) {
      const inG = items.filter((it) => has(it, v));
      if (inG.length < 2 || inG.length === items.length) continue;
      const out = items.filter((it) => !has(it, v));
      factors.push({ label: `${prop}: ${v}`, lift: Math.round((rate(inG) / rate(out)) * 10) / 10 });
    }
  }
  return { factors: factors.sort((a, b) => b.lift - a.lift).slice(0, 5) };
}

/* ---------- 39. Phễu ---------- */
export interface FunnelModel { stages: { label: string; count: number; /** Chữ theo Định dạng số của widget (dữ liệu thật); thiếu = in số nhóm nghìn. */ text?: string }[] }
/** Giai đoạn theo thứ tự cấu hình; note ở giai đoạn sau tính là đã qua giai đoạn trước (cộng dồn từ dưới lên). */
export function funnelModel(items: CollectionItem[], o: { stageProp: string; stages: string[] }): FunnelModel {
  const idx = (it: CollectionItem) => o.stages.findIndex((s) => s.toLowerCase() === readLabel(it, o.stageProp).trim().toLowerCase());
  const at = o.stages.map((_, i) => items.filter((it) => idx(it) === i).length);
  return { stages: o.stages.map((label, i) => ({ label, count: sum(at.slice(i)) })) };
}
