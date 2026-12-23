// S15.5 (AD-3) — Lỗi tải dữ liệu phải NỔ (typed), KHÔNG được nuốt lặng lẽ rồi thay bằng số mẫu.
import { formatEn } from "./format-number";
import { ROLLUP_ROWS_MAX } from "./large-data";
import { vt } from "../i18n";

/**
 * Nguồn (source.kind) không có adapter nào đăng ký đọc được — khác lỗi mạng/parse thông thường
 * (những lỗi đó vẫn là Error trơn từ chính adapter, vd nocodb.ts/dataview.ts/bases.ts).
 */
export class AdapterUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdapterUnavailableError";
    // Khôi phục prototype chain (an toàn khi target ES cũ transpile class kế thừa Error).
    Object.setPrototypeOf(this, AdapterUnavailableError.prototype);
  }
}

/** Nguồn không đọc được trên máy này: nói rõ cần bật plugin nào, thay vì chỉ "chưa khả dụng". */
export function sourceUnavailable(kind: string): AdapterUnavailableError {
  return new AdapterUnavailableError(
    kind === "dataview" ? vt("Cần cài và bật plugin Dataview để đọc nguồn này.") : vt("Nguồn \"{kind}\" chưa khả dụng", { kind })
  );
}

/**
 * S16.3 (AD-12 R8, AC6) — cfg.collectionId khai báo nhưng Entity không tìm thấy trong store (đã
 * xoá, data.json hỏng...). Ném ra để widget hiện .pd-widget-error thật; CẤM bắt lỗi này rồi âm
 * thầm rơi về đọc nguồn phẳng (config cũ) — người dùng sẽ không biết Entity đã mất.
 */
export class MissingCollectionError extends Error {
  constructor(collectionId: string) {
    super(vt("Entity \"{collectionId}\" không tồn tại — mở lại wizard chọn nguồn để tạo lại.", { collectionId }));
    this.name = "MissingCollectionError";
    Object.setPrototypeOf(this, MissingCollectionError.prototype);
  }
}

/**
 * #32 — Source của Entity còn placeholder chưa thay (vd `{{folder:goals}}` do cài Gói dở dang). KHÔNG đoán
 * đường dẫn thật: báo lỗi rõ để người dùng sửa tay. Lời nhắn hiện thẳng trong khối `.pd-widget-error`.
 */
export class UnresolvedPlaceholderError extends Error {
  constructor(readonly placeholders: string[]) {
    super(
      vt("Nguồn còn chỗ chưa điền: {v0} — sửa tay: chọn lại nguồn cho widget, hoặc thay bằng đường dẫn thật trong file dashboard.", { v0: placeholders.join(", ") })
    );
    this.name = "UnresolvedPlaceholderError";
    Object.setPrototypeOf(this, UnresolvedPlaceholderError.prototype);
  }
}

/**
 * #78 — Nguồn ngoài vault không tải được (mất mạng, máy chủ lỗi) mà CHƯA có số đã lưu. Widget hiện khối "Chưa tải được
 * nguồn" + Thử lại thay vì treo. `host` chỉ là hostname (không đường dẫn, không token); `retry` tải lại nguồn.
 */
export class RemoteFetchError extends Error {
  constructor(readonly host: string, readonly cause: unknown, readonly retry: () => void) {
    super(vt("Không lấy được dữ liệu từ {host}. Chưa có số đã lưu cho Entity này.", { host }));
    this.name = "RemoteFetchError";
    Object.setPrototypeOf(this, RemoteFetchError.prototype);
  }
}

/** #80 — Phép không tính được từ bảng tổng hợp: trung vị, đếm không trùng, gần nhất, Chỉ số trên từng dòng, xem từng dòng. */
export type RollupNeed = "median" | "count-distinct" | "last" | "expr" | "rows";

/**
 * #80 — Entity đang dùng bảng tổng hợp mà widget cần dòng thô. Widget hiện khối "Trung vị cần dòng thô" (prototype
 * màn 21) thay vì một con số sai.
 */
export class RollupUnsupportedError extends Error {
  constructor(readonly need: RollupNeed) {
    super(vt("Entity này đang dùng bảng tổng hợp. Trung vị, đếm không trùng và xem từng dòng không tính được từ đó."));
    this.name = "RollupUnsupportedError";
    Object.setPrototypeOf(this, RollupUnsupportedError.prototype);
  }
}

/** #80 — tiến độ dựng bảng tổng hợp: số dòng thô đã gộp / tổng (khi nguồn cho biết). */
export interface RollupProgress {
  done: number;
  total?: number;
}

/**
 * #80 — Bảng tổng hợp đang dựng lần đầu (chưa có bản nào để dùng). Widget hiện "Đang chuẩn bị dữ liệu…" kèm tiến độ;
 * dựng xong CollectionService báo subscriber và widget tự vẽ lại.
 */
export class RollupBuildingError extends Error {
  constructor(readonly progress: () => RollupProgress, readonly onProgress: (cb: () => void) => () => void) {
    super(vt("Đang chuẩn bị dữ liệu…"));
    this.name = "RollupBuildingError";
    Object.setPrototypeOf(this, RollupBuildingError.prototype);
  }
}

/**
 * #81 — Entity có trên ROLLUP_ROWS_MAX dòng thô: plugin không kéo dữ liệu thô về máy. Widget hiện khối "Entity quá lớn
 * để tải về" (prototype màn 21, thẻ a6) với cách tạo bảng tổng hợp ở nguồn và "Đổi Entity…".
 */
export class EntityTooLargeError extends Error {
  constructor(readonly rows: number, readonly entityName?: string) {
    super(vt("{v0} có {v1} dòng (trên {v2}). Plugin không kéo dữ liệu thô về máy.", { v0: entityName || vt("Entity này"), v1: formatEn(rows), v2: formatEn(ROLLUP_ROWS_MAX) }));
    this.name = "EntityTooLargeError";
    Object.setPrototypeOf(this, EntityTooLargeError.prototype);
  }
}
