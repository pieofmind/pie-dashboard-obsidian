// Thuần (không I/O) để store.ts nạp được mà không kéo theo requestUrl của Obsidian.
const LEGACY_GOOGLE_TYPES = new Set(["googlesheets", "googlecalendar", "googletasks"]);

/** Kết nối tạo trước khi có loại 'google' (mỗi dịch vụ một loại) → loại 'google'; giữ id/config/secretRef nên token cũ dùng tiếp. Thuần, idempotent. */
export function migrateGoogleConnectionTypes<T extends { type: string }>(conns: T[] | undefined): T[] | undefined {
  return conns?.map((c) => (LEGACY_GOOGLE_TYPES.has(c.type) ? { ...c, type: "google" } : c));
}
