// S20.3 (AD-12 R8) — chuỗi mô tả nguồn ĐỌC ĐƯỢC của một Entity, và danh sách field NGUỒN phẳng cần
// ẩn khỏi panel Sửa widget khi widget đã trỏ Entity (AC1/AC2). Module THUẦN — KHÔNG import
// "obsidian", test được trong Node (guard verify:layering, giống mọi module data/*).
//
// Bối cảnh (Nguyên 2026-07-24): mở "Sửa: Collection" của widget Courses, mọi ô nguồn TRỐNG dù cấu
// hình thật nằm ở Entity (`{kind:"property", property:"type", equals:"course"}`). Panel chỉ trỏ
// collectionId/viewId (AD-12 R8, mô hình 3 lớp) nhưng KHÔNG NÓI RA — người dùng tưởng chưa cấu
// hình, gõ vào ô trống là widget TÁCH khỏi Entity (đúng đường vòng S16.3 đã bịt).
import type { CollectionDef } from "../types";
import type { DataSourceDef } from "./source-types";
import { vt } from "../i18n";

/**
 * MỘT danh sách duy nhất các key config thuộc nhóm "nguồn" (AD-12 R8: một khi widget đã trỏ
 * Entity, những key này chỉ còn là dữ liệu di trú đọc-một-lần, KHÔNG phải đường bind hợp lệ) —
 * dùng để ẨN nhóm field này khỏi panel (AC2), KHÔNG được đoán theo tên field (điểm dễ trượt #1).
 *
 * #48 — `collectionId` là ô nguồn DUY NHẤT widget khai (SOURCE_FIELD, registry.ts); panel vẽ khối Nguồn
 * riêng cho nó. Các key phẳng còn lại chỉ để ẩn ô của config cũ chưa qua migration (không còn đường đọc).
 *
 * CỐ TÌNH KHÔNG bao gồm field thuộc View (`titleProp`/`coverProp`/`dateProp`/`groupProp`/
 * `cardSize`/`showProps`/`visibleProps`/`statusProp`/`columns`) — những field đó vẫn là override
 * THẬT SỰ đang chạy: `resolveCollectionSpec()` (`registry.ts`) cho flat config THẮNG View đã lưu
 * khi có giá trị (`c.coverProp || baseView.coverProp`), khác hẳn nhóm nguồn (Entity luôn thắng khi
 * khớp). Ẩn nhầm nhóm View là đúng điểm dễ trượt #1 story cảnh báo
 * (AC5: "field không thuộc nguồn... vẫn hiện bình thường").
 *
 * S21.2 (AC2) — NGOẠI LỆ CÓ CHỦ Ý: `propTypes` (Kiểu thuộc tính JSON) trước đây (S20.3) nằm trong
 * nhóm "field View" ở trên, nhưng theo AD-12 kiểu field là siêu dữ liệu của EntitySchema, sửa ở
 * Quản lý dữ liệu — không phải override runtime như các field View khác. Nay CHUYỂN vào
 * SOURCE_FIELD_KEYS để ẩn cùng cơ chế `boundToEntity` (S20.3), không thêm nhánh mới.
 */
export const SOURCE_FIELD_KEYS: ReadonlySet<string> = new Set([
  "collectionId",
  "folder",
  "recursive",
  "tag",
  "includeChildren",
  "property",
  "equals",
  "taskPath",
  "taskStatus",
  "basesFile",
  "dataviewQuery",
  "connectionId",
  "tableId",
  "viewId",
  "projectId",
  "tableName",
  "propTypes",
]);

/** Field config có thuộc nhóm "nguồn" không (AC2) — panel ẩn field này khi widget đã trỏ Entity. */
export function isSourceField(key: string): boolean {
  return SOURCE_FIELD_KEYS.has(key);
}

/**
 * S20.3 (AC1) — chuỗi mô tả nguồn của MỘT Entity, đọc được cho người dùng (vd `type = course`,
 * `NocoDB · bảng sales_data`). Hàm THUẦN — cùng input luôn ra cùng kết quả, KHÔNG BAO GIỜ ném (kể
 * cả `kind` lạ/nguồn rỗng — rơi về chuỗi trung tính, cùng tinh thần AC6 "tất định" của `inferFamily()`).
 */
export function describeCollectionSource(collection: CollectionDef): string {
  return describeSource(collection.source);
}

function describeSource(source: DataSourceDef): string {
  switch (source.kind) {
    case "property": {
      const { property, equals } = source;
      const hasEquals = equals !== undefined && equals !== null && String(equals) !== "";
      return hasEquals ? `${property} = ${equals}` : vt("{property} tồn tại", { property });
    }
    case "folder":
      return vt("Thư mục \"{path}\"", { path: source.path });
    case "tag":
      return `Tag #${source.tag}`;
    case "task":
      return source.path ? vt("Task trong \"{path}\"", { path: source.path }) : vt("Task (toàn vault)");
    case "vaultfile":
      return source.folder ? vt("Tệp trong thư mục \"{folder}\"", { folder: source.folder }) : vt("Tệp trong vault (toàn vault)");
    case "bases":
      return `File .base "${source.file}"`;
    case "jsonfile":
      return `File JSON "${source.file}"${source.rowsPath ? ` › ${source.rowsPath}` : ""}`;
    case "dataview":
      return `Dataview: ${source.query}`;
    case "nocodb":
      return vt("NocoDB · bảng {v0}", { v0: source.tableName || source.tableId || "?" });
    default:
      // Kind lạ/hỏng (state rác, chưa từng thấy) — không ném, trả chuỗi trung tính (tất định).
      return vt("Nguồn không xác định");
  }
}
