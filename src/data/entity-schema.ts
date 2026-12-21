// S17.1 (AD-12 R2/R3/R7) — hoà BA nguồn ngữ nghĩa field của một Entity:
// người dùng ghi đè → kho công bố → suy từ dữ liệu (thứ tự ưu tiên CỐ ĐỊNH, AD-12 R3).
//
// Thuần, KHÔNG import "obsidian" (guard verify:layering) — đọc schema từ kho qua
// `describeResource()` là S17.3, panel Dữ liệu (Data Manager) đọc/ghi override là S17.4. Ở đây
// CHỈ có hàm hoà; "không đọc được schema từ kho" là trạng thái BÌNH THƯỜNG (AD-12 R3), không phải
// lỗi — mergeEntitySchema() không bao giờ ném vì thiếu nguồn (AC5).
import type { CalculatedField, EntitySchema, FieldSpec } from "../types";
import { inferPropTypes, type PropType } from "./field-types";
import type { StatusScale } from "./status-scale";
import type { CondRule } from "./cond-format";
import type { NumberFormatKind } from "./number-format";
import type { CollectionItem, DataSourceDef, DataSourceKind, MeasureAgg } from "./source-types";

/* ============================================================
   S17.2 (AD-12 R4) — suy `family` theo HÌNH DẠNG DỮ LIỆU của nguồn, KHÔNG theo vault-vs-remote.
   Bản nháp đầu của AD-12 suy theo vault-vs-remote và bị bắt lỗi: CSV báo cáo quảng cáo nằm TRONG
   vault nhưng chắc chắn là "fact" — trục đúng là nguồn trả NOTE (có danh tính path/title) hay trả
   HÀNG CỦA MỘT BẢNG (grain: lát cắt số liệu), không phải nguồn nằm trong hay ngoài vault.
   ============================================================ */

/**
 * DANH SÁCH DUY NHẤT các kind trả "hàng của một bảng" → family "fact" (AC1). CN1 thêm "csv" (nguồn
 * tệp trong vault) vào đây, ra "fact" giống nocodb — KHÔNG sửa logic `inferFamily()` bên dưới, đây
 * là lý do hàm suy phân loại theo danh sách thay vì switch/if-else liệt kê từng kind. CN2 thêm
 * "mdtable" (bảng Markdown trong file .md, cùng lý do). CN6 thêm "notion" (mỗi row database Notion
 * là 1 hàng bảng, dù property lồng sâu hơn). xlsx thêm sau cũng chỉ cần thêm kind vào ĐÂY.
 */
const TABLE_SHAPED_KINDS: readonly DataSourceKind[] = ["nocodb", "csv", "mdtable", "vaultfile", "airtable", "supabase", "notion", "googlesheets", "googlecalendar", "googletasks", "garmin", "apijson", "jsonfile"];

/**
 * Suy `family` THUẦN từ HÌNH DẠNG khai báo của một `DataSourceDef` (AC1) — chỉ nhìn `kind`, không
 * đọc dữ liệu thật. `folder`/`tag`/`property`/`task` chắc chắn trả note có danh tính → "document";
 * kind nằm trong `TABLE_SHAPED_KINDS` (nocodb, và kho dạng bảng thêm sau — AC2) chắc chắn trả hàng
 * của một bảng → "fact".
 *
 * `bases`/`dataview` là NGOẠI LỆ: hai kind này chỉ là cổng interop — hình dạng THẬT tuỳ người dùng
 * định nghĩa bên trong file `.base` / câu Dataview (có thể trả note hoặc trả hàng bảng tuỳ query).
 * Suy đúng đòi đọc NỘI DUNG thật, việc đó thuộc tầng đọc dữ liệu (`describeResource()`, S17.3),
 * KHÔNG thuộc hàm thuần này. Ở tầng khai báo, **không đủ căn cứ** để phân biệt nên chọn mặc định
 * an toàn "document": (1) đa số Base/Dataview trong thực tế dựng trên `pages()`/folder-tag — tức
 * đang truy vấn NOTE; (2) đây cũng là mặc định gốc trước S17.2 (`mergeEntitySchema()` S17.1) — giữ
 * nguyên để Entity cũ dùng bases/dataview không đổi phân loại khi nâng cấp (AC5).
 *
 * `null`/`undefined`/kind lạ/kind sai kiểu đều rơi về "document" — không bao giờ ném (AC6, tất
 * định: cùng input luôn ra cùng kết quả).
 */
export function inferFamily(source: DataSourceDef | null | undefined): "document" | "fact" {
  const kind = source && typeof source === "object" ? (source as { kind?: unknown }).kind : undefined;
  if (typeof kind === "string" && (TABLE_SHAPED_KINDS as readonly string[]).includes(kind)) {
    return "fact";
  }
  return "document";
}

/**
 * AC4 — hàm kiểm tương thích họ dữ liệu: widget khai `WidgetDef.data.families` nào DÙNG ĐƯỢC (hợp
 * đồng khai ở `src/registry.ts`). Đặt Ở ĐÂY thay vì registry.ts để giữ tầng dữ liệu thuần — hàm
 * chỉ nhận đúng phần cần (mảng family widget khai + family thật của Entity), KHÔNG import
 * `WidgetDef` (tránh vòng phụ thuộc registry.ts → src/data, guard verify:layering). Vẽ UI theo hàm
 * này (không mời ghép sai họ) là việc của S17.4 — phạm vi S17.2 chỉ dừng ở hợp đồng + hàm kiểm.
 *
 * Không khai `families` (`undefined`) HOẶC khai mảng RỖNG → coi là "chưa tham gia hợp đồng", DÙNG
 * ĐƯỢC VỚI MỌI family — AC5: widget cũ chưa khai family không được bỗng dưng bị chặn; mảng rỗng xử
 * lý giống `undefined` vì nhiều khả năng là lỗi khai báo hơn là chủ ý "không hợp với gì cả".
 *
 * `entityFamily` không hợp lệ (khác "document"/"fact", state rác) → fail-open (coi là hợp) — state
 * hỏng không phải lỗi của widget, không nên chặn UI vì nó (AC6: không ném, tất định).
 */
export function isWidgetFamilyCompatible(
  widgetFamilies: Array<"document" | "fact"> | undefined,
  entityFamily: "document" | "fact"
): boolean {
  if (!widgetFamilies || widgetFamilies.length === 0) return true;
  if (entityFamily !== "document" && entityFamily !== "fact") return true;
  return widgetFamilies.includes(entityFamily);
}

/**
 * Field từ nguồn "người dùng ghi đè" hoặc "kho công bố" — CÓ THỂ THIẾU thuộc tính. Đây chính là
 * chỗ AC7 nói: người dùng chỉ đè `unit: "VND"` thì object override chỉ có `{ key, unit }`, không
 * bắt buộc đủ `role`/`type` như FieldSpec đã hoà xong. `key` luôn bắt buộc (định danh field).
 */
export type PartialFieldSpec = Pick<FieldSpec, "key"> & Partial<Omit<FieldSpec, "key">>;

/** EntitySchema CHƯA HOÀ — một trong ba nguồn đầu vào của mergeEntitySchema(). */
export type PartialEntitySchema = Partial<Omit<EntitySchema, "fields">> & {
  fields?: PartialFieldSpec[];
};

/* ============================================================
   S17.4b (AD-12 R2/R3, AC3) — PROVENANCE: hoà xong (mergeField ở trên) là ĐỦ cho phép tính, nhưng
   MẤT DẤU VẾT nguồn — người dùng nhìn `role: dimension` không biết đó là họ khai tay, kho công bố,
   máy suy từ dữ liệu, hay chỉ là mặc định vì thiếu bằng chứng. Không phân biệt được ⇒ dễ tin nhầm
   số (lý do màn hình sửa schema, S17.4b, tồn tại). Nhóm hàm dưới đây hoà GIỐNG HỆT `mergeField()`
   nhưng trả thêm `source` cho TỪNG thuộc tính — dùng CHUNG một lượt "ai thắng" nên không có nguy
   cơ hai hàm lệch nhau: `mergeField()` được viết LẠI để gọi `mergeFieldWithProvenance()` rồi bóc
   `.value`, tức chỉ còn MỘT nơi giữ luật ưu tiên override→published→suy→mặc định.
   ============================================================ */

/** AC3 — nguồn gốc của MỘT giá trị đã hoà: người dùng khai tay / kho công bố / suy từ dữ liệu /
 * mặc định cố định (không nguồn nào khai được, kể cả suy). */
export type ProvenanceSource = "override" | "published" | "inferred" | "default";

/** Một giá trị đã hoà, kèm nguồn gốc — đơn vị hiển thị nhỏ nhất mà UI panel sửa schema vẽ ra. */
export interface ValueWithProvenance<T> {
  value: T;
  source: ProvenanceSource;
}

/** `FieldSpec` đã hoà nhưng TỪNG THUỘC TÍNH kèm provenance riêng, thay vì giá trị trần. */
export interface FieldSpecWithProvenance {
  key: string;
  label: ValueWithProvenance<string>;
  role: ValueWithProvenance<"dimension" | "measure">;
  type: ValueWithProvenance<PropType>;
  unit: ValueWithProvenance<string | undefined>;
  defaultAgg: ValueWithProvenance<MeasureAgg | undefined>;
  status: ValueWithProvenance<StatusScale | undefined>;
  numberFormat: ValueWithProvenance<NumberFormatKind | undefined>;
  rules: ValueWithProvenance<CondRule[] | undefined>;
}

/** `EntitySchema` đã hoà kèm provenance — `family` + toàn bộ field. */
export interface EntitySchemaWithProvenance {
  family: ValueWithProvenance<"document" | "fact">;
  fields: FieldSpecWithProvenance[];
}

/** override → published, KHÔNG có nhánh suy — dùng cho `unit`/`defaultAgg` (AD-12 R3: hai thứ
 * này "KHÔNG suy được bằng bất kỳ cách nào"). Không nguồn nào khai → `value: undefined`, `source:
 * "default"` (không phải lỗi — chỉ là "chưa ai khai thuộc tính tuỳ chọn này"). */
function pickOptional<T>(overrideVal: T | undefined, publishedVal: T | undefined): ValueWithProvenance<T | undefined> {
  if (overrideVal !== undefined) return { value: overrideVal, source: "override" };
  if (publishedVal !== undefined) return { value: publishedVal, source: "published" };
  return { value: undefined, source: "default" };
}

/** override → published → mặc định CỐ ĐỊNH truyền vào — dùng cho `label`/`role` (không có nhánh
 * suy: AD-12 R3 cấm suy `role`, còn `label` mặc định về `key` không phải "suy" mà là quy ước). */
function pickWithDefault<T>(
  overrideVal: T | undefined,
  publishedVal: T | undefined,
  fallbackValue: T
): ValueWithProvenance<T> {
  if (overrideVal !== undefined) return { value: overrideVal, source: "override" };
  if (publishedVal !== undefined) return { value: publishedVal, source: "published" };
  return { value: fallbackValue, source: "default" };
}

/** override → published → suy từ dữ liệu → mặc định "unknown" — CHỈ dùng cho `type`, thuộc tính
 * DUY NHẤT nhánh suy dữ liệu tạo ra được (AD-12 R3). */
function pickType(
  overrideVal: PropType | undefined,
  publishedVal: PropType | undefined,
  inferredType: PropType | undefined
): ValueWithProvenance<PropType> {
  if (overrideVal !== undefined) return { value: overrideVal, source: "override" };
  if (publishedVal !== undefined) return { value: publishedVal, source: "published" };
  if (inferredType !== undefined) return { value: inferredType, source: "inferred" };
  return { value: "unknown", source: "default" };
}

/**
 * Hoà MỘT field từ ba nguồn, THEO TỪNG THUỘC TÍNH, kèm PROVENANCE riêng cho từng thuộc tính
 * (AC3 — lý do màn hình sửa schema, S17.4b, tồn tại). Cùng luật ưu tiên với `mergeField()` —
 * override → published → (riêng `type` mới rơi tiếp xuống suy dữ liệu) → mặc định cố định.
 */
export function mergeFieldWithProvenance(
  key: string,
  override: PartialFieldSpec | undefined,
  published: PartialFieldSpec | undefined,
  inferredType: PropType | undefined
): FieldSpecWithProvenance {
  return {
    key,
    label: pickWithDefault(override?.label, published?.label, key),
    role: pickWithDefault(override?.role, published?.role, "dimension"),
    type: pickType(override?.type, published?.type, inferredType),
    unit: pickOptional(override?.unit, published?.unit),
    defaultAgg: pickOptional(override?.defaultAgg, published?.defaultAgg),
    status: pickOptional(override?.status, published?.status),
    numberFormat: pickOptional(override?.numberFormat, published?.numberFormat),
    rules: pickOptional(override?.rules, published?.rules),
  };
}

/**
 * Hoà MỘT field từ ba nguồn, THEO TỪNG THUỘC TÍNH (AC7 — điểm dễ trượt nhất của story S17.1).
 * Chỉ còn là "bóc `.value`" của `mergeFieldWithProvenance()` — MỘT nơi duy nhất giữ luật ưu tiên,
 * `mergeField()` và bản có provenance không thể lệch nhau qua thời gian.
 */
function mergeField(
  key: string,
  override: PartialFieldSpec | undefined,
  published: PartialFieldSpec | undefined,
  inferredType: PropType | undefined
): FieldSpec {
  const p = mergeFieldWithProvenance(key, override, published, inferredType);
  const field: FieldSpec = { key, label: p.label.value, role: p.role.value, type: p.type.value };
  if (p.unit.value !== undefined) field.unit = p.unit.value;
  if (p.defaultAgg.value !== undefined) field.defaultAgg = p.defaultAgg.value;
  if (p.status.value !== undefined) field.status = p.status.value;
  if (p.numberFormat.value !== undefined) field.numberFormat = p.numberFormat.value;
  if (p.rules.value !== undefined) field.rules = p.rules.value;
  return field;
}

/** Gom danh sách key field theo ĐÚNG thứ tự AC7 đòi hỏi: override trước (thứ tự người dùng khai),
 * rồi field CHỈ có ở kho công bố, rồi field CHỈ suy được từ dữ liệu — dùng CHUNG bởi
 * `mergeEntitySchema()` và `mergeEntitySchemaWithProvenance()` để hai hàm không lệch thứ tự. */
function collectOrderedFieldKeys(
  overrideFields: PartialFieldSpec[],
  publishedFields: PartialFieldSpec[],
  inferred: Record<string, PropType>
): string[] {
  const orderedKeys: string[] = [];
  const seen = new Set<string>();
  const pushKey = (key: string) => {
    if (!seen.has(key)) {
      seen.add(key);
      orderedKeys.push(key);
    }
  };
  overrideFields.forEach((f) => pushKey(f.key));
  publishedFields.forEach((f) => pushKey(f.key));
  Object.keys(inferred).forEach(pushKey);
  return orderedKeys;
}

/**
 * Hoà `EntitySchema` từ ba nguồn theo thứ tự ưu tiên CỐ ĐỊNH của AD-12 R3:
 * **người dùng ghi đè → kho công bố → suy từ dữ liệu**.
 *
 * - `override` — người dùng ghi đè tay trên panel Dữ liệu (S17.4, chưa cài — tham số để sẵn chỗ
 *   cho story đó gọi vào). Ưu tiên CAO NHẤT.
 * - `published` — kho công bố qua `DataSourceAdapter.describeResource()` (S17.3, chưa cài). Ưu
 *   tiên GIỮA.
 * - `inferredTypes` — kết quả `inferPropTypes()` (`field-types.ts`), CHỈ cho ra `type`; KHÔNG cho
 *   `role`/`unit`/`defaultAgg` (AD-12 R3: "role/unit/defaultAgg KHÔNG suy được bằng bất kỳ cách
 *   nào" — kể cả suy từ chính `type`, vd number → "measure" KHÔNG được phép). Ưu tiên THẤP NHẤT.
 *
 * Thiếu nguồn nào cũng KHÔNG ném (AC5): chỉ có `inferredTypes` vẫn ra schema hợp lệ; không nguồn
 * nào cả ra schema RỖNG hợp lệ (`{ family: "document", fields: [] }`).
 *
 * Field chỉ có ở nguồn ưu tiên thấp vẫn XUẤT HIỆN trong kết quả; field trùng key thì nguồn ưu
 * tiên cao ghi đè THEO TỪNG THUỘC TÍNH (`mergeField`), KHÔNG thay cả object — người dùng chỉ đè
 * `unit` mà làm mất `role`/`type` đã công bố là lỗi im lặng (field tụt về mặc định, phép tính
 * đổi, số ra khác), đúng điều AC7 cấm.
 *
 * **role mặc định khi chỉ có nhánh suy dữ liệu — quyết định + hệ quả (câu điều tra của story):**
 * Khi override và published đều không khai field, `role` không có bằng chứng nào để dựa vào (AD-12
 * R3 cấm suy nó, kể cả từ `type`) nên phải chọn một hằng số cố định. Chọn `"dimension"` vì lệch
 * theo hướng này AN TOÀN HƠN lệch theo hướng "measure": field lẽ ra là số đo (vd `spend`) hiện
 * tạm như một chiều — người dùng không thấy nó tự động gộp `sum`, nhưng không MẤT khả năng dùng
 * làm measure (kiểu vẫn đúng, và `aggsFor(type)` ở `field-types.ts` đã mở đủ 8 phép tính cho field
 * thiếu bằng chứng, S15.3). Lệch ngược lại (mặc định "measure") sẽ khiến field văn bản/thể loại bị
 * coi là số đo, kéo theo suy diễn gộp SAI ngay từ đầu — đúng loại lỗi im lặng AD-12 R3 tồn tại để
 * ngăn. Trạng thái "role=dimension mặc định" chỉ là TẠM THỜI: một khi S17.3 đọc được schema kho
 * hoặc người dùng khai tay ở S17.4, `role` thật sẽ ghi đè đúng theo luật ưu tiên này.
 *
 * Bất biến (AC6) — không sửa `override`/`published`/`inferredTypes` đầu vào, luôn trả object/mảng
 * MỚI.
 */
export function mergeEntitySchema(
  override?: PartialEntitySchema,
  published?: PartialEntitySchema,
  inferredTypes?: Record<string, PropType>,
  /**
   * S17.2 — nguồn dữ liệu của Entity (`CollectionDef.source`), dùng để `inferFamily()` khi CẢ
   * override lẫn published đều không khai `family`. Tuỳ chọn: gọi kiểu cũ (S17.1, không truyền
   * tham số này) vẫn chạy đúng — `inferFamily(undefined)` trả "document", giữ nguyên hành vi cũ.
   */
  source?: DataSourceDef | null
): EntitySchema {
  const overrideFields = override?.fields ?? [];
  const publishedFields = published?.fields ?? [];
  const inferred = inferredTypes ?? {};

  const overrideByKey = new Map(overrideFields.map((f) => [f.key, f] as const));
  const publishedByKey = new Map(publishedFields.map((f) => [f.key, f] as const));

  // Thứ tự field kết quả: override trước (thứ tự người dùng khai), rồi field CHỈ có ở kho công
  // bố (AC7: "field chỉ có ở nguồn ưu tiên thấp vẫn xuất hiện"), rồi field CHỈ suy được từ dữ
  // liệu (dùng chung `collectOrderedFieldKeys()` với `mergeEntitySchemaWithProvenance()`, S17.4b).
  const orderedKeys = collectOrderedFieldKeys(overrideFields, publishedFields, inferred);

  const fields = orderedKeys.map((key) =>
    mergeField(key, overrideByKey.get(key), publishedByKey.get(key), inferred[key])
  );

  // family (AD-12 R4/S17.2) — hoà CÙNG thứ tự ưu tiên override → published → suy như mọi field
  // khác: `??` chỉ rơi xuống nhánh sau khi nhánh trước là `undefined` ("chưa khai"), nên MỘT KHI
  // người dùng đã ghi family vào override (panel Dữ liệu, S17.4) thì mọi lần hoà sau đó override
  // luôn thắng — suy KHÔNG BAO GIỜ đè lên lựa chọn đã khai (AC3, đúng cơ chế "Tiêu đề không được
  // lưu lại" đã tránh được ở field). Chỉ khi CẢ HAI đều "chưa khai" mới suy từ hình dạng `source`.
  const family: EntitySchema["family"] = override?.family ?? published?.family ?? inferFamily(source);

  // calculated — TOÀN BỘ mảng lấy từ nguồn ưu tiên cao nhất CÓ khai (override → published); nhánh
  // suy dữ liệu không bao giờ tạo ra được trường tính toán. Không hoà từng phần tử theo `key` như
  // FieldSpec vì CalculatedField là do người dùng TỰ VIẾT biểu thức (S18.1), không phải ngữ nghĩa
  // cột có sẵn — kho "công bố" một trường tính toán nghĩa là đề xuất trọn vẹn, không phải field
  // rời để vá từng thuộc tính.
  const calculatedSource = override?.calculated ?? published?.calculated;
  const calculated: CalculatedField[] | undefined = calculatedSource ? [...calculatedSource] : undefined;

  const result: EntitySchema = { family, fields };
  if (calculated !== undefined) result.calculated = calculated;
  return result;
}

/**
 * S17.4 (AD-12 R2, AC1/AC2) — resolver DUY NHẤT được phép gọi `inferPropTypes()` trong toàn bộ
 * plugin (guard `verify:schema-source` chặn mọi nơi khác, kể cả Panel Dữ liệu và `aggregate()`).
 * Panel Dữ liệu (`config-modal.ts`) và mọi widget PHẢI gọi hàm này thay vì tự suy kiểu từ mẫu item
 * — lý do: `inferPropTypes()` chỉ là MỘT trong ba nguồn ngữ nghĩa (nhánh suy, ưu tiên THẤP NHẤT,
 * AD-12 R3); gọi thẳng nó bỏ qua override người dùng đã khai và schema kho đã công bố, khiến
 * panel hiện lại đúng cái lỗi mà AD-12 sinh ra để sửa (mỗi widget suy ngữ nghĩa một kiểu).
 *
 * `published: null` (adapter không cài `describeResource`, hoặc caller chưa gọi được) là trạng
 * thái BÌNH THƯỜNG (AD-12 R3) — không ném, rơi xuống nhánh suy như mọi khi.
 */
export function resolveEntitySchema(
  override: PartialEntitySchema | undefined,
  published: PartialEntitySchema | null | undefined,
  items: CollectionItem[],
  source?: DataSourceDef | null
): EntitySchema {
  return mergeEntitySchema(override, published ?? undefined, inferPropTypes(items), source);
}

/**
 * S17.4b (AD-12 R2/R3, AC3) — bản có PROVENANCE của `mergeEntitySchema()`, dùng cho màn hình sửa
 * schema (`EditEntitySchemaModal`, config-modal.ts) — nơi DUY NHẤT cần biết "giá trị này từ đâu ra"
 * để hiện cho người dùng. Mọi nơi khác (widget, `aggregate()`) vẫn dùng `mergeEntitySchema()`
 * thường, không cần bóc provenance.
 *
 * Dùng CHUNG `collectOrderedFieldKeys()` với `mergeEntitySchema()` nên thứ tự field, và luật ưu
 * tiên override→published→(suy)→mặc định cho từng thuộc tính, không thể lệch giữa hai hàm.
 */
export function mergeEntitySchemaWithProvenance(
  override?: PartialEntitySchema,
  published?: PartialEntitySchema,
  inferredTypes?: Record<string, PropType>,
  source?: DataSourceDef | null
): EntitySchemaWithProvenance {
  const overrideFields = override?.fields ?? [];
  const publishedFields = published?.fields ?? [];
  const inferred = inferredTypes ?? {};

  const overrideByKey = new Map(overrideFields.map((f) => [f.key, f] as const));
  const publishedByKey = new Map(publishedFields.map((f) => [f.key, f] as const));
  const orderedKeys = collectOrderedFieldKeys(overrideFields, publishedFields, inferred);

  const fields = orderedKeys.map((key) =>
    mergeFieldWithProvenance(key, overrideByKey.get(key), publishedByKey.get(key), inferred[key])
  );

  // family — CÙNG luật ưu tiên với mergeEntitySchema(), khác ở chỗ nhánh cuối là "inferred" (suy
  // theo hình dạng `source`, AD-12 R4) thay vì "default" — inferFamily() LUÔN trả một giá trị hợp
  // lệ dựa trên hình dạng khai báo (dù `source` là null/undefined vẫn trả "document" một cách CÓ
  // CĂN CỨ, xem JSDoc inferFamily()), khác `role`/`label` vốn không có căn cứ nào để suy.
  const family: ValueWithProvenance<"document" | "fact"> =
    override?.family !== undefined
      ? { value: override.family, source: "override" }
      : published?.family !== undefined
        ? { value: published.family, source: "published" }
        : { value: inferFamily(source), source: source != null ? "inferred" : "default" };

  return { family, fields };
}

/**
 * S17.4b — bản có PROVENANCE của `resolveEntitySchema()`: hoà override đã lưu → schema kho công
 * bố → suy từ mẫu item, TỪNG THUỘC TÍNH kèm nguồn gốc. Đây là hàm `EditEntitySchemaModal` gọi để
 * vẽ màn hình sửa schema (AC3).
 */
export function resolveEntitySchemaWithProvenance(
  override: PartialEntitySchema | undefined,
  published: PartialEntitySchema | null | undefined,
  items: CollectionItem[],
  source?: DataSourceDef | null
): EntitySchemaWithProvenance {
  return mergeEntitySchemaWithProvenance(override, published ?? undefined, inferPropTypes(items), source);
}

/* ============================================================
   S17.4b (AD-2, AC4/AC8) — GHI override. `CollectionDef.schema` (đã lưu) CHÍNH LÀ tham số
   `override` ở trên (xem config-modal.ts `ensureFieldTypes()`: `this.store?.getCollection(id)
   ?.schema` truyền thẳng vào `resolveEntitySchema()` làm `override`) — tức về BẢN CHẤT RUNTIME nó
   là `PartialEntitySchema` (chỉ những gì người dùng thật sự khai), dù khai kiểu `EntitySchema`
   (đầy đủ) trong `CollectionDef` vì đó là kiểu ĐÃ CÓ SẴN từ S17.1 (gate `verify:entity-schema`
   khoá literal `schema?: EntitySchema`, không đổi được ở story này). Hai hàm dưới đây luôn trả
   `PartialEntitySchema` THẬT SỰ partial; nơi ghi vào `CollectionDef.schema` (store.ts) ép kiểu
   MỘT LẦN ở đúng biên đó — xem chú thích tại `DashboardStore.updateCollectionSchema()`.
   ============================================================ */

/** Field object rỗng (không còn thuộc tính override nào ngoài `key`) → dọn khỏi mảng, không để
 * rác `{ key }` không mang thông tin (điểm dễ trượt #3 của story: "đừng để override nuốt hết" áp
 * dụng NGƯỢC — cũng đừng để override phình rác không cần thiết). */
function pruneEmptyField(f: PartialFieldSpec): PartialFieldSpec | null {
  const { key: _key, ...rest } = f;
  const hasAny = Object.values(rest).some((v) => v !== undefined);
  return hasAny ? f : null;
}

/**
 * AC4 (lưu) + AC8 (bỏ ghi đè) + điểm dễ trượt #3 ("đừng để override nuốt hết") — set/xoá ĐÚNG MỘT
 * thuộc tính của ĐÚNG MỘT field trong override đã lưu, trả override MỚI. KHÔNG đụng field khác,
 * KHÔNG đụng thuộc tính khác của CHÍNH field đang sửa — đây là hàm DUY NHẤT `EditEntitySchemaModal`
 * được gọi khi người dùng đổi một ô trên bảng, để đảm bảo field người dùng không chạm tới không
 * bao giờ bị ghi vào override (khác vẽ lại NGUYÊN object đã hoà, vốn sẽ đóng băng MỌI field).
 *
 * `value === undefined` = AC8 "bỏ ghi đè": xoá thuộc tính đó khỏi override, field rơi về nguồn
 * dưới (kho công bố → suy dữ liệu → mặc định) ở lần hoà tiếp theo. Field hết thuộc tính override
 * sau khi xoá thì dọn LUÔN khỏi mảng (`pruneEmptyField`).
 *
 * Bất biến — không sửa `override` đầu vào, luôn trả object/mảng MỚI.
 */
export function setFieldOverrideAttr<K extends "label" | "role" | "type" | "unit" | "defaultAgg" | "status" | "numberFormat" | "rules">(
  override: PartialEntitySchema | undefined,
  fieldKey: string,
  attr: K,
  value: FieldSpec[K] | undefined
): PartialEntitySchema {
  const fields = override?.fields ?? [];
  const idx = fields.findIndex((f) => f.key === fieldKey);
  const current: PartialFieldSpec = idx >= 0 ? fields[idx] : { key: fieldKey };
  const updated: PartialFieldSpec = { ...current };
  if (value === undefined) delete updated[attr];
  else updated[attr] = value;
  const pruned = pruneEmptyField(updated);

  const nextFields = [...fields];
  if (idx >= 0) {
    if (pruned) nextFields[idx] = pruned;
    else nextFields.splice(idx, 1);
  } else if (pruned) {
    nextFields.push(pruned);
  }
  return { ...override, fields: nextFields };
}

/**
 * AC5 (family sửa được) + AC8 (bỏ ghi đè) — set/xoá override của `family`. `value === undefined`
 * = bỏ ghi đè, family rơi về nguồn dưới (kho công bố → suy hình dạng `source`) ở lần hoà tiếp
 * theo. Tách khỏi `setFieldOverrideAttr()` vì `family` sống ở TOP-LEVEL của `EntitySchema`, không
 * phải một thuộc tính của field.
 */
export function setFamilyOverride(
  override: PartialEntitySchema | undefined,
  value: EntitySchema["family"] | undefined
): PartialEntitySchema {
  const next: PartialEntitySchema = { ...override };
  if (value === undefined) delete next.family;
  else next.family = value;
  return next;
}

/* ============================================================
   S17.6 (AD-12 R13, AC1/AC2/AC3/AC4/AC6) — `unit` là siêu dữ liệu HIỂN THỊ, KHÔNG tham gia tính
   toán, KHÔNG tự quy đổi tiền tệ. Hai hàm THUẦN dưới đây chỉ trả lời "có nên chặn cấu hình
   không"/"unit mặc định của trường chia là gì" — KHÔNG được `aggregate.ts`/`query.ts` gọi tới
   (guard `verify:unit-metadata` quét cấm chuỗi "unit" ở hai file đó, giữ đúng AC1).
   ============================================================ */

/** AC2/AC6 — kết quả kiểm nhiều field cùng tham gia MỘT phép gộp có khác `unit` không. */
export interface UnitCompatResult {
  compatible: boolean;
  /** Các unit KHÁC NHAU đang xung đột (rỗng khi compatible=true) — dùng để hiện thông báo cụ thể. */
  conflicting: string[];
}

/**
 * AC2/AC4/AC6 — hàm THUẦN kiểm tương thích `unit` giữa NHIỀU field. `undefined` (field thiếu
 * unit) KHÔNG tính là một unit riêng — bị LOẠI trước khi so sánh (AC4: thiếu là CHƯA BIẾT, không
 * phải xung đột — coi thiếu là khác thì chặn nhầm gần như mọi phép gộp). Chỉ khi có từ HAI unit
 * ĐÃ BIẾT khác nhau trở lên mới coi là xung đột; một unit đã biết (dù kèm bao nhiêu field thiếu
 * unit) vẫn hợp lệ. Không mutate `units` đầu vào, luôn trả object mới (AC6: thuần, tất định).
 */
export function checkUnitCompatible(units: Array<string | undefined>): UnitCompatResult {
  const known = units.filter((u): u is string => u !== undefined && u !== "");
  const distinct = Array.from(new Set(known));
  if (distinct.length <= 1) return { compatible: true, conflicting: [] };
  return { compatible: false, conflicting: distinct };
}

/**
 * AC3 — unit MẶC ĐỊNH của một trường tính toán dạng CHIA hai field (vd `ROAS = revenue / spend`).
 * Chia luôn ra TỈ LỆ KHÔNG ĐƠN VỊ (`undefined`) — kể cả hai field CÙNG unit (VND/VND vẫn là tỉ
 * lệ, không phải VND), đúng AD-12 R13 "không tự quy đổi/suy unit". `declaredUnit` là unit người
 * dùng TỰ khai cho trường tính toán (`CalculatedField.unit`) — luôn THẮNG luật mặc định này.
 * `numeratorUnit`/`denominatorUnit` KHÔNG dùng trong công thức (luật không phụ thuộc unit hai
 * field chia) — giữ tham số để rõ Ý ĐỊNH gọi tại call site, và để chỗ nối evaluator sau này
 * (S18.1, CHƯA cài) đọc đúng ngữ cảnh mà không phải đổi chữ ký hàm.
 */
export function resolveDivisionUnit(
  declaredUnit: string | undefined,
  _numeratorUnit: string | undefined,
  _denominatorUnit: string | undefined
): string | undefined {
  return declaredUnit;
}
