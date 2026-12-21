// #77 — Nguồn trả ít dòng hơn tổng của nó: adapter đánh dấu lên chính mảng dòng trả về (WeakMap, không đổi
// kiểu `RawRecord[]` của mọi adapter), widget đọc ra để báo "Đang dùng N/M dòng". Không bao giờ cắt mà không báo.

/** `limit` = Entity tự đặt giới hạn; `source` = nguồn không trả hết. */
export interface RowTruncation {
  used: number;
  total: number;
  cause: "limit" | "source";
}

const marks = new WeakMap<object, RowTruncation>();

/** Đánh dấu mảng dòng bị cắt; đủ dòng thì không đánh dấu. Trả lại chính mảng. */
export function markTruncation<T extends object>(rows: T, used: number, total: number, cause: RowTruncation["cause"]): T {
  if (used < total) marks.set(rows, { used, total, cause });
  return rows;
}

export function truncationOf(rows: object): RowTruncation | undefined {
  return marks.get(rows);
}
