// S14.20 — Mô hình dữ liệu "danh sách cặp (trục, giá trị)" cho widget Radar. File THUẦN, không
// đụng Obsidian/DOM (test được thẳng trong Node — xem scripts/verify-pair-items.mjs).
//
// Nguyên 2026-07-23: Radar trước đây có HAI ô JSON RIÊNG `axes`/`values` phải khớp độ dài
// THỦ CÔNG — gõ lệch một phần tử là chart vẽ sai mà không báo gì. Hợp đồng mới: MỘT danh sách
// hàng {axis, value}; pairItemsModel() ghép 2 mảng cũ lại để hiển thị, pairItemsToConfig() tách
// ngược ra đúng 2 key `axes`/`values` mà render() của Radar đang đọc — KHÔNG được sửa render,
// nên độ dài 2 mảng SAU KHI GHI luôn khớp nhau tự động vì cùng lấy từ 1 danh sách hàng.
// add/remove/move dùng lại mediaOps (giống percent-items S14.18) — không liên quan hình dạng
// field con, chép lại là trùng lặp thuần.
import { mediaOps } from "./media-items";
import { str as toText } from "../data/json-read";

/** Một hàng "trục + giá trị" đã chuẩn hoá. */
export interface PairItemRow {
  axis: string;
  value: number;
}

/**
 * Đọc 1 tham số thành mảng thô: nhận mảng sẵn có (dữ liệu mới), CHUỖI JSON (dữ liệu cũ trước
 * khi có trình sửa này — không được mất), hoặc rác (chuỗi hỏng/null/số…) → []. Không ném.
 */
function toArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Ép về số hữu hạn; không đọc được (NaN/±Infinity/thiếu) → 0. */
function toValue(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Ghép `axesRaw`/`valuesRaw` (mỗi tham số: mảng / chuỗi JSON cũ / rác) thành danh sách hàng
 * {axis, value}. LẤY THEO SỐ TRỤC (`axes`): thiếu value → 0, thừa value → bỏ. axes rỗng/rác →
 * [] luôn (không còn trục thì không có hàng nào để hiện, dù values có gì).
 */
export function pairItemsModel(axesRaw: unknown, valuesRaw: unknown): PairItemRow[] {
  const axes = toArray(axesRaw).map((a) => toText(a));
  const values = toArray(valuesRaw);
  return axes.map((axis, i) => ({ axis, value: toValue(values[i]) }));
}

/**
 * Tách ngược danh sách hàng ra đúng 2 key `axes`/`values` mà render() của Radar đọc. Vì cả hai
 * mảng đều map trực tiếp từ CÙNG `rows`, chúng LUÔN cùng độ dài — bất biến quan trọng nhất,
 * chính là lỗi "gõ lệch không báo gì" ở 2 ô JSON cũ bị gỡ bỏ.
 */
export function pairItemsToConfig(rows: PairItemRow[]): { axes: string[]; values: number[] } {
  return {
    axes: rows.map((r) => r.axis),
    values: rows.map((r) => r.value),
  };
}

/**
 * Thao tác BẤT BIẾN trên danh sách hàng — TÁI DÙNG nguyên mediaOps (add/update/remove/move chỉ
 * thao tác theo chỉ số hàng, không phụ thuộc hình dạng field con — xem giải thích ở đầu file).
 */
export const pairOps = mediaOps;
