// #58 — Luật áp Cross-filter / Bộ lọc trên Dashboard theo Entity. THUẦN (không DOM) để test được.
// Clause chỉ áp lên Widget cùng Entity với Widget phát ra nó (Q1/Q2). #63 nâng thành "cùng Entity
// hoặc nối qua Quan hệ" — lan MỘT chiều, từ phía một (Entity phát) sang phía nhiều (Widget nhận). Entity của clause = Entity của Widget phát (owner) — tra lúc áp, không lưu.
// Clause trên Field qua Quan hệ (`kenh › nhom`) thuộc Entity phía một, không thuộc Widget phát.
import type { AppliedEntry } from "./filter-session";
import { relationKey, splitRelRef, type RelationDef } from "./relations";
import type { FilterClause } from "./source-types";

/** Tra Entity (collectionId) của Widget phát clause; undefined = chưa Bind hoặc đã gỡ khỏi dashboard. */
export type EntityOf = (ownerId: string | undefined) => string | undefined;

/** Entity thật của clause + clause trên Field của chính Entity đó. */
export function ownEntity(e: AppliedEntry, entityOf: EntityOf): { entity: string | undefined; clause: FilterClause } {
  const ref = splitRelRef(e.clause.property);
  return ref ? { entity: ref.entity, clause: { ...e.clause, property: ref.field } } : { entity: entityOf(e.owner), clause: e.clause };
}

/** Clause chưa rõ Entity giữ hành vi cũ (áp toàn dashboard) để phiên đang mở không vỡ. Widget không Bind nhận nguyên. */
const reaches = (e: AppliedEntry, entityOf: EntityOf, widgetEntity: string | undefined, rels: RelationDef[]): boolean => {
  const src = ownEntity(e, entityOf).entity;
  return !src || !widgetEntity || src === widgetEntity || !!relationVia(e, entityOf, widgetEntity, rels);
};

/** Quan hệ để clause lan từ Entity phát (phía một) sang `widgetEntity` (phía nhiều); không lan ngược. */
export function relationVia(e: AppliedEntry, entityOf: EntityOf, widgetEntity: string | undefined, rels: RelationDef[] = []): RelationDef | undefined {
  const src = ownEntity(e, entityOf).entity;
  return src && widgetEntity && src !== widgetEntity ? rels.find((r) => r.toEntity === src && r.fromEntity === widgetEntity) : undefined;
}

/** Các điều kiện trong phiên thật sự tác động lên Widget đọc `widgetEntity`. */
export function scopedEntries(entries: AppliedEntry[], entityOf: EntityOf, widgetEntity: string | undefined, rels: RelationDef[] = []): AppliedEntry[] {
  return entries.filter((e) => reaches(e, entityOf, widgetEntity, rels));
}

/** Clause áp lên Widget: cùng Entity → nguyên (trên Field của nó); qua Quan hệ → bản đã dịch sang khoá phía nhiều. */
export function clausesFor(
  entries: AppliedEntry[],
  entityOf: EntityOf,
  widgetEntity: string | undefined,
  rels: RelationDef[],
  translated: Map<string, FilterClause>
): FilterClause[] {
  // Widget chưa Bind không có Field nào qua Quan hệ → clause trên `<id> › field` chỉ làm nó ra 0 dòng.
  const reach = scopedEntries(entries, entityOf, widgetEntity, rels).filter((e) => widgetEntity || !splitRelRef(e.clause.property));
  return reach.map((e) => {
    const own = ownEntity(e, entityOf);
    const rel = relationVia(e, entityOf, widgetEntity, rels);
    if (!rel) return own.entity === widgetEntity ? own.clause : e.clause;
    // Chưa dịch xong (đang nạp) → không dòng nào thay vì để clause phía một quét sạch vì thiếu Field.
    return translated.get(relationKey(rel, own.clause)) ?? { property: rel.fromField, op: "in", value: [] };
  });
}

/** Lỗi nạp phía kia khi dịch clause cho Widget này (hiện thành khối lỗi, không phải 0 dòng im lặng). */
export function relationFailure(
  entries: AppliedEntry[],
  entityOf: EntityOf,
  widgetEntity: string | undefined,
  rels: RelationDef[],
  failures: Map<string, string>
): string | undefined {
  for (const e of scopedEntries(entries, entityOf, widgetEntity, rels)) {
    const rel = relationVia(e, entityOf, widgetEntity, rels);
    const msg = rel && failures.get(relationKey(rel, ownEntity(e, entityOf).clause));
    if (msg) return msg;
  }
  return undefined;
}

/** Các cặp (Quan hệ, clause phía một) cần dịch cho phiên lọc hiện tại; mỗi cặp một lần. */
export function relationTasks(entries: AppliedEntry[], entityOf: EntityOf, rels: RelationDef[]): Array<{ rel: RelationDef; clause: FilterClause; key: string }> {
  const out = new Map<string, { rel: RelationDef; clause: FilterClause; key: string }>();
  for (const e of entries) {
    const own = ownEntity(e, entityOf);
    for (const rel of rels.filter((r) => own.entity && r.toEntity === own.entity)) {
      const key = relationKey(rel, own.clause);
      out.set(key, { rel, clause: own.clause, key });
    }
  }
  return [...out.values()];
}

export interface CrossImpact {
  on: boolean;
  why: "cùng Entity" | "qua Quan hệ" | "khác Entity" | "khác Entity, không có Quan hệ" | "chưa rõ Entity";
  /** Cross-filter đang lọc Widget này. */
  clauses: FilterClause[];
}

/** Tác động của Cross-filter lên một Widget (dòng "Bị lọc / Không bị lọc"); undefined khi không có Cross-filter. */
export function crossImpact(entries: AppliedEntry[], entityOf: EntityOf, widgetEntity: string | undefined, rels: RelationDef[] = []): CrossImpact | undefined {
  const cross = entries.filter((e) => e.kind === "cross");
  if (!cross.length) return undefined;
  const hit = scopedEntries(cross, entityOf, widgetEntity, rels);
  const why: CrossImpact["why"] = !hit.length
    ? rels.length ? "khác Entity, không có Quan hệ" : "khác Entity"
    : hit.some((e) => ownEntity(e, entityOf).entity === widgetEntity)
      ? "cùng Entity"
      : hit.some((e) => relationVia(e, entityOf, widgetEntity, rels)) ? "qua Quan hệ" : "chưa rõ Entity";
  return { on: hit.length > 0, why, clauses: hit.map((e) => e.clause) };
}
