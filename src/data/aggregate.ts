import { readProp } from "./derived-props";
// AD-10 — Measure model (BI-style aggregation). Logic DỮ LIỆU thuần, không DOM.
// Trước S9.2 hai hàm này nằm nhờ ở src/widgets/chart-primitives.ts khiến src/data/query.ts
// phải import ngược lên tầng UI (vi phạm tầng). Nhà mới của chúng là đây; chart-primitives
// re-export lại để mọi import cũ (chart-pack…) không vỡ.
import type { CollectionItem, MeasureAgg } from "./source-types";
import { RollupUnsupportedError } from "./errors";
import { partKey, rollupWeight } from "./rollup";
import { vt } from "../i18n";

/** #80 — dòng gộp: phần gộp của `prop` (n = số giá trị số). Cột không có phần gộp (Chỉ số trên từng dòng…) → lỗi rõ. */
function rollupPart(it: CollectionItem, prop: string | undefined): { sum: number; n: number; min: number; max: number } {
  const p = it.properties;
  if (!prop || !(partKey(prop, "n") in p)) throw new RollupUnsupportedError("expr");
  return { sum: Number(p[partKey(prop, "sum")]), n: Number(p[partKey(prop, "n")]), min: Number(p[partKey(prop, "min")]), max: Number(p[partKey(prop, "max")]) };
}

/** Nhãn nhóm chuẩn: "" → "__all__", status → item.status, thiếu/rỗng → "Khác". */
export function groupLabel(item: CollectionItem, prop: string): string {
  if (!prop) return "__all__";
  if (prop === "status") return item.status || vt("Khác");
  // "title" = tên note, CÙNG cách lọc hiểu "title" (valOf ở query.ts) → bấm cột lọc đúng các note đó (#37).
  const v = prop === "title" ? item.title : item.properties[prop];
  return v === undefined || v === null || `${v as string}`.trim() === "" ? vt("Khác") : `${v as string}`;
}

/**
 * Gộp items theo `groupProp` và tính measure `agg` trên `metricProp` (bỏ qua khi agg="count").
 * sum/avg/min/max/median: item thiếu prop hoặc giá trị non-numeric bị BỎ khỏi phép tính (không phải 0).
 * count-distinct: đếm giá trị phân biệt, giá trị thiếu/rỗng KHÔNG tính.
 * avg KHÔNG làm tròn (bộ in số lo). Mảng rỗng → Map rỗng (không NaN/crash).
 *
 * QUAN TRỌNG (S9.4a): nhóm KHÔNG có giá trị số thì VẮNG MẶT khỏi Map — khác hẳn nhóm có
 * tổng bằng 0 thật (nhóm này có key, value 0). Người gọi dùng `map.has(label)` để phân biệt.
 * `percent-of-total` phụ thuộc toàn cục nên KHÔNG tính được ở đây (xem query.aggregate).
 */
export function aggregateItems(
  items: CollectionItem[],
  groupProp: string,
  agg: MeasureAgg = "count",
  metricProp?: string,
  dateProp?: string
): Map<string, number> {
  const out = new Map<string, number>();
  // #80 — bảng tổng hợp không giữ từng giá trị: trung vị / đếm không trùng / gần nhất báo rõ thay vì ra số sai.
  if ((agg === "median" || agg === "count-distinct" || agg === "last") && items.some((it) => rollupWeight(it.properties) !== undefined)) {
    throw new RollupUnsupportedError(agg);
  }
  if (agg === "last") {
    // #36 — bản ghi có ngày mới nhất (ngày trùng: dòng sau thắng). Thiếu Field ngày → không nhóm nào có giá trị.
    if (!dateProp || !metricProp) return out;
    const best = new Map<string, number>();
    for (const it of items) {
      const raw = readProp(it.properties, metricProp);
      const num = Number(raw);
      if (raw === undefined || raw === null || raw === "" || !Number.isFinite(num)) continue;
      const t = Date.parse(`${(readProp(it.properties, dateProp) ?? "") as string}`);
      if (Number.isNaN(t)) continue;
      const label = groupLabel(it, groupProp);
      if (!best.has(label) || t >= best.get(label)!) {
        best.set(label, t);
        out.set(label, num);
      }
    }
    return out;
  }
  if (agg === "count") {
    for (const it of items) {
      const label = groupLabel(it, groupProp);
      out.set(label, (out.get(label) || 0) + (rollupWeight(it.properties) ?? 1));
    }
    return out;
  }
  if (agg === "count-distinct") {
    const seen = new Map<string, Set<string>>();
    for (const it of items) {
      const raw = metricProp ? readProp(it.properties, metricProp) : undefined;
      if (raw === undefined || raw === null || `${raw as string}`.trim() === "") continue;
      const label = groupLabel(it, groupProp);
      const set = seen.get(label) ?? new Set<string>();
      set.add(`${raw as string}`);
      seen.set(label, set);
    }
    for (const [label, set] of seen) out.set(label, set.size);
    return out;
  }
  const sums = new Map<string, number>();
  const counts = new Map<string, number>();
  const lists = new Map<string, number[]>();
  for (const it of items) {
    if (rollupWeight(it.properties) !== undefined) {
      const part = rollupPart(it, metricProp);
      if (!part.n) continue;
      const label = groupLabel(it, groupProp);
      if (agg === "min") out.set(label, out.has(label) ? Math.min(out.get(label)!, part.min) : part.min);
      else if (agg === "max") out.set(label, out.has(label) ? Math.max(out.get(label)!, part.max) : part.max);
      else {
        sums.set(label, (sums.get(label) || 0) + part.sum);
        counts.set(label, (counts.get(label) || 0) + part.n);
      }
      continue;
    }
    const raw = metricProp ? readProp(it.properties, metricProp) : undefined;
    const num = Number(raw);
    if (raw === undefined || raw === null || raw === "" || !Number.isFinite(num)) continue;
    const label = groupLabel(it, groupProp);
    if (agg === "min") out.set(label, out.has(label) ? Math.min(out.get(label)!, num) : num);
    else if (agg === "max") out.set(label, out.has(label) ? Math.max(out.get(label)!, num) : num);
    else if (agg === "median") {
      const list = lists.get(label) ?? [];
      list.push(num);
      lists.set(label, list);
    } else {
      sums.set(label, (sums.get(label) || 0) + num);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
  }
  if (agg === "sum") return sums;
  // Không làm tròn ở đây: số đi tiếp vào phép tính (Khác, trường tính) — làm tròn là việc của bộ in số (format-number.ts).
  if (agg === "avg") for (const [label, sum] of sums) out.set(label, sum / counts.get(label)!);
  if (agg === "median") {
    for (const [label, list] of lists) {
      const sorted = [...list].sort((a, b) => a - b);
      const mid = sorted.length >> 1;
      out.set(label, sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
    }
  }
  return out;
}

/** #36 — Field ngày để "Gần nhất" dựa vào: của View trước, rồi Field kiểu ngày đầu tiên của Entity. */
export function dateFieldOf(viewDateProp: string | undefined, fields: ReadonlyArray<{ key: string; type: string }> | undefined): string | undefined {
  return viewDateProp || fields?.find((f) => f.type === "date")?.key;
}

/** #36 — "Gần nhất" mà không có Field ngày thì widget rỗng kèm lý do, không ra số sai. */
export function lastDateGap(spec: { measures: Array<{ agg: MeasureAgg }> }, dateProp: string | undefined): "noDateField" | undefined {
  return !dateProp && spec.measures.some((m) => m.agg === "last") ? "noDateField" : undefined;
}
