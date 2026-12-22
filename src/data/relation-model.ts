// #63 màn 10/14 — logic THUẦN của Mô hình dữ liệu (không DOM, không vault): Quan hệ lệch (Q16),
// Gợi ý từ wikilink (Q11), tác động khi xoá Entity (Q15), Quan hệ đi kèm gói dashboard (Q5).
import { readProp } from "./derived-props";
import { exprFieldRefs, parseExpr } from "./expr";
import { keyCollisions, manyKey, oneSideIndex, pairTaken, relationsOf, splitRelRef, validateRelation, type RelationDef, type ResolveLink } from "./relations";
import type { CollectionItem } from "./source-types";
import type { CollectionDef, DashboardDef, SavedViewDef, WidgetInstance } from "../types";
import { vt } from "../i18n";

/** Field có mặt trong ít nhất một bản ghi; "title" (tên note) luôn có. */
export function fieldsOf(rows: CollectionItem[]): Set<string> {
  const out = new Set<string>(["title"]);
  for (const r of rows) for (const k of Object.keys(r.properties)) out.add(k);
  return out;
}

export interface RelationHealth {
  state: "ok" | "drift" | "multi";
  /** Lệch: phía nào mất Field khoá. */
  side?: "from" | "to";
  field?: string;
  /** Không dùng được: số bản ghi chứa nhiều link. */
  multi?: number;
  /** Khoá phía một trỏ tới nhiều bản ghi (dòng phía nhiều trỏ tới chúng vào "Không khớp"). */
  collisions?: string[];
}

/** Q16 — Field khoá mất ở kho thì "lệch" (không tự dò Field thay thế); nhiều link thì "không dùng được" (Q8). Chưa nạp được = không kết luận. */
export function relationHealth(rel: RelationDef, fromFields: Set<string> | undefined, toFields: Set<string> | undefined, manyRows: CollectionItem[] | undefined, oneRows?: CollectionItem[]): RelationHealth {
  if (fromFields && !fromFields.has(rel.fromField)) return { state: "drift", side: "from", field: rel.fromField };
  if (toFields && !toFields.has(rel.toField)) return { state: "drift", side: "to", field: rel.toField };
  if (manyRows && !validateRelation({ ...rel, fromEntity: "", toEntity: "-" }, manyRows).ok) {
    return { state: "multi", multi: manyRows.filter((r) => isMulti(readKey(r, rel.fromField))).length };
  }
  const collisions = oneRows ? keyCollisions(oneRows, rel.toField) : [];
  return collisions.length ? { state: "ok", collisions } : { state: "ok" };
}

const readKey = (r: CollectionItem, f: string): unknown => (f === "title" ? r.title : readProp(r.properties, f));
const isMulti = (v: unknown): boolean => (Array.isArray(v) ? v.length > 1 : (`${(v ?? "") as string}`.match(/\[\[/g) || []).length > 1);
/** Khoá chuẩn hoá của MỌI link trong giá trị — chỉ để chọn Entity đích cho Gợi ý, không dùng làm khoá nối (Q8). */
function allLinkKeys(v: unknown, resolveLink?: ResolveLink): string[] {
  return linkValues(v).flatMap((s) => [...s.matchAll(/\[\[([^\]|#]+)/g)].map((m) => (resolveLink?.(m[1].trim()) ?? m[1].trim().split("/").pop() ?? "").toLowerCase()));
}
const linkValues = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v === undefined || v === null ? [] : [`${v as string}`]);

export interface RelationSuggestion {
  fromEntity: string;
  fromField: string;
  toEntity: string;
  toField: "title";
  matched: number;
  total: number;
  /** >0 = có bản ghi nhiều link → Gợi ý "Không dùng được". */
  multi: number;
  /** Tỉ lệ khoá có giá trị tìm được bản ghi phía một (0–1). */
  rate: number;
}

/** Ngưỡng Gợi ý: ≥ 50% khoá có giá trị khớp và ≥ 2 dòng khớp. */
export const MIN_SUGGEST_RATE = 0.5;
export const MIN_SUGGEST_HITS = 2;
/** Dòng khớp phải phủ ≥ 30% mọi dòng phía nhiều — khoá trống phần lớn thì chưa phải Quan hệ thật. */
export const MIN_SUGGEST_COVER = 0.3;

/** Q11 — property mà phần lớn giá trị là wikilink trỏ về Note của Entity khác → Gợi ý (người dùng duyệt, không tự tạo). */
export function suggestRelations(entities: Array<{ id: string; rows: CollectionItem[] }>, rels: RelationDef[], resolveLink?: ResolveLink): RelationSuggestion[] {
  const out: RelationSuggestion[] = [];
  const idx = new Map(entities.map((e) => [e.id, oneSideIndex(e.rows, "title")]));
  for (const a of entities) {
    const keys = [...fieldsOf(a.rows)].filter((k) => k !== "title");
    for (const field of keys) {
      const filled = a.rows.filter((r) => linkValues(readProp(r.properties, field)).some((s) => s.trim() !== ""));
      const linked = filled.filter((r) => linkValues(readProp(r.properties, field)).some((s) => /\[\[/.test(s)));
      if (!linked.length || linked.length * 2 < filled.length) continue;
      const rel = (to: string): RelationDef => ({ id: "", fromEntity: a.id, fromField: field, toEntity: to, toField: "title" });
      let best: RelationSuggestion | undefined;
      for (const b of entities) {
        if (b.id === a.id || pairTaken(rels, { fromEntity: a.id, toEntity: b.id })) continue;
        const bIdx = idx.get(b.id)!;
        const matched = a.rows.filter((r) => {
          const k = manyKey(r, rel(b.id), resolveLink);
          return k !== undefined && bIdx.has(k);
        }).length;
        const multiHits = linked.filter((r) => isMulti(readProp(r.properties, field)) && allLinkKeys(readProp(r.properties, field), resolveLink).some((k) => bIdx.has(k))).length;
        const hits = matched + multiHits;
        const rate = hits / filled.length;
        // Chỉ gợi ý khi khớp đáng kể — tránh vài tên trùng tình cờ phủ đầy khung vẽ.
        if (hits < MIN_SUGGEST_HITS || rate < MIN_SUGGEST_RATE || hits < MIN_SUGGEST_COVER * a.rows.length) continue;
        if (!best || rate > best.rate) {
          best = { fromEntity: a.id, fromField: field, toEntity: b.id, toField: "title", matched, total: a.rows.length, multi: linked.filter((r) => isMulti(readProp(r.properties, field))).length, rate };
        }
      }
      if (best) out.push(best);
    }
  }
  return out.sort((x, y) => y.rate - x.rate);
}

export interface DeleteImpact {
  relations: RelationDef[];
  widgets: Array<{ widgetId: string; title: string; type: string; dashboardName: string }>;
  calculated: Array<{ entityName: string; key: string; label: string; expr: string }>;
  /** #72 — Dashboard đang gắn Entity này (sẽ rời khi xoá). */
  dashboards: Array<{ dashboardId: string; dashboardName: string }>;
}

/** Tham chiếu `<id> › field` trong cấu hình widget: ô Field (chuỗi nguyên) và `[id › field]` trong biểu thức. `known` = id Entity có thật. */
export function configRelRefs(cfg: unknown, known?: Set<string>): Array<{ entity: string; field: string }> {
  const out: Array<{ entity: string; field: string }> = [];
  const push = (r: { entity: string; field: string } | undefined) => r && (!known || known.has(r.entity)) && out.push(r);
  const walk = (v: unknown, depth: number): void => {
    if (depth > 8 || v === null || v === undefined) return;
    if (typeof v === "string") {
      if (v.includes("[")) for (const m of v.matchAll(/\[([^[\]]+)\]/g)) push(splitRelRef(m[1]));
      else push(splitRelRef(v));
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1));
    else if (typeof v === "object") Object.values(v as Record<string, unknown>).forEach((x) => walk(x, depth + 1));
  };
  walk(cfg, 0);
  return out;
}

/** Quan hệ một widget cần: từ Entity của nó tới Entity tham chiếu (phía một), hoặc từ Entity tham chiếu (anh em) tới phía một chung. */
export function relationsUsedBy(cfg: Record<string, unknown>, rels: RelationDef[]): RelationDef[] {
  const own = typeof cfg.collectionId === "string" ? cfg.collectionId : undefined;
  if (!own) return [];
  const refs = new Set(configRelRefs(cfg).map((r) => r.entity));
  const ones = new Set(rels.filter((r) => r.fromEntity === own && refs.has(r.toEntity)).map((r) => r.toEntity));
  return rels.filter((r) => (r.fromEntity === own && ones.has(r.toEntity)) || (refs.has(r.fromEntity) && ones.has(r.toEntity)));
}

/** Widget dùng Quan hệ `rel` (đếm khi xoá Quan hệ). */
export function widgetsUsingRelation(dashboards: DashboardDef[], rel: RelationDef, rels: RelationDef[]): WidgetInstance[] {
  return dashboards.flatMap((d) => d.widgets || []).filter((w) => relationsUsedBy(w.config || {}, rels).some((r) => r.id === rel.id));
}

/** Entity các widget cần để chạy: Entity gốc + Entity tham chiếu qua Quan hệ + phía một của mọi Quan hệ đi ra từ tập đó (Q5). */
export function referencedEntityIds(widgets: WidgetInstance[], rels: RelationDef[], seed: Iterable<string> = []): Set<string> {
  const ids = new Set<string>(seed);
  for (const w of widgets) {
    const cfg = w.config || {};
    if (typeof cfg.collectionId === "string") ids.add(cfg.collectionId);
    for (const r of configRelRefs(cfg)) ids.add(r.entity);
  }
  for (const r of rels) if (ids.has(r.fromEntity)) ids.add(r.toEntity);
  return ids;
}

/** Q15 — những gì hỏng khi xoá Entity: Quan hệ (xoá cùng), widget dùng nó (trực tiếp hoặc qua View), trường tính toán tham chiếu `[id › field]` (Q13). */
export function entityDeleteImpact(
  data: { collections?: CollectionDef[]; views?: SavedViewDef[]; dashboards: DashboardDef[]; relations?: RelationDef[] },
  entityId: string
): DeleteImpact {
  const viewIds = new Set((data.views || []).filter((v) => v.collectionId === entityId).map((v) => v.id));
  const widgets: DeleteImpact["widgets"] = [];
  for (const d of data.dashboards) {
    for (const w of d.widgets || []) {
      const cfg = w.config || {};
      const viaRef = configRelRefs(cfg).some((r) => r.entity === entityId);
      if (cfg.collectionId === entityId || viaRef || (typeof cfg.viewId === "string" && viewIds.has(cfg.viewId))) {
        widgets.push({ widgetId: w.id, title: typeof cfg.title === "string" && cfg.title ? cfg.title : w.type, type: w.type, dashboardName: d.name });
      }
    }
  }
  const self = (data.collections || []).find((c) => c.id === entityId);
  const prefixes = [entityId, self?.name].filter((p): p is string => !!p);
  const calculated: DeleteImpact["calculated"] = [];
  for (const c of data.collections || []) {
    if (c.id === entityId) continue;
    for (const f of c.schema?.calculated || []) {
      const parsed = parseExpr(f.expr);
      const keys = parsed.ok ? exprFieldRefs(parsed.ast) : [];
      if (keys.some((k) => prefixes.includes(splitRelRef(k)?.entity ?? ""))) calculated.push({ entityName: c.name, key: f.key, label: f.label, expr: f.expr });
    }
  }
  const dashboards = data.dashboards
    .filter((d) => Array.isArray(d.entityIds) && d.entityIds.includes(entityId))
    .map((d) => ({ dashboardId: d.id, dashboardName: d.name }));
  return { relations: relationsOf(data.relations || [], entityId), widgets, calculated, dashboards };
}

/** Q5 — Quan hệ mà cả hai đầu nằm trong tập Entity của gói. */
export function relationsWithin(rels: RelationDef[], ids: Set<string>): RelationDef[] {
  return rels.filter((r) => ids.has(r.fromEntity) && ids.has(r.toEntity));
}

/** Chỉ giữ Quan hệ đủ chuỗi id/Field (data.json/gói nhập là dữ liệu không đáng tin); dựng object mới. */
export function sanitizeRelations(raw: unknown): RelationDef[] {
  if (!Array.isArray(raw)) return [];
  const ok = (v: unknown): v is string => typeof v === "string" && v !== "";
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && ["id", "fromEntity", "fromField", "toEntity", "toField"].every((k) => ok((r as Record<string, unknown>)[k])))
    .map((r) => ({ id: r.id as string, fromEntity: r.fromEntity as string, fromField: r.fromField as string, toEntity: r.toEntity as string, toField: r.toField as string }));
}

/** Nhập gói: thêm Quan hệ có hai đầu là Entity có thật, bỏ id trùng. Cặp đã có Quan hệ KHÁC (khác Field khoá) thì giữ cái đang có và báo xung đột. */
export function mergeRelationsReport(existing: RelationDef[], incoming: RelationDef[], entityIds: Set<string>): { relations: RelationDef[]; conflicts: RelationDef[] } {
  const out = [...existing];
  const conflicts: RelationDef[] = [];
  const same = (a: RelationDef, b: RelationDef) => a.fromField === b.fromField && a.toField === b.toField;
  for (const r of incoming) {
    if (r.fromEntity === r.toEntity || !entityIds.has(r.fromEntity) || !entityIds.has(r.toEntity)) continue;
    if (out.some((x) => x.id === r.id)) continue;
    const taken = out.find((x) => pairTaken([x], r));
    if (taken) {
      if (!(taken.fromEntity === r.fromEntity && same(taken, r))) conflicts.push(r);
      continue;
    }
    out.push(r);
  }
  return { relations: out, conflicts };
}

export const mergeRelations = (existing: RelationDef[], incoming: RelationDef[], entityIds: Set<string>): RelationDef[] =>
  mergeRelationsReport(existing, incoming, entityIds).relations;

/** Chữ có chỗ in đậm: phần tử `[s]` là đoạn đậm. UI dựng bằng createEl, không innerHTML. */
export type RichText = Array<string | [string]>;

export type FieldKind = "num" | "date" | "link" | "text";

/** Kiểu Field suy từ giá trị thật: có wikilink → link; mọi giá trị là số → num; ngày ISO → date; còn lại chữ. */
export function fieldKind(rows: CollectionItem[], field: string): FieldKind {
  const vals = rows.map((r) => readKey(r, field)).filter((v) => v !== undefined && v !== null && `${v as string}`.trim() !== "");
  if (!vals.length) return "text";
  if (vals.some((v) => linkValues(v).some((s) => /\[\[/.test(s)))) return "link";
  if (vals.every((v) => typeof v === "number")) return "num";
  if (vals.every((v) => /^\d{4}-\d{2}-\d{2}/.test(String(v)))) return "date";
  return "text";
}

/** Khoá duy nhất: mỗi bản ghi một giá trị khác nhau (tên note luôn duy nhất theo file). */
function uniqueKey(rows: CollectionItem[] | undefined, field: string): boolean {
  if (field === "title") return true;
  // Cột wikilink trỏ đi nơi khác — luôn là phía nhiều, dù giá trị tình cờ không lặp.
  if (!rows?.length || fieldKind(rows, field) === "link") return false;
  const seen = new Set<string>();
  for (const r of rows) {
    const v = `${(readKey(r, field) ?? "") as string}`.trim().toLowerCase();
    if (!v || seen.has(v)) return false;
    seen.add(v);
  }
  return true;
}

export interface RelationDraft {
  fromEntity: string;
  fromField: string;
  toEntity: string;
  toField: string;
}

export interface DraftCheck {
  draft: RelationDraft;
  /** Đã tự đảo chiều vì phía kia mới có khoá duy nhất. */
  swapped?: boolean;
  error?: RichText;
}

/** Kiểm sống hộp Tạo/Sửa Quan hệ: cùng Entity, khoá duy nhất (tự đảo chiều), kiểu cột, nhiều link, cặp đã có. */
export function checkDraft(d: RelationDraft, rowsOf: (id: string) => CollectionItem[] | undefined, others: RelationDef[]): DraftCheck {
  if (d.fromEntity === d.toEntity) return { draft: d, error: [vt("Hai phía là cùng một Entity. Chọn Entity khác cho một phía.")] };
  let draft = d;
  let swapped = false;
  if (!uniqueKey(rowsOf(d.toEntity), d.toField) && uniqueKey(rowsOf(d.fromEntity), d.fromField)) {
    draft = { fromEntity: d.toEntity, fromField: d.toField, toEntity: d.fromEntity, toField: d.fromField };
    swapped = true;
  }
  const label = (f: string) => (f === "title" ? vt("Tên note") : f);
  if (!uniqueKey(rowsOf(draft.toEntity), draft.toField)) {
    return { draft, error: [vt("Không bên nào có khoá duy nhất. "), [label(d.fromField)], vt(" và "), [label(d.toField)], vt(" đều lặp lại giữa các bản ghi, nên không biết bên nào là phía một. Thả lên cột định danh (vd "), [vt("Tên note")], vt(") của Entity phía một.")] };
  }
  const many = rowsOf(draft.fromEntity) ?? [];
  const kind = fieldKind(many, draft.fromField);
  if (kind === "num" || kind === "date") {
    return { draft, swapped, error: [vt("Cột "), [label(draft.fromField)], vt(" là {v0}, không khớp với tên note. Khoá phía nhiều phải là chữ hoặc wikilink.", { v0: kind === "date" ? vt("ngày") : vt("số") })] };
  }
  const multi = many.filter((r) => isMulti(readKey(r, draft.fromField))).length;
  if (multi) return { draft, swapped, error: [vt("Cột "), [label(draft.fromField)], vt(" có "), [vt("{multi} bản ghi chứa nhiều link", { multi })], vt(" — nhiều–nhiều, chưa hỗ trợ.")] };
  if (pairTaken(others, draft)) return { draft, swapped, error: [vt("Hai Entity này đã có Quan hệ.")] };
  return swapped ? { draft, swapped } : { draft };
}

/** Id bố cục mặc định "Tất cả Entity": hiện mọi Entity, chỉ lưu vị trí thẻ. */
export const ALL_LAYOUT_ID = "all";

/** Bố cục có tên của Mô hình dữ liệu (tab dưới): tập con Entity + vị trí thẻ trên khung vẽ. */
export interface ModelLayout {
  id: string;
  name: string;
  /** Không có = mọi Entity (chỉ bố cục "Tất cả Entity"). */
  entityIds?: string[];
  positions: Record<string, [number, number]>;
  /** Entity có vị trí do máy tự xếp (người dùng chưa kéo) — được xếp lại mỗi lần mở. */
  auto?: string[];
}

/** Lọc bố cục từ data.json (không đáng tin): dựng object mới, bỏ vị trí không phải hai số hữu hạn. */
export function sanitizeModelLayouts(raw: unknown): ModelLayout[] {
  if (!Array.isArray(raw)) return [];
  const out: ModelLayout[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.id !== "string" || !o.id || typeof o.name !== "string") continue;
    const positions: Record<string, [number, number]> = {};
    if (o.positions && typeof o.positions === "object") {
      for (const [k, v] of Object.entries(o.positions as Record<string, unknown>)) {
        if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
        if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n))) positions[k] = [v[0] as number, v[1] as number];
      }
    }
    // "Tất cả Entity" và tab dashboard (`dash:<id>`, tập Entity suy từ widget) chỉ lưu vị trí thẻ.
    if (o.id === ALL_LAYOUT_ID || o.id.startsWith("dash:")) {
      out.push({ id: o.id, name: o.name, positions, ...autoOf(o) });
      continue;
    }
    if (!Array.isArray(o.entityIds)) continue;
    out.push({ id: o.id, name: o.name, entityIds: o.entityIds.filter((x): x is string => typeof x === "string"), positions, ...autoOf(o) });
  }
  return out;
}

const autoOf = (o: Record<string, unknown>): { auto?: string[] } =>
  Array.isArray(o.auto) ? { auto: o.auto.filter((x): x is string => typeof x === "string") } : {};

/** Vị trí người dùng đã kéo. Bố cục lưu trước khi có `auto` (bản ca55528) coi như tự xếp hết: đặt lại một lần. */
export function manualPositions(l: ModelLayout): Record<string, [number, number]> {
  if (!l.auto) return {};
  const auto = new Set(l.auto);
  return Object.fromEntries(Object.entries(l.positions).filter(([k]) => !auto.has(k)));
}

/** Số đường Gợi ý vẽ khi không chọn Gợi ý nào (prototype chỉ hiện vài đường). */
export const MAX_DRAWN_SUGGESTIONS = 5;

/** Gợi ý được vẽ trên khung: đang chọn một Gợi ý → chỉ nó; không thì MAX_DRAWN_SUGGESTIONS đầu (đã xếp theo tỉ lệ khớp). */
export function suggestionsToDraw(ids: string[], selectedId: string | undefined): Set<string> {
  if (selectedId && ids.includes(selectedId)) return new Set([selectedId]);
  return new Set(ids.slice(0, MAX_DRAWN_SUGGESTIONS));
}

export type CardRole = "many" | "one" | "rest";

/** Xếp thẻ: cột phía nhiều, cột phía một, rồi lưới 4 cột; cột trống không chiếm chỗ (bắt đầu sát trái). */
export function placeCards(ids: string[], role: (id: string) => CardRole, height: (id: string) => number, top = 24): Record<string, [number, number]> {
  const LEFT = 24, COL_W = 316, GRID_W = 230, GRID_COLS = 4, GAP = 30;
  const out: Record<string, [number, number]> = {};
  let x = LEFT;
  for (const r of ["many", "one"] as const) {
    const col = ids.filter((id) => role(id) === r);
    if (!col.length) continue;
    let y = top;
    for (const id of col) {
      out[id] = [x, y];
      y += height(id) + GAP;
    }
    x += COL_W;
  }
  const rest = ids.filter((id) => role(id) === "rest");
  let y = top;
  rest.forEach((id, i) => {
    if (i > 0 && i % GRID_COLS === 0) y += Math.max(...rest.slice(i - GRID_COLS, i).map(height)) + GAP;
    out[id] = [x + (i % GRID_COLS) * GRID_W, y];
  });
  return out;
}
