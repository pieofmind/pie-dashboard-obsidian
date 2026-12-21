// S14.17 — Mô hình dữ liệu "danh sách nhãn + ảnh/icon" DÙNG CHUNG cho 5 widget
// (Collage, Decor column, Hàng ô ảnh, Kỷ niệm/Polaroid, Album du lịch). File THUẦN, không
// đụng Obsidian/DOM (test được thẳng trong Node — xem scripts/verify-media-items.mjs).
//
// Nguyên 2026-07-23: 5 widget này đều nhận thẳng 1 mảng object nhưng tên key con KHÁC NHAU
// giữa widget (src/img, hue/tone…) — KHÔNG thống nhất lại ở đây, chỉ cung cấp thao tác
// thêm/xoá/sửa/sắp xếp chung; renderer của từng widget tự đọc đúng tên key của nó.

/** Một hàng dữ liệu — object tuỳ ý, field con do từng widget khai báo qua itemFields. */
export type MediaItemRow = Record<string, unknown>;

/**
 * Đọc config[key] thành mảng hàng. Nhận mảng sẵn có (dữ liệu mới), CHUỖI JSON (dữ liệu cũ
 * trước khi có trình sửa này — không được mất khi mở lại), hoặc rác (chuỗi hỏng/null/số…) → [].
 * Không bao giờ ném lỗi.
 */
export function mediaItemsModel(raw: unknown): MediaItemRow[] {
  const asArray = (arr: unknown[]): MediaItemRow[] =>
    arr.filter((item): item is MediaItemRow => !!item && typeof item === "object");
  if (Array.isArray(raw)) return asArray(raw);
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? asArray(parsed) : [];
  } catch {
    return [];
  }
}

function moveAt<T>(arr: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (i < 0 || i >= arr.length || j < 0 || j >= arr.length) return arr.slice();
  const out = arr.slice();
  const [it] = out.splice(i, 1);
  out.splice(j, 0, it);
  return out;
}

const hasIndex = (rows: MediaItemRow[], i: number) => i >= 0 && i < rows.length;

/**
 * Thao tác BẤT BIẾN trên danh sách hàng — trả mảng MỚI, không sửa đầu vào. Chỉ số sai / đụng
 * biên → trả nguyên trạng (mảng mới nhưng cùng nội dung), không ném.
 */
export const mediaOps = {
  add(rows: MediaItemRow[], row: MediaItemRow): MediaItemRow[] {
    return [...rows, row];
  },
  remove(rows: MediaItemRow[], i: number): MediaItemRow[] {
    return hasIndex(rows, i) ? rows.filter((_, k) => k !== i) : rows.slice();
  },
  /**
   * VÁ field vào hàng `i` (KHÁC navOps.updateItem — cái đó thay thế nguyên object). Giữ nguyên
   * mọi key lạ mà `patch` không nhắc tới — người dùng có thể đã có key ngoài itemFields khai báo.
   */
  update(rows: MediaItemRow[], i: number, patch: Partial<MediaItemRow>): MediaItemRow[] {
    if (!hasIndex(rows, i)) return rows.slice();
    return rows.map((r, k) => (k === i ? { ...r, ...patch } : r));
  },
  move(rows: MediaItemRow[], i: number, delta: number): MediaItemRow[] {
    return moveAt(rows, i, delta);
  },
};
