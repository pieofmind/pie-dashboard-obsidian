// S14.18 — Mô hình dữ liệu "danh sách nhãn + phần trăm" DÙNG CHUNG cho 2 widget (Rings, Goal
// Tracker). File THUẦN, không đụng Obsidian/DOM (test được thẳng trong Node — xem
// scripts/verify-percent-items.mjs). Bắt chước khuôn src/widgets/media-items.ts của S14.17.
//
// Nguyên 2026-07-23: add/update/remove/move của "nhãn + phần trăm" giống HỆT media-items —
// đụng vào chỉ số hàng, không liên quan gì tới việc field con là ảnh hay số — nên TÁI DÙNG
// nguyên mediaOps thay vì chép lại. Phần RIÊNG của hình dạng này chỉ có 1 việc: chuẩn hoá
// percent (ép về số hữu hạn, kẹp 0–100) — viết mới ở đây.
import { mediaItemsModel, mediaOps } from "./media-items";
import { str as toText } from "../data/json-read";

/** Một hàng "nhãn + phần trăm" đã chuẩn hoá — percent luôn là số hữu hạn trong [0, 100]. */
export interface PercentItemRow {
  label: string;
  percent: number;
}

/** Ép về số hữu hạn rồi kẹp vào [0, 100]; không đọc được (NaN/±Infinity) → 0. */
function clampPercent(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
}

/**
 * Đọc config[key] thành mảng {label, percent}. Nhận mảng sẵn có (dữ liệu mới), CHUỖI JSON cũ
 * (dữ liệu trước khi có trình sửa này — không được mất khi mở lại), hoặc rác (chuỗi hỏng/null/
 * số…) → []. Không bao giờ ném lỗi. percent luôn được ép số + kẹp 0–100.
 */
export function percentItemsModel(raw: unknown): PercentItemRow[] {
  return mediaItemsModel(raw).map((row) => ({
    label: toText(row.label),
    percent: clampPercent(row.percent),
  }));
}

/**
 * Thao tác BẤT BIẾN trên danh sách hàng — TÁI DÙNG nguyên mediaOps (add/update/remove/move
 * không phụ thuộc hình dạng field con, xem giải thích ở đầu file).
 */
export const percentOps = mediaOps;
