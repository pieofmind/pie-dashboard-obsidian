// S14.21 — Mô hình dữ liệu "danh sách nội dung + ngày" cho widget Reminder / Events. File
// THUẦN, không đụng Obsidian/DOM (test được thẳng trong Node — xem scripts/verify-date-items.mjs).
// Bám khuôn pair-items.ts (S14.20): TÁI DÙNG mediaItemsModel để đọc mảng/chuỗi JSON cũ/rác,
// TÁI DÙNG mediaOps cho add/remove/update/move (dateOps = mediaOps) — không chép lại logic.
//
// Nguyên 2026-07-23: parseEvents() trong src/widgets/student-pack.ts đã nhận thẳng mảng
// {text, date} nên render() KHÔNG cần sửa (không đụng ở đây) — chỉ trình sửa cần đọc/ghi đúng
// hình dạng đó. Điểm mới so với pair-items: chuẩn hoá chuỗi ngày về "YYYY-MM-DD" vì
// <input type="date"> trong trình sửa CHỈ hiển thị được đúng định dạng đó, giá trị khác nó âm
// thầm bỏ trống (xem renderDateItemsField() ở src/config-modal.ts để biết đường thoát). Chuỗi
// không phải ngày (vd "thứ 5 tuần sau" người dùng ghi tay) GIỮ NGUYÊN — không xoá dữ liệu.
import { mediaItemsModel, mediaOps } from "./media-items";
import { str as toText } from "../data/json-read";

/** Một hàng nhắc việc/sự kiện đã chuẩn hoá. */
export interface DateItemRow {
  text: string;
  date?: string;
}

/**
 * Chuẩn hoá 1 giá trị ngày thô về "YYYY-MM-DD" khi nhận diện được:
 * - đã đúng "YYYY-MM-DD" → giữ nguyên
 * - "DD/MM/YYYY" hoặc "D/M/YYYY" → đổi sang "YYYY-MM-DD"
 * - chuỗi khác (không phải ngày, vd "thứ 5 tuần sau") → GIỮ NGUYÊN chuỗi đó, không xoá
 * - thiếu/rỗng/null/undefined → undefined
 * Hàm thuần theo chuỗi đầu vào — CẤM dùng Date.now()/new Date() không tham số (test tất định).
 */
export function normalizeDateStr(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const s = `${raw as string}`.trim();
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return s;
}

/**
 * Đọc config[key] thành mảng hàng {text, date}. TÁI DÙNG mediaItemsModel để nhận mảng sẵn có /
 * chuỗi JSON cũ (dữ liệu trước khi có trình sửa này — không được mất) / rác → [] (không ném).
 * Hàng không có `text` bị loại — khớp đúng luật lọc hiện có của parseEvents() trong
 * student-pack.ts (`.filter((r) => r.text)`), vì render() KHÔNG bị sửa.
 */
export function dateItemsModel(raw: unknown): DateItemRow[] {
  return mediaItemsModel(raw)
    .map((r) => ({ text: toText(r.text).trim(), date: normalizeDateStr(r.date) }))
    .filter((r) => r.text);
}

/** Thao tác BẤT BIẾN trên danh sách hàng — TÁI DÙNG nguyên mediaOps (giống pairOps ở S14.20). */
export const dateOps = mediaOps;
