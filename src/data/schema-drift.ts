// S17.5 (AD-12 R5, AC1-7) — cảnh báo khi schema lệch với kho. SỬA SAU REVIEW (Nguyên bắt được qua
// tự kiểm sau bản đầu): bản đầu CHỈ so `override` (`CollectionDef.schema`, thưa — chỉ chứa gì
// người dùng thật sự khai qua EditEntitySchemaModal) với `published` — bỏ LỌT đúng kịch bản CHÍNH
// của story: "cột `spend` đổi từ Number sang SingleLineText trên kho, mọi phép `sum` âm thầm ra 0"
// KHI người dùng CHƯA từng ghi đè gì (ca phổ biến nhất — đa số field không ai đụng schema editor
// tới). Nguyên nhân gốc: không nhớ trạng thái TRƯỚC nên không có gì để so với "bây giờ".
//
// Chữa gốc — thêm nhánh THỨ HAI, BỔ SUNG (không thay thế nhánh cũ, hai nhánh trả lời hai câu khác
// nhau):
//   - origin="warehouse" — so schema kho ĐÃ CHỤP lần đọc `describeResource()` THÀNH CÔNG gần nhất
//     (`CollectionDef.publishedSnapshot`, field mới ở types.ts) với schema kho BÂY GIỜ. Câu trả
//     lời: "kho có tự đổi so với lần trước không" — cảnh báo THẬT, KHÔNG phụ thuộc người dùng có
//     ghi đè gì hay không. Dùng `diffAgainstSnapshot()`.
//   - origin="override" — so schema ĐÃ LƯU (`CollectionDef.schema`) với schema kho BÂY GIỜ. Câu
//     trả lời: "ghi đè của tôi có còn khớp kho không" — thông tin, có thể là CỐ Ý (AC5, người dùng
//     tự ý khai `type: "number"` cho cột kho báo "text").
//
// Cả hai dùng CHUNG một hàm so sánh cấu trúc (`diffEntitySchema`) — chỉ khác THAM SỐ `saved`
// truyền vào và `origin` gắn lên kết quả để UI/`describeDrift()` không lẫn hai họ.
//
// Thuần, KHÔNG import "obsidian" (guard verify:layering) — chỗ HIỆN cảnh báo (banner + chống lặp)
// VÀ chỗ GHI `publishedSnapshot` (đúng thứ tự: so TRƯỚC, cập nhật SAU) là EditEntitySchemaModal
// (config-modal.ts) + DashboardStore.updatePublishedSnapshot() (store.ts). Ở đây CHỈ có hàm so
// sánh + soạn câu + hỗ trợ chống lặp — không đọc/ghi gì cả.
import type { PartialEntitySchema, PartialFieldSpec } from "./entity-schema";
import type { PropType } from "./field-types";
import { vt } from "../i18n";

/**
 * AC1 — ba loại lệch phát hiện được khi so `saved` với `published`: field từng có trong `saved`
 * nhưng kho không còn công bố ("removed"), field có ở CẢ HAI nhưng kiểu khác nhau ("type-changed"),
 * field kho công bố mà `saved` chưa khai ("added").
 */
export type SchemaDriftKind = "removed" | "type-changed" | "added";

/**
 * Hai họ lệch, KHÔNG được lẫn vào nhau (điểm dễ trượt bắt được qua review):
 * - "warehouse" — kho TỰ ĐỔI so với lần đọc trước (so với `CollectionDef.publishedSnapshot`).
 *   Cảnh báo THẬT, không phụ thuộc người dùng có ghi đè field đó hay không.
 * - "override" — ghi đè của người dùng (`CollectionDef.schema`) không khớp kho HIỆN TẠI. Thông
 *   tin, có thể là ghi đè CỐ Ý (AC5) — không nhất thiết là hỏng.
 */
export type SchemaDriftOrigin = "warehouse" | "override";

/**
 * AC2 — MỘT lệch đã phân loại, KHÔNG phải chuỗi thông báo (soạn câu là việc của `describeDrift()`
 * bên dưới, tách riêng để dữ liệu lệch test được thuần trong Node, không lẫn câu chữ tiếng Việt).
 */
export interface SchemaDrift {
  kind: SchemaDriftKind;
  origin: SchemaDriftOrigin;
  fieldKey: string;
  /** Chỉ có ở kind="type-changed": kiểu TRƯỚC (snapshot cũ nếu origin="warehouse", hoặc override
   * đã khai nếu origin="override") và kiểu `published` hiện tại. */
  fromType?: PropType;
  toType?: PropType;
}

/** Field hợp lệ tối thiểu để so sánh: object có `key` là chuỗi khác rỗng — lọc rác (AC7). */
function isValidField(f: unknown): f is PartialFieldSpec {
  return !!f && typeof f === "object" && typeof (f as { key?: unknown }).key === "string" && (f as { key: string }).key.length > 0;
}

/** Rút danh sách field hợp lệ từ MỘT schema (saved hoặc published) — chịu được `null`/`undefined`/
 * `fields` không phải mảng/phần tử rác, không bao giờ ném (AC7). */
function fieldsOf(schema: PartialEntitySchema | null | undefined): PartialFieldSpec[] {
  const fields = schema && typeof schema === "object" ? (schema as { fields?: unknown }).fields : undefined;
  return Array.isArray(fields) ? fields.filter(isValidField) : [];
}

/**
 * AC1/AC2/AC4/AC7 — hàm THUẦN CỐT LÕI so `saved` với `published`, trả DANH SÁCH LỆCH ĐÃ PHÂN
 * LOẠI, gắn `origin` do CALLER khai (hàm này không tự suy `saved` là gì — xem hai điểm gọi bên
 * dưới). Sắp xếp tất định theo `fieldKey`.
 *
 * **`published == null` → `[]` NGAY (AC4)** — kho không công bố schema là trạng thái BÌNH THƯỜNG
 * (AD-12 R3), không phải lệch; báo lệch ở đây là "gào sói".
 *
 * **"type-changed" CHỈ so được khi `saved` có khai `type` tường minh cho field đó** — field có
 * mặt trong `saved.fields` không có nghĩa MỌI thuộc tính đã khai. Không có `type` để so thì không
 * có căn cứ nói "kiểu đúng ra phải là gì".
 *
 * Hai chỗ gọi hàm này:
 *   - `diffEntitySchema(collection.schema, published, "override")` — ghi đè có khớp kho không.
 *   - qua `diffAgainstSnapshot()` bên dưới, với `saved = collection.publishedSnapshot` — kho có
 *     tự đổi so với lần đọc trước không (có thêm luật riêng "chưa từng chụp thì không báo").
 *
 * Bất biến — chỉ ĐỌC `saved`/`published`; không ném với dữ liệu rác (AC7).
 */
export function diffEntitySchema(
  saved: PartialEntitySchema | null | undefined,
  published: PartialEntitySchema | null | undefined,
  origin: SchemaDriftOrigin
): SchemaDrift[] {
  if (published == null) return [];

  const savedByKey = new Map(fieldsOf(saved).map((f) => [f.key, f] as const));
  const publishedByKey = new Map(fieldsOf(published).map((f) => [f.key, f] as const));

  const drifts: SchemaDrift[] = [];

  for (const [key, savedField] of savedByKey) {
    const publishedField = publishedByKey.get(key);
    if (!publishedField) {
      drifts.push({ kind: "removed", origin, fieldKey: key });
      continue;
    }
    if (savedField.type !== undefined && publishedField.type !== undefined && savedField.type !== publishedField.type) {
      drifts.push({ kind: "type-changed", origin, fieldKey: key, fromType: savedField.type, toType: publishedField.type });
    }
  }

  for (const key of publishedByKey.keys()) {
    if (!savedByKey.has(key)) drifts.push({ kind: "added", origin, fieldKey: key });
  }

  return drifts.sort((a, b) => a.fieldKey.localeCompare(b.fieldKey));
}

/**
 * S17.5 (sửa sau review) — nhánh "kho tự đổi" (`origin="warehouse"`): so schema kho ĐÃ CHỤP lần
 * đọc thành công gần nhất (`previousSnapshot`, từ `CollectionDef.publishedSnapshot`) với schema
 * kho BÂY GIỜ (`published`). Đây là nhánh bắt ĐÚNG kịch bản CHÍNH của story — cột đổi kiểu mà
 * KHÔNG ai từng ghi đè gì — nhánh override-vs-published (`diffEntitySchema(..., "override")`)
 * không bắt được ca này vì override thường KHÔNG khai `type` cho field chưa ai đụng tới.
 *
 * **`previousSnapshot == null` (CHƯA từng chụp — entity mới, hoặc lần đầu đọc được schema) → `[]`
 * NGAY, KHÔNG chạy diff cấu trúc bình thường.** Khác nhánh override: diff bình thường sẽ báo
 * "added" cho MỌI field (vì `saved` rỗng) — tức gào sói ngay lần đầu mở màn hình sửa schema của
 * MỌI entity mới. CALLER (UI) có trách nhiệm LƯU `published` làm snapshot MỚI SAU KHI đã lấy kết
 * quả diff này — **thứ tự bắt buộc: so TRƯỚC, cập nhật snapshot SAU**. Cập nhật trước khi so sẽ
 * làm snapshot cũ/mới giống hệt nhau — lệch không bao giờ báo được (điểm dễ trượt của bản sửa
 * này, đúng lời nhắc của reviewer).
 */
export function diffAgainstSnapshot(
  previousSnapshot: PartialEntitySchema | null | undefined,
  published: PartialEntitySchema | null | undefined
): SchemaDrift[] {
  if (previousSnapshot == null) return [];
  return diffEntitySchema(previousSnapshot, published, "warehouse");
}

/**
 * AC3 — câu tiếng Việt tả CHÍNH XÁC field nào lệch, lệch thế nào, VÀ ĐÚNG HỌ (kho tự đổi = cảnh
 * báo thật / ghi đè lệch kho = thông tin, có thể cố ý — AC5) — không chung chung, không lẫn hai
 * họ. Nguồn DUY NHẤT soạn câu — UI gọi hàm này thay vì tự ghép chuỗi.
 */
export function describeDrift(d: SchemaDrift): string {
  if (d.origin === "warehouse") {
    switch (d.kind) {
      case "removed":
        return vt("[Kho đổi] Field \"{fieldKey}\" đã biến mất khỏi kho (so với lần đọc trước) — mọi phép tính dùng field này có thể sai hoặc rỗng.", { fieldKey: d.fieldKey });
      case "type-changed":
        return vt("[Kho đổi] Field \"{fieldKey}\" đã đổi kiểu từ \"{fromType}\" sang \"{toType}\" trên kho — kiểm tra lại các phép tính dùng field này (vd Tổng có thể âm thầm ra 0).", { fieldKey: d.fieldKey, fromType: d.fromType, toType: d.toType });
      case "added":
        return vt("[Kho đổi] Field \"{fieldKey}\" mới xuất hiện trên kho — có thể thêm vào schema nếu cần dùng.", { fieldKey: d.fieldKey });
    }
  }
  switch (d.kind) {
    case "removed":
      return vt("[Ghi đè] Field \"{fieldKey}\" bạn đã khai nhưng đã biến mất khỏi kho.", { fieldKey: d.fieldKey });
    case "type-changed":
      return vt("[Ghi đè] Field \"{fieldKey}\" — bạn đã ghi đè kiểu \"{fromType}\", nhưng kho hiện công bố kiểu \"{toType}\". Đây là ghi đè cố ý, không phải lỗi hỏng — kiểm tra lại xem còn hợp lý không.", { fieldKey: d.fieldKey, fromType: d.fromType, toType: d.toType });
    case "added":
      return vt("[Ghi đè] Field \"{fieldKey}\" mới xuất hiện trên kho, schema hiện chưa khai.", { fieldKey: d.fieldKey });
  }
}

/** Chữ ký ổn định của MỘT lệch — dùng làm khoá chống lặp (AC6). Gồm CẢ `origin` để không lẫn hai
 * họ lệch dù trùng field/kind/kiểu. */
export function driftSignature(d: SchemaDrift): string {
  return `${d.origin}:${d.kind}:${d.fieldKey}:${d.fromType ?? ""}:${d.toType ?? ""}`;
}

/**
 * AC6 — chống cảnh báo lặp: trả về CHỈ những lệch CHƯA có chữ ký trong `seen`. Thuần — không tự
 * sinh side-effect (không tự thêm vào `seen`); CALLER (UI) quyết định khi nào coi là "đã báo"
 * (thường ngay sau khi đã hiện/notify xong) rồi mới ghi `driftSignature()` của lệch đó vào tập đã
 * thấy. Tách khỏi `diffEntitySchema()` vì "đã báo hay chưa" là trạng thái theo PHIÊN LÀM VIỆC
 * (per-instance màn hình sửa schema), không thuộc về phép so sánh schema thuần.
 */
export function filterUnseenDrift(drifts: readonly SchemaDrift[], seen: ReadonlySet<string>): SchemaDrift[] {
  return drifts.filter((d) => !seen.has(driftSignature(d)));
}
