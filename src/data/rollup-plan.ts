// #80 — Kế hoạch bảng tổng hợp của một nguồn trên một Dashboard, suy từ cấu hình widget. THUẦN.
// Cột phân nhóm = mọi cột Dashboard nhắc tới bằng ĐÚNG tên (Phương diện, Breakdown, Cột, mức Xem chi tiết, bộ lọc,
// lọc chéo, Field ngày, sắp xếp, `[cột]` trong biểu thức, `<Entity> › cột`) + khoá Quan hệ + Field ngày của Entity.
// Cột số = prop của Chỉ số (và `[cột]` trong Chỉ số biểu thức "Sau khi gộp"). Chỉ số KHÔNG làm cột phân nhóm — nếu
// không bảng gộp to bằng bảng thô. Khớp đúng tên (không khớp chuỗi con) để id/tiêu đề widget không thành cột phân nhóm.
import type { CollectionDef, SavedViewDef, WidgetInstance } from "../types";
import type { DataSpec, Dimension } from "./source-types";
import type { PartialEntitySchema } from "./entity-schema";
import { canonicalStringify } from "./entity-identity";
import { fieldsWithPublished } from "./effective-schema";
import type { RelationDef } from "./relations";
import type { WidgetColumnKind } from "./used-columns";
import { TITLE_KEY, type RollupPlan } from "./rollup";

export interface RollupPlanCtx {
  dashboard: { widgets?: WidgetInstance[] } | undefined;
  views: readonly SavedViewDef[];
  relations: readonly RelationDef[];
  kindOf: (type: string) => WidgetColumnKind;
  /** DataSpec của widget biểu đồ (kể cả cấu hình cũ chưa có dataSpec); undefined = không phải biểu đồ. */
  specOf: (w: WidgetInstance) => DataSpec | undefined;
}

type Field = { key: string; type?: string };

const REF = /\[([^[\]]+)\]/g;

/** Ô chữ hiển thị (tiêu đề, nhãn, icon…): trùng tên cột cũng không phải là dùng cột. */
const DISPLAY_KEYS = new Set(["id", "type", "name", "title", "label", "subtitle", "desc", "icon", "unit", "sourceTag", "emptyText", "note", "color", "accent"]);

function collectStrings(v: unknown, out: string[]): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => collectStrings(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!DISPLAY_KEYS.has(k)) collectStrings(x, out);
  return out;
}

/** `[cột]` trong biểu thức (bỏ tham chiếu qua Quan hệ `[Entity › cột]` và Parameter `[@tên]`). */
function exprRefs(expr: string | undefined): string[] {
  return [...(expr ?? "").matchAll(REF)].map((m) => m[1].trim()).filter((r) => !r.includes(" › ") && !r.startsWith("@"));
}

/** Chuỗi nhắc tới cột `k`: đúng tên, `"k"` (JSON bộ lọc), `[k]` (biểu thức) hoặc `… › k` (Field qua Quan hệ). */
function mentions(texts: readonly string[], k: string): boolean {
  return texts.some((t) => t === k || t.includes(`"${k}"`) || t.includes(`[${k}]`) || t.endsWith(` › ${k}`));
}

function boundTo(w: WidgetInstance, entityId: string, views: readonly SavedViewDef[]): SavedViewDef | null | undefined {
  const view = typeof w.config?.viewId === "string" ? views.find((v) => v.id === w.config.viewId) : undefined;
  const bound = w.config?.collectionId === entityId || (!w.config?.collectionId && view?.collectionId === entityId);
  return bound ? view ?? null : undefined;
}

/** Kế hoạch cho MỘT Entity; undefined = không widget nào của Dashboard gắn Entity này hoặc không biết cột của nguồn. */
export function rollupPlan(entity: Pick<CollectionDef, "id" | "schema">, fields: readonly Field[], ctx: RollupPlanCtx): RollupPlan | undefined {
  const known = [...new Set(fields.map((f) => f.key).filter(Boolean))];
  if (!known.length) return undefined;
  const widgets = ctx.dashboard?.widgets ?? [];
  const bound = widgets.map((w) => ({ w, view: boundTo(w, entity.id, ctx.views) })).filter((b) => b.view !== undefined);
  if (!bound.length) return undefined;

  const measures = new Set<string>();
  const plainDims = new Set<string>(); // Field ngày dùng làm Phương diện không có mức gom → giữ nguyên giờ
  const specs = new Map<WidgetInstance, DataSpec>();
  for (const { w } of bound) {
    const spec = ctx.kindOf(w.type) === "aggregate" ? ctx.specOf(w) : undefined;
    if (!spec) continue;
    specs.set(w, spec);
    for (const m of spec.measures) {
      if (m.expr) {
        if (m.stage !== "row") exprRefs(m.expr).forEach((r) => measures.add(r));
      } else if (m.prop && !m.prop.includes(" › ")) measures.add(m.prop);
    }
    ([spec.dimension, spec.breakdown, spec.column] as Array<Dimension | undefined>).forEach((d) => d?.prop && !d.granularity && plainDims.add(d.prop));
  }
  // Cấu hình Dashboard trừ danh sách Chỉ số của widget gắn Entity (đã tính riêng ở trên).
  const stripped = widgets.map((w) => {
    const spec = specs.get(w);
    return spec ? { ...w, config: { ...w.config, dataSpec: { ...spec, measures: [] } } } : w;
  });
  const texts = collectStrings({ ...ctx.dashboard, widgets: stripped }, []);
  for (const { view } of bound) if (view) collectStrings([view.query, view.config?.dateProp, view.config?.titleProp, view.config?.statusProp], texts);
  for (const c of entity.schema?.calculated ?? []) {
    // Trường "Trên từng dòng" tính lại trên dòng gộp → cột nó đọc phải là cột phân nhóm; "Sau khi gộp" đọc Chỉ số.
    if (!mentions(texts, c.key) && !measures.has(c.key)) continue;
    if (c.stage === "row") texts.push(...exprRefs(c.expr).map((r) => `[${r}]`));
    else exprRefs(c.expr).forEach((r) => measures.add(r));
  }
  const relKeys = ctx.relations.flatMap((r) => [...(r.fromEntity === entity.id ? [r.fromField] : []), ...(r.toEntity === entity.id ? [r.toField] : [])]);
  const dateFields = fields.filter((f) => f.type === "date").map((f) => f.key);
  const keys = known.filter((k) => relKeys.includes(k) || mentions(texts, k));
  // Field ngày đầu tiên của Entity là Field ngày mặc định của biểu đồ (dateFieldOf) → luôn giữ.
  if (dateFields[0] && !keys.includes(dateFields[0])) keys.push(dateFields[0]);
  if (mentions(texts, TITLE_KEY) || relKeys.includes(TITLE_KEY)) keys.push(TITLE_KEY);
  const dayKeys = keys.filter((k) => dateFields.includes(k) && !plainDims.has(k));
  const viewDate = bound.map((b) => b.view?.config?.dateProp).find((p): p is string => typeof p === "string" && dayKeys.includes(p));
  const since = [viewDate, ...dayKeys].find((k) => k && /^[^,()]+$/.test(k));
  const plan: RollupPlan = {
    keys: [...new Set(keys)].sort(),
    measures: [...measures].filter((f) => known.includes(f) || known.includes(f.replace(/\.length$/, ""))).sort(),
    dayKeys: dayKeys.sort(),
    ...(since ? { since } : {}),
  };
  return plan;
}

/** Kế hoạch cho `source` trên Dashboard (mọi Entity cùng nguồn gộp chung một bảng). Dùng bởi view.ts. */
export function dashboardRollupPlan(
  source: unknown,
  published: PartialEntitySchema | null,
  ctx: RollupPlanCtx & { collections: readonly CollectionDef[] }
): RollupPlan | undefined {
  const key = canonicalStringify(source);
  const entities = ctx.collections.filter((c) => canonicalStringify(c.source) === key);
  const plans = entities
    .map((c) => rollupPlan(c, fieldsWithPublished(c, published), ctx)) // Schema hiệu lực: cùng bộ Field biểu đồ đọc lúc chạy
    .filter((p): p is RollupPlan => !!p);
  if (!plans.length) return undefined;
  const union = (pick: (p: RollupPlan) => string[]) => [...new Set(plans.flatMap(pick))].sort();
  const dayKeys = union((p) => p.dayKeys).filter((k) => plans.every((p) => !p.keys.includes(k) || p.dayKeys.includes(k)));
  const since = plans.map((p) => p.since).find((s) => s && dayKeys.includes(s));
  return { keys: union((p) => p.keys), measures: union((p) => p.measures), dayKeys, ...(since ? { since } : {}) };
}
