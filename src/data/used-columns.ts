// #77 — Cột nguồn mà một Dashboard thật sự dùng cho một Entity, để adapter remote chỉ tải các cột đó.
// THUẦN (không DOM, không vault). Nguyên tắc: thừa cột thì chỉ chậm, THIẾU cột thì số sai im lặng → luôn suy rộng:
// mọi chuỗi trong cấu hình Dashboard (widget dataSpec, biểu thức, bộ lọc, Field ngày, sắp xếp, `<id> › field`),
// View và trường tính toán của Entity; cộng khoá Quan hệ. Không chắc → trả undefined = lấy hết cột.
// Widget gắn Entity mà có thể hiện "mọi thuộc tính" (Bảng/Bộ sưu tập không khai cột, kiểu lạ) → không thu hẹp.
import type { CollectionDef, SavedViewDef, WidgetInstance } from "../types";
import { canonicalStringify } from "./entity-identity";
import type { RelationDef } from "./relations";
import { mergeViewField } from "./view-merge";

/** Bằng chứng dùng cột: `texts` khớp theo chuỗi con (biểu thức, JSON bộ lọc), `keys` khớp đúng tên (khoá Quan hệ). */
export interface ColumnRefs {
  texts: string[];
  keys: string[];
}

/** Cột title/định danh: luôn lấy nếu nguồn có, để `pickTitle` ra cùng tên dòng như khi tải đủ cột. */
const TITLE_COLUMNS = ["Title", "title", "Name", "name", "Id", "id"];

function collectStrings(v: unknown, out: string[]): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => collectStrings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => collectStrings(x, out));
  return out;
}

/**
 * Widget gắn Entity hiện những cột nào: "aggregate" = biểu đồ/KPI theo dataSpec (chỉ đọc cột cấu hình nêu tên);
 * "records" = Bộ sưu tập (Bảng/Danh sách/…) — chỉ an toàn khi khai danh sách cột khác rỗng; undefined = kiểu lạ.
 */
export type WidgetColumnKind = "aggregate" | "records" | undefined;

interface RefsCtx {
  dashboard: { widgets?: WidgetInstance[] } | undefined;
  views: readonly SavedViewDef[];
  relations: readonly RelationDef[];
  calculated?: ReadonlyArray<{ expr: string }>;
  kindOf: (type: string) => WidgetColumnKind;
}

/** Widget chỉ hiện cột nêu tên trong cấu hình của nó (hoặc View nó dùng)? Không chắc → false. */
function declaresColumns(w: WidgetInstance, view: SavedViewDef | undefined, kindOf: RefsCtx["kindOf"]): boolean {
  const kind = kindOf(w.type);
  if (kind === "aggregate") return true;
  if (kind !== "records") return false;
  const props = mergeViewField("visibleProps", w.config ?? {}, view?.config).value;
  return Array.isArray(props) && props.length > 0;
}

/** undefined = có widget gắn Entity có thể hiện mọi thuộc tính → phải lấy hết cột. */
export function columnRefs(entityId: string, ctx: RefsCtx): ColumnRefs | undefined {
  for (const w of ctx.dashboard?.widgets ?? []) {
    const view = typeof w.config?.viewId === "string" ? ctx.views.find((v) => v.id === w.config.viewId) : undefined;
    const bound = w.config?.collectionId === entityId || (!w.config?.collectionId && view?.collectionId === entityId);
    if (bound && !declaresColumns(w, view, ctx.kindOf)) return undefined;
  }
  const texts = collectStrings(ctx.dashboard, []);
  ctx.views.filter((v) => v.collectionId === entityId).forEach((v) => collectStrings([v.query, v.config], texts));
  (ctx.calculated ?? []).forEach((c) => texts.push(c.expr));
  const keys = ctx.relations.flatMap((r) => [
    ...(r.fromEntity === entityId ? [r.fromField] : []),
    ...(r.toEntity === entityId ? [r.toField] : []),
  ]);
  return { texts, keys };
}

/** Cột cần tải trong `known` (cột thật của nguồn). undefined = không thu hẹp được, lấy hết. */
export function usedColumns(known: readonly string[], refs: ColumnRefs): string[] | undefined {
  // `fields=` tách theo dấu phẩy: tên cột chứa dấu phẩy không gửi đúng được.
  if (!known.length || known.some((k) => !k || k.includes(","))) return undefined;
  const titles = known.filter((k) => TITLE_COLUMNS.includes(k));
  const needsTitle = refs.keys.includes("title") || refs.texts.includes("title");
  // Không có cột title rõ ràng thì `pickTitle` lấy chuỗi đầu tiên của dòng — thu hẹp cột sẽ đổi tên dòng.
  if (needsTitle && !titles.some((k) => !/^id$/i.test(k))) return undefined;
  const used = known.filter((k) => refs.keys.includes(k) || refs.texts.some((t) => t.includes(k)));
  if (!used.length) return undefined;
  return [...new Set([...titles, ...used])];
}


/** Bằng chứng cột cho `source` trên một Dashboard (mọi Entity cùng nguồn); undefined = lấy hết cột. Dùng bởi view.ts. */
export function dashboardColumnRefs(
  source: unknown,
  ctx: Omit<RefsCtx, "calculated"> & { collections: readonly CollectionDef[] }
): ColumnRefs | undefined {
  const key = canonicalStringify(source);
  const entities = ctx.collections.filter((c) => canonicalStringify(c.source) === key);
  if (!ctx.dashboard || !entities.length) return undefined;
  const refs = entities.map((c) => columnRefs(c.id, { ...ctx, calculated: c.schema?.calculated }));
  if (refs.some((r) => !r)) return undefined;
  return { texts: refs.flatMap((r) => r!.texts), keys: refs.flatMap((r) => r!.keys) };
}
