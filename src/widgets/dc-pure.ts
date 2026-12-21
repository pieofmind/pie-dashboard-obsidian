import { formatEn } from "../data/format-number";
// Data & Charts — hàm THUẦN (không Obsidian/DOM) dùng chung cho model 45 widget; test Node import trực tiếp.
import type { CollectionItem } from "../data/source-types";
import { readNum } from "../data/day-series";
import { str as toText } from "../data/json-read";

/** Nhãn của bản ghi: property `labelProp` (rỗng/"title" → tên note). */
export function readLabel(item: CollectionItem, labelProp: string): string {
  if (!labelProp || labelProp === "title") return item.title;
  const v = item.properties?.[labelProp];
  if (Array.isArray(v)) return v.map(String).join(", ");
  return v === undefined || v === null || v === "" ? "—" : toText(v);
}

/** Như readLabel nhưng property dạng list → từng phần tử là 1 nhãn riêng (bản ghi thuộc mọi nhóm của nó). */
export function readLabels(item: CollectionItem, labelProp: string): string[] {
  const v = labelProp && labelProp !== "title" ? item.properties?.[labelProp] : undefined;
  if (!Array.isArray(v)) return [readLabel(item, labelProp)];
  const out = v.map((x) => String(x).trim()).filter(Boolean);
  return out.length ? out : ["—"];
}

export type Agg = "sum" | "avg" | "count" | "last" | "max" | "min";
/** Gộp bản ghi theo nhãn → [{label, value}] giữ thứ tự gặp đầu tiên. Bản ghi thiếu số bị bỏ (trừ count). */
export function groupValues(items: CollectionItem[], labelProp: string, valueProp: string, agg: Agg = "sum"): { label: string; value: number }[] {
  const order: string[] = [];
  const acc = new Map<string, number[]>();
  for (const it of items) {
    const v = agg === "count" ? 1 : readNum(it, valueProp);
    if (v === null) continue;
    for (const label of readLabels(it, labelProp)) {
      if (!acc.has(label)) {
        acc.set(label, []);
        order.push(label);
      }
      acc.get(label)!.push(v);
    }
  }
  return order.map((label) => {
    const vs = acc.get(label)!;
    const value =
      agg === "avg" ? vs.reduce((a, b) => a + b, 0) / vs.length
      : agg === "last" ? vs[vs.length - 1]
      : agg === "max" ? Math.max(...vs)
      : agg === "min" ? Math.min(...vs)
      : vs.reduce((a, b) => a + b, 0);
    return { label, value };
  });
}

/** "a, b , c" → ["a","b","c"] (danh sách property cho widget nhiều series). */
export function propList(v: unknown, fallback: string[]): string[] {
  const out = typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : [];
  return out.length ? out : fallback;
}

/** 1284 → "1,284", 8.42 (digits 2) → "8.42". */
export const fmtGrouped = (n: number, digits = 0): string => formatEn(n, digits, digits);

