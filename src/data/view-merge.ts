// S21.5 (AC1/AC2/AC5) — hoà field View-thuộc-tính từ BA tầng: ghi đè widget → View đã lưu → mặc
// định, kèm PROVENANCE (nguồn gốc) cho từng field. Đây là "gương" của công thức hoà thật ở
// registry.ts (resolveCollectionSpec()) — panel Sửa widget dùng ĐÚNG hàm này để không lệch với
// runtime đang chạy (Dev Notes story 21.5: "hai công thức song song chắc chắn sẽ lệch nhau", bài
// học stableStringify/canonicalStringify + resolveViewType() trong repo này).
//
// Module THUẦN — KHÔNG import "obsidian" (guard verify:layering), test được trong Node.
//
// Vì sao KHÔNG dùng lại `mergeFieldWithProvenance()` (data/entity-schema.ts, AD-12 R2): mô hình đó
// hoà BA nguồn ngữ nghĩa Entity (override/published/inferred/default) và trả về một `FieldSpec`
// (label/role/type/unit/defaultAgg) — 4 provenance, 5 thuộc tính con cố định. Tầng View/widget ở
// đây chỉ có HAI tầng thật (ghi đè widget → View đã lưu) cộng mặc định, và mỗi field là một GIÁ
// TRỊ ĐƠN (string/string[]/boolean), không phải object nhiều thuộc tính con. Ép vào khuôn 4 nguồn
// sẽ phải bịa ra "published"/"inferred" không tồn tại ở tầng này — đúng loại mô hình song song giả
// tương thích mà Dev Notes cảnh báo. Vẫn CÙNG Ý TƯỞNG (provenance kèm giá trị hoà), chỉ khác số
// tầng và hình dạng giá trị.
import type { CollectionViewConfig } from "./source-types";

/** AC2 — nguồn gốc của MỘT field View-thuộc-tính đã hoà. */
export type ViewFieldSource = "override" | "view" | "default";

/** Một giá trị đã hoà, kèm nguồn gốc. */
export interface MergedViewField {
  value: unknown;
  source: ViewFieldSource;
}

/** Danh sách 8 field View-thuộc-tính panel phải soi qua gương này (khớp resolveCollectionSpec). */
export const VIEW_MERGE_FIELD_KEYS = [
  "visibleProps",
  "titleProp",
  "statusProp",
  "coverProp",
  "dateProp",
  "groupProp",
  "cardSize",
  "showProps",
] as const;

/** 6 field chuỗi hoà theo đúng một công thức `||` (Set field khai trong VIEW_MERGE_FIELD_KEYS trừ
 * visibleProps/showProps — hai field có công thức riêng bên dưới). */
const STRING_OR_FIELD_KEYS = ["titleProp", "statusProp", "coverProp", "dateProp", "groupProp", "cardSize"] as const;

/**
 * Parse `visibleProps` từ config phẳng — MẢNG hoặc chuỗi JSON-mảng hoặc chuỗi ngăn-phẩy, rỗng/chỉ
 * khoảng trắng → `undefined`. Đây là BẢN SAO Y HỆT hàm cùng tên (không export) trong registry.ts —
 * registry.ts (`resolveCollectionSpec`) import hàm này thay vì tự giữ bản riêng, để không có nguy
 * cơ hai công thức lệch nhau qua thời gian (AC5).
 */
export function stringList(v: unknown): string[] | undefined {
  if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof v !== "string" || !v.trim()) return undefined;
  const trimmed = v.trim();
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed.map(String).map((s) => s.trim()).filter(Boolean);
  } catch {
    // fall through to comma-separated parsing
  }
  return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
}

/** override → view, giữ ĐÚNG ngữ nghĩa `||` (giá trị rỗng/falsy KHÔNG thắng, kể cả mảng rỗng vẫn
 * thắng vì `[] || x` === `[]` trong JS — cùng cách resolveCollectionSpec tính, không tự vẽ luật
 * "rỗng" riêng ở đây). */
function pickOr<T>(widgetVal: T | undefined, viewVal: T | undefined): MergedViewField {
  const merged: unknown = widgetVal || viewVal;
  if (widgetVal) return { value: merged, source: "override" };
  if (viewVal) return { value: merged, source: "view" };
  return { value: merged, source: "default" };
}

/**
 * Hoà 1 field View-thuộc-tính từ 3 tầng (ghi đè widget → View → default), kèm provenance. CÔNG
 * THỨC PHẢI KHỚP resolveCollectionSpec (AC5). override = widget tự đặt (truthy / với showProps là
 * !== undefined); view = thừa hưởng baseView; default = không tầng nào đặt.
 */
export function mergeViewField(
  key: string,
  widgetCfg: Record<string, unknown>,
  baseView: Partial<CollectionViewConfig> | undefined
): MergedViewField {
  const view = baseView ?? {};

  // showProps — công thức RIÊNG (không phải `||`): widget khai (kể cả false/"false") LUÔN thắng;
  // "khai" nghĩa là !== undefined, không phải truthy (đúng công thức resolveCollectionSpec).
  if (key === "showProps") {
    const widgetRaw = widgetCfg.showProps;
    if (widgetRaw !== undefined) {
      return { value: widgetRaw !== false && widgetRaw !== "false", source: "override" };
    }
    if (view.showProps !== undefined) {
      return { value: view.showProps, source: "view" };
    }
    return { value: undefined, source: "default" };
  }

  if (key === "visibleProps") {
    return pickOr(stringList(widgetCfg.visibleProps), view.visibleProps);
  }

  if ((STRING_OR_FIELD_KEYS as readonly string[]).includes(key)) {
    const widgetVal = widgetCfg[key] as string | undefined;
    const viewVal = (view as Record<string, unknown>)[key] as string | undefined;
    return pickOr(widgetVal, viewVal);
  }

  // Key ngoài 8 field khai ở trên — không thuộc nhóm này, trả default an toàn (không ném).
  return { value: undefined, source: "default" };
}

/** Hoà cả cụm field View-thuộc-tính → Record<key, MergedViewField>. */
export function mergeViewFields(
  widgetCfg: Record<string, unknown>,
  baseView: Partial<CollectionViewConfig> | undefined
): Record<string, MergedViewField> {
  const result: Record<string, MergedViewField> = {};
  for (const key of VIEW_MERGE_FIELD_KEYS) {
    result[key] = mergeViewField(key, widgetCfg, baseView);
  }
  return result;
}
