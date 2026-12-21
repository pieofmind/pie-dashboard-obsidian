import { escapeSvgText } from "../views/cover-art";
import type { CollectionItem } from "../data/source-types";

/* ============================================================
   S3.1 — Chart primitives (hàm thuần, không DOM)
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Data & Charts).html — polar/arcRing/arcPath/sparkPath
   (đã sửa lỗi cú pháp `}}` của bản gốc) + donutSegments mới cho
   S3.3. Mọi hàm ở đây chỉ trả về toạ độ/chuỗi path — widget ở
   chart-pack.ts chịu trách nhiệm lắp vào <svg> và escape text.
   ============================================================ */

/** Re-export cho các file widget dùng chung 1 nguồn escape (convention XSS). */
export { escapeSvgText };

/** Toạ độ điểm trên vòng tròn bán kính r, góc tính theo độ (0° = 12h, thuận chiều kim đồng hồ). */
export function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

/** Path 1 cung tròn bán kính r từ góc a0 → a1 (dùng cho gauge/rings). */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** Path 1 miếng vành khuyên (ring segment) giữa bán kính trong ri và ngoài ro, từ góc a0 → a1 (dùng cho donut). */
export function arcRing(cx: number, cy: number, ri: number, ro: number, a0: number, a1: number): string {
  const [ox0, oy0] = polar(cx, cy, ro, a0);
  const [ox1, oy1] = polar(cx, cy, ro, a1);
  const [ix1, iy1] = polar(cx, cy, ri, a1);
  const [ix0, iy0] = polar(cx, cy, ri, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return (
    `M ${ox0.toFixed(2)} ${oy0.toFixed(2)} A ${ro} ${ro} 0 ${large} 1 ${ox1.toFixed(2)} ${oy1.toFixed(2)} ` +
    `L ${ix1.toFixed(2)} ${iy1.toFixed(2)} A ${ri} ${ri} 0 ${large} 0 ${ix0.toFixed(2)} ${iy0.toFixed(2)} Z`
  );
}

/** Toạ độ [x,y] cho từng giá trị trong `values`, co giãn vào khung w×h. Rỗng → []. 1 phần tử → canh giữa trục X. */
export function sparkPoints(
  values: number[],
  w: number,
  h: number,
  /** S9.4b — thang chung khi vẽ NHIỀU series lên cùng 1 khung. Bỏ trống → tự co theo `values` (như cũ). */
  scale?: { min: number; max: number }
): Array<[number, number]> {
  if (!values.length) return [];
  const mn = scale ? scale.min : Math.min(...values);
  const mx = scale ? scale.max : Math.max(...values);
  const range = mx - mn || 1;
  const n = values.length;
  return values.map((v, i) => {
    const x = n === 1 ? w / 2 : (i / (n - 1)) * w;
    const y = h - ((v - mn) / range) * (h - 3) - 1.5;
    return [x, y];
  });
}

/**
 * Path đường sparkline (mini line chart) từ mảng giá trị.
 * variant "line" → chỉ đường; "area" → đường + vùng nền khép kín xuống đáy h.
 * Mảng rỗng → chuỗi rỗng (không NaN).
 */
export function sparkPath(
  values: number[],
  w: number,
  h: number,
  variant: "line" | "area" = "line",
  scale?: { min: number; max: number }
): string {
  const pts = sparkPoints(values, w, h, scale);
  if (!pts.length) return "";
  const line = "M " + pts.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L ");
  if (variant === "line") return line;
  const firstX = pts[0][0].toFixed(1);
  const lastX = pts[pts.length - 1][0].toFixed(1);
  return `M ${firstX} ${h} L ` + pts.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L ") + ` L ${lastX} ${h} Z`;
}

/** 1 lát donut đã tính path sẵn. */
export interface DonutSegment {
  path: string;
  percent: number;
  value: number;
  index: number;
}

/**
 * Chia vành khuyên (bán kính ri→ro) thành các lát theo tỉ trọng `values`.
 * Tổng percent luôn = 100 khi tổng values > 0. Values rỗng/tổng = 0 → [] (không NaN).
 */
export function donutSegments(
  values: number[],
  cx = 64,
  cy = 64,
  ri = 40,
  ro = 56
): DonutSegment[] {
  const safeValues = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = safeValues.reduce((sum, v) => sum + v, 0);
  if (!safeValues.length || total <= 0) return [];
  let angle = 0;
  return safeValues.map((v, index) => {
    const percent = (v / total) * 100;
    const a0 = angle;
    const a1 = angle + (v / total) * 360;
    angle = a1;
    return { path: arcRing(cx, cy, ri, ro, a0, a1), percent, value: values[index], index };
  });
}

/* ============================================================
   E3b — Measure model (BI-style aggregation) + date bucketing.
   Hàm thuần, không DOM — dùng chung bởi donut/bar-rank/kpi-spark/
   line-area (chart-pack.ts). groupProp === "" → gộp toàn bộ items
   thành 1 bucket "__all__" (dùng cho KPI scalar/measure theo bucket
   ngày, không có chiều nhóm thật).
   ============================================================ */

/** Nguồn chân lý của 2 type này là data/source-types (AD-10); re-export cho widget dùng quen tay. */
export type { MeasureAgg, DateGranularity } from "../data/source-types";
import type { DateGranularity } from "../data/source-types";

/**
 * `groupLabel`/`aggregateItems` là logic DỮ LIỆU — nhà thật của chúng là src/data/aggregate.ts
 * (S9.2, guard verify-layering). Re-export ở đây để import cũ của widget không vỡ.
 */
export { groupLabel, aggregateItems } from "../data/aggregate";

function startOfWeekMonday(d: Date): Date {
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

/** Bucket index (0-based, mới nhất = buckets-1) của 1 ngày theo granularity, tính từ `today`. Ngoài phạm vi/invalid → -1. */
export function dateBucketIndex(
  dateStr: string,
  granularity: DateGranularity,
  buckets: number,
  today: Date = new Date()
): number {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return -1;
  const ref = new Date(today);
  ref.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  const n = Math.max(1, buckets);
  if (granularity === "month") {
    const diff = (ref.getFullYear() - d.getFullYear()) * 12 + (ref.getMonth() - d.getMonth());
    return n - 1 - diff;
  }
  if (granularity === "week") {
    const diffWeeks = Math.round((startOfWeekMonday(ref).getTime() - startOfWeekMonday(d).getTime()) / (7 * 86400000));
    return n - 1 - diffWeeks;
  }
  const diffDays = Math.round((ref.getTime() - d.getTime()) / 86400000);
  return n - 1 - diffDays;
}

/**
 * Đếm item theo bucket ngày/tuần/tháng (tuần bắt đầu Thứ 2), `buckets` mốc gần nhất tính đến hôm nay.
 * `dateProp` rỗng hoặc "date" → đọc `item.date` (đã normalize theo view.dateProp ở nơi gọi);
 * khác → đọc `item.properties[dateProp]`, fallback `item.date`. Mảng rỗng/thiếu ngày → toàn 0, không NaN.
 */
export function bucketByDate(
  items: CollectionItem[],
  dateProp: string,
  granularity: DateGranularity,
  buckets: number
): number[] {
  const n = Math.max(1, buckets);
  const counts = new Array<number>(n).fill(0);
  const today = new Date();
  for (const it of items) {
    const raw = !dateProp || dateProp === "date" ? it.date : (it.properties[dateProp] as string | undefined) ?? it.date;
    if (!raw) continue;
    const idx = dateBucketIndex(String(raw), granularity, n, today);
    if (idx >= 0 && idx < n) counts[idx]++;
  }
  return counts;
}
