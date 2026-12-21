// S23.1 (AD-12 R14) — map CollectionItem[] → dữ liệu vẽ cho goal-tracker/radar khi bind nguồn thật.
// File THUẦN (không đụng Obsidian/DOM) — test thẳng trong Node, xem scripts/verify-goal-radar-bind.mjs.
//
// Nguyên tắc chung (AD-12 R14 — thiếu số ≠ số 0): item không có `valueProp`, hoặc giá trị đọc được
// không phải số hữu hạn (rỗng/chuỗi chữ/NaN) → BỎ QUA hẳn item đó, không đưa vào kết quả với giá
// trị 0 — 0 là kết quả THẬT (property có ghi rõ 0), thiếu property là chuyện khác.
import type { CollectionItem } from "./source-types";

/** Đọc `properties[valueProp]` ra số hữu hạn; thiếu/rỗng/không phải số → undefined (bỏ qua ở nơi gọi). */
function numericValueProp(item: CollectionItem, valueProp: string): number | undefined {
  const raw = item.properties[valueProp];
  if (raw === undefined || raw === null || raw === "") return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** goal-tracker: item → {label, percent}. Percent kẹp 0-100 (AC3). Item thiếu số → bỏ qua (AC6). */
export function goalRowsFromItems(
  items: CollectionItem[],
  valueProp: string
): { label: string; percent: number }[] {
  const rows: { label: string; percent: number }[] = [];
  for (const it of items) {
    const n = numericValueProp(it, valueProp);
    if (n === undefined) continue;
    rows.push({ label: it.title, percent: Math.max(0, Math.min(100, n)) });
  }
  return rows;
}

/**
 * radar: item → trục {axis, value}. KHÔNG tự kẹp/chia thang ở đây — render() Radar (registry.ts)
 * đã tự chuẩn hoá theo field `max` hiện có (R * v/max, kẹp 0..max) cho MỌI nguồn giá trị (JSON tĩnh
 * lẫn bind); giá trị thô đi thẳng qua là đúng "thang hiện có" (đọc registry.ts ~1028 trước khi đổi
 * chỗ này — điểm dễ trượt của story, nếu tự chia thang ở đây thì render() sẽ chia HAI LẦN, sai thang).
 * Item thiếu số → bỏ qua (AC6), không phải trục giá trị 0.
 */
export function radarSeriesFromItems(
  items: CollectionItem[],
  valueProp: string
): { axes: string[]; values: number[] } {
  const axes: string[] = [];
  const values: number[] = [];
  for (const it of items) {
    const n = numericValueProp(it, valueProp);
    if (n === undefined) continue;
    axes.push(it.title);
    values.push(n);
  }
  return { axes, values };
}

/**
 * S32 (lỗ hổng UX #3) — chọn TRẦN thang radar khi user KHÔNG khai `max`. Trước đây mặc định CỨNG
 * 100 → điểm 0-10 (Wheel of Life) vẽ ở 5-10% bán kính, đa giác co tí xíu; user phải tự đặt max=10.
 * Luật: rỗng/toàn 0 → 10; đỉnh ≤10 → 10 (thang 0-10); lớn hơn → làm tròn LÊN "trần đẹp" (1/2/5 ×10^k).
 * KHÔNG chia thang dữ liệu (giữ luật "radar không tự chia thang" — chỉ chọn MẪU SỐ render R*v/max dùng).
 */
export function autoRadarMax(values: readonly number[]): number {
  const peak = Math.max(0, ...values.filter((v) => Number.isFinite(v)));
  if (peak <= 10) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(peak)));
  const norm = peak / pow;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return nice * pow;
}
