// S16.1 (AD-12 R9) — hàm THUẦN, tất định sinh id Entity (CollectionDef) từ DataSourceDef.
//
// Trước đây có BA đường mint id độc lập:
//   1. store.ts ensureCollection()      → `c_${stableHash(source)}`   (tất định, ĐÚNG)
//   2. view.ts wizard kết nối nguồn     → DashboardStore.newId()      (ngẫu nhiên, SAI tiền tố)
//   3. config-modal.ts AddEntityModal   → "c_" + Math.random()        (ngẫu nhiên)
// → cùng 1 bảng dữ liệu tạo Entity 2 lần ra 2 id khác nhau, mang 2 EntitySchema khác nhau
// (AD-12) ⇒ 2 widget hiển thị 2 con số cho cùng 1 câu hỏi. Module này là NGUỒN SỰ THẬT
// DUY NHẤT — cả ba đường PHẢI gọi entityIdOf() từ đây, cấm tự sinh id kiểu khác.
//
// KHÔNG import "obsidian" — phải bundle/test được thẳng trong Node (xem
// scripts/verify-entity-identity.mjs).
import { DataSourceDef } from "./source-types";

/**
 * Chuỗi hoá tất định, KHÔNG phụ thuộc thứ tự thuộc tính (đệ quy sort key trước khi
 * stringify). GIỮ Y HỆT thuật toán `stableStringify` trong src/data/collection-service.ts
 * (khoá cache tầng nguồn AD-4) — để khoá Entity ở đây và khoá cache CollectionService LUÔN
 * nhất quán (cùng input → cùng chuỗi canonical) dù chưa hợp nhất thành 1 hàm dùng chung
 * (hợp nhất thật cần sửa collection-service.ts — ngoài phạm vi file của story 16.1).
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalStringify).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(obj)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalStringify(obj[k]))
      .join(",") +
    "}"
  );
}

/** FNV-1a 32-bit — băm chuỗi canonical thành id ngắn, tất định. */
function fnv1a(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Id tất định cho 1 Entity từ DataSourceDef (AD-12 R9). Cùng `source` (bất kể thứ tự
 * key) LUÔN ra cùng id — tạo cùng 1 tài nguyên nhiều lần chỉ ra MỘT Entity (AC4).
 * Phủ đủ 3 họ nguồn (`DataSourceDef` 7 nhánh, xem source-types.ts):
 *   - remote  → nocodb: connectionId + resource field (tableId/tableName/projectId/viewId)
 *   - tệp     → bases: file
 *   - native  → folder/tag/property/task/dataview: field định danh riêng từng kind
 * Không cần switch theo kind — canonicalStringify tự phủ mọi field có mặt trên object.
 */
export function entityIdOf(source: DataSourceDef): string {
  return `c_${fnv1a(canonicalStringify(source))}`;
}
