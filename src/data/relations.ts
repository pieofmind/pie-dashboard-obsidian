// #63 (ADR-0013) — Quan hệ nhiều–1 giữa hai Entity và engine nối. THUẦN (không DOM, không vault) để test được.
// Luật vòng đầu: chỉ nhiều–1, một bước, tối đa một Quan hệ giữa một cặp Entity, lọc một chiều phía một → phía nhiều.
// Gộp TỪNG BÊN theo nhãn phía một rồi mới nối, nên Measure phía một không bị nhân theo số dòng phía nhiều.
import { aggregateItems, groupLabel } from "./aggregate";
import { readProp } from "./derived-props";
import { bindParams, evaluateExpr, parseExpr, type ExprNode, type ParamValues } from "./expr";
import { sortRows } from "./sort-rows";
import { isRollupItems } from "./rollup";
import { RollupUnsupportedError } from "./errors";
import type { CollectionItem, DataSpec, FilterClause, Measure } from "./source-types";
import { vt } from "../i18n";

/** Quan hệ lưu ở `data.json` cạnh `collections`, trỏ Entity theo id (Q5). Phía nhiều `from` → phía một `to`. */
export interface RelationDef {
  id: string;
  fromEntity: string;
  /** Field khoá phía nhiều (thường là wikilink trong property). */
  fromField: string;
  toEntity: string;
  /** Field khoá phía một; "title" = tên note + alias + đường dẫn file (Q12 mặc định). */
  toField: string;
}

export const UNMATCHED_LABEL = vt("Không khớp");

/** Phân giải đích wikilink ra đường dẫn file thật như Obsidian; undefined = không có file. */
export type ResolveLink = (linkpath: string) => string | undefined;

/** Khoá là chữ: bỏ khoảng trắng đầu cuối, không phân biệt hoa thường, không khớp mờ (Q6). */
export function normalizeKey(v: unknown): string {
  return `${(v ?? "") as string}`.trim().toLowerCase();
}

/** Đích của một wikilink `[[đích#mục|nhãn]]`; undefined khi giá trị không phải wikilink. */
export function linkTarget(v: string): string | undefined {
  const m = /^\s*\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]\s*$/.exec(v);
  return m ? m[1].trim() : undefined;
}

const linkCount = (s: string): number => (s.match(/\[\[/g) || []).length;

/** Giá trị khoá thô phía nhiều; "multi" khi bản ghi chứa nhiều link (Q8 — không lấy link đầu). */
/** Ra "multi" khi ô có nhiều giá trị. */
function rawKey(row: CollectionItem, field: string): string | undefined {
  const v = field === "title" ? row.title : readProp(row.properties, field);
  if (Array.isArray(v)) {
    if (v.length > 1) return "multi";
    return v.length ? String(v[0]) : undefined;
  }
  if (v === undefined || v === null || `${v as string}`.trim() === "") return undefined;
  const s = `${v as string}`;
  return linkCount(s) > 1 ? "multi" : s;
}

/** Khoá đã chuẩn hoá của một dòng phía nhiều; undefined khi trống hoặc nhiều link. */
export function manyKey(row: CollectionItem, rel: RelationDef, resolveLink?: ResolveLink): string | undefined {
  const raw = rawKey(row, rel.fromField);
  if (raw === undefined || raw === "multi") return undefined;
  const target = linkTarget(raw);
  if (target === undefined) return normalizeKey(raw);
  const file = resolveLink?.(target);
  return file ? normalizeKey(file) : normalizeKey(target.split("/").pop());
}

/** Mọi khoá trỏ tới một bản ghi phía một. */
function oneKeys(row: CollectionItem, toField: string): string[] {
  if (toField !== "title") {
    const v = readProp(row.properties, toField);
    return v === undefined || v === null || `${v as string}`.trim() === "" ? [] : [normalizeKey(v)];
  }
  const aliases = row.properties.aliases;
  const list: unknown[] = Array.isArray(aliases) ? aliases : aliases ? [aliases] : [];
  return [row.path, row.title, ...list].filter((k) => k !== undefined && `${k as string}`.trim() !== "").map(normalizeKey);
}

/** Khoá trỏ tới HAI bản ghi phía một trở lên (vd hai note cùng tên ở hai thư mục) — không biết dòng thuộc ai. */
export function keyCollisions(rows: CollectionItem[], toField: string): string[] {
  const owner = new Map<string, CollectionItem>();
  const dup = new Set<string>();
  for (const r of rows) for (const k of new Set(oneKeys(r, toField))) {
    const o = owner.get(k);
    if (o && o !== r) dup.add(k);
    else owner.set(k, r);
  }
  return [...dup];
}

/** Khoá đã chuẩn hoá → bản ghi phía một. Khoá trùng bị bỏ khỏi chỉ mục → dòng trỏ tới nó vào "Không khớp" (không gán bừa). */
export function oneSideIndex(rows: CollectionItem[], toField: string): Map<string, CollectionItem> {
  const idx = new Map<string, CollectionItem>();
  for (const r of rows) for (const k of oneKeys(r, toField)) if (!idx.has(k)) idx.set(k, r);
  for (const k of keyCollisions(rows, toField)) idx.delete(k);
  return idx;
}

export interface MatchStats {
  matched: number;
  total: number;
  /** Giá trị khoá không khớp (đã bỏ khoảng trắng đầu cuối) và số dòng, giảm dần. */
  unmatched: Array<[string, number]>;
}

/** Số dòng phía nhiều tìm được đúng một bản ghi phía một (màn Mô hình dữ liệu đếm dòng không khớp, Q7). */
export function matchStats(rows: CollectionItem[], rel: RelationDef, idx: Map<string, CollectionItem>, resolveLink?: ResolveLink): MatchStats {
  const un = new Map<string, number>();
  let matched = 0;
  for (const r of rows) {
    const k = manyKey(r, rel, resolveLink);
    if (k !== undefined && idx.has(k)) matched += 1;
    else {
      const raw = String(rawKey(r, rel.fromField) ?? "").trim() || vt("(trống)");
      un.set(raw, (un.get(raw) || 0) + 1);
    }
  }
  return { matched, total: rows.length, unmatched: [...un].sort((a, b) => b[1] - a[1]) };
}

/** Cột phía nhiều khớp tên note phía một nhiều nhất (≥ 50% dòng có khoá) — gợi ý "Nối qua cột …" (màn 11). */
export function suggestKeyColumn(manyRows: CollectionItem[], oneRows: CollectionItem[], resolveLink?: ResolveLink): { field: string; stats: MatchStats } | undefined {
  const idx = oneSideIndex(oneRows, "title");
  const keys = [...new Set(manyRows.slice(0, 200).flatMap((r) => Object.keys(r.properties)))];
  let best: { field: string; stats: MatchStats } | undefined;
  for (const field of keys) {
    const stats = matchStats(manyRows, { id: "", fromEntity: "", fromField: field, toEntity: "", toField: "title" }, idx, resolveLink);
    if (stats.matched * 2 >= stats.total && stats.matched > 0 && (!best || stats.matched > best.stats.matched)) best = { field, stats };
  }
  return best;
}

export type RelationCheck ={ ok: true } | { ok: false; error: string };

/** Kiểm Quan hệ trên dữ liệu thật phía nhiều: hai phía khác Entity, không có bản ghi nhiều link. */
export function validateRelation(rel: RelationDef, manyRows: CollectionItem[]): RelationCheck {
  if (rel.fromEntity === rel.toEntity) return { ok: false, error: vt("Hai phía của Quan hệ phải là hai Entity khác nhau.") };
  const multi = manyRows.filter((r) => rawKey(r, rel.fromField) === "multi").length;
  if (multi) return { ok: false, error: vt("Cột {fromField} có {multi} bản ghi chứa nhiều link. Đây là quan hệ nhiều–nhiều, chưa hỗ trợ.", { fromField: rel.fromField, multi }) };
  return { ok: true };
}

/** Đã có Quan hệ giữa cặp Entity này (bất kể chiều) — tối đa một Quan hệ một cặp. */
export function pairTaken(rels: RelationDef[], pair: { fromEntity: string; toEntity: string }): boolean {
  return rels.some(
    (r) => (r.fromEntity === pair.fromEntity && r.toEntity === pair.toEntity) || (r.fromEntity === pair.toEntity && r.toEntity === pair.fromEntity)
  );
}

/** Các Quan hệ dính tới một Entity (ở phía nào cũng tính) — để hỏi xác nhận trước khi xoá Entity (Q15). */
export function relationsOf(rels: RelationDef[], entityId: string): RelationDef[] {
  return rels.filter((r) => r.fromEntity === entityId || r.toEntity === entityId);
}

/** Gộp Entity trùng (ADR-0002): Quan hệ chuyển theo id mới; bỏ Quan hệ tự nối và cặp trùng (bản đầu thắng). */
export function remapRelations(rels: RelationDef[], mapId: (id: string) => string): RelationDef[] {
  const out: RelationDef[] = [];
  for (const r of rels) {
    const next = { ...r, fromEntity: mapId(r.fromEntity), toEntity: mapId(r.toEntity) };
    if (next.fromEntity === next.toEntity || pairTaken(out, next)) continue;
    out.push(next);
  }
  return out;
}

export interface JoinSide {
  rows: CollectionItem[];
  /** Quan hệ từ Entity này (phía nhiều) tới Entity phía một chung. */
  relation: RelationDef;
  measures: Measure[];
}

export interface JoinInput {
  /** Phía một chung; `dimension` là Field của phía một làm Phương diện. */
  one: { rows: CollectionItem[]; relation: RelationDef; dimension: string };
  sides: JoinSide[];
  /** Measure trên chính phía một — mỗi bản ghi phía một tính đúng một lần. */
  oneMeasures?: Measure[];
  resolveLink?: ResolveLink;
}

export interface JoinRow {
  label: string;
  /** Theo thứ tự: Measure của từng side, rồi oneMeasures. null = nhóm không có giá trị. */
  values: Array<number | null>;
}

/** Nối các Entity phía nhiều với phía một chung theo Phương diện phía một; khoá không khớp vào "Không khớp" (cuối). */
export function joinAggregate(input: JoinInput): JoinRow[] {
  const { one, sides, oneMeasures = [], resolveLink } = input;
  // #80 — phía một phải là từng bản ghi (mỗi khoá một dòng); dòng gộp lặp khoá → bị coi là trùng, số rơi vào "Không khớp".
  if (isRollupItems(one.rows)) throw new RollupUnsupportedError("rows");
  const idx = oneSideIndex(one.rows, one.relation.toField);
  const LABEL = "__pd_rel_label__";
  const tag = (r: CollectionItem, label: string): CollectionItem => ({ ...r, properties: { ...r.properties, [LABEL]: label } });
  const columns: Array<Map<string, number>> = [];
  for (const s of sides) {
    const tagged = s.rows.map((r) => {
      const k = manyKey(r, s.relation, resolveLink);
      const hit = k === undefined ? undefined : idx.get(k);
      return tag(r, hit ? groupLabel(hit, one.dimension) : UNMATCHED_LABEL);
    });
    for (const m of s.measures) columns.push(aggregateItems(tagged, LABEL, m.agg, m.prop));
  }
  const oneTagged = one.rows.map((r) => tag(r, groupLabel(r, one.dimension)));
  for (const m of oneMeasures) columns.push(aggregateItems(oneTagged, LABEL, m.agg, m.prop));
  const labels = [...new Set([...oneTagged.map((r) => String(r.properties[LABEL])), UNMATCHED_LABEL])];
  return labels
    .map((label) => ({ label, values: columns.map((c) => (c.has(label) ? c.get(label)! : null)) }))
    .filter((r) => r.values.some((v) => v !== null));
}

/** Cross-filter phát trên phía một → giữ các dòng phía nhiều có khoá trỏ tới bản ghi phía một khớp clause (cùng chỉ mục với joinAggregate: khoá trùng không lan). */
export function propagateFilter(
  clause: FilterClause,
  oneRows: CollectionItem[],
  rel: RelationDef,
  manyRows: CollectionItem[],
  resolveLink: ResolveLink | undefined,
  applyFilter: (rows: CollectionItem[], clause: FilterClause) => CollectionItem[]
): CollectionItem[] {
  const idx = oneSideIndex(oneRows, rel.toField);
  const kept = new Set(applyFilter(oneRows, clause));
  return manyRows.filter((r) => {
    const k = manyKey(r, rel, resolveLink);
    const hit = k === undefined ? undefined : idx.get(k);
    return !!hit && kept.has(hit);
  });
}

/* ---------- #63 màn 11 — nối Quan hệ vào luồng sống ---------- */

/** Dấu tách tham chiếu Field qua Quan hệ: `<id Entity> › <field>` (lưu theo id), viết `[Entity › field]` trong trường tính toán. */
export const REL_SEP = " › ";

export function splitRelRef(key: string | undefined): { entity: string; field: string } | undefined {
  const parts = (key ?? "").split(REL_SEP);
  return parts.length === 2 && parts[0].trim() && parts[1].trim() ? { entity: parts[0].trim(), field: parts[1].trim() } : undefined;
}

/** Tham chiếu gõ theo tên Entity (trường tính toán) hay theo id (đã lưu) → id Entity + field. */
export function resolveRelRef(key: string, entities: Array<{ id: string; name?: string }>): { entity: string; field: string } | undefined {
  const ref = splitRelRef(key);
  const hit = ref && (entities.find((e) => e.id === ref.entity) ?? entities.find((e) => e.name === ref.entity));
  return ref && hit ? { entity: hit.id, field: ref.field } : undefined;
}

const mapRefs = (expr: string, fn: (ref: { entity: string; field: string }) => string | undefined): string =>
  expr.replace(/\[([^[\]]+)\]/g, (all, inner: string) => {
    const ref = splitRelRef(inner);
    const name = ref && fn(ref);
    return name ? `[${name}${REL_SEP}${ref.field}]` : all;
  });
/** `[Tên Entity › field]` → `[id › field]` để lưu (đổi tên Entity không làm hỏng biểu thức). */
export const exprToIds = (expr: string, entities: Array<{ id: string; name?: string }>): string =>
  mapRefs(expr, (r) => (entities.find((e) => e.id === r.entity) ?? entities.find((e) => e.name === r.entity))?.id);
/** `[id › field]` → `[Tên Entity › field]` để hiện. */
export const exprToNames = (expr: string, entities: Array<{ id: string; name?: string }>): string =>
  mapRefs(expr, (r) => entities.find((e) => e.id === r.entity)?.name);

export interface RelatedGroup {
  entity: string;
  via: RelationDef;
  /** "one" = phía một của widget; "sibling" = Entity phía nhiều khác nối cùng phía một. */
  kind: "one" | "sibling";
}

/** Entity dùng được Field từ `entity` qua đúng một Quan hệ (phía một) hoặc qua phía một chung (anh em). */
export function relatedGroups(entity: string, rels: RelationDef[]): RelatedGroup[] {
  const ones = rels.filter((r) => r.fromEntity === entity);
  const sibs = ones.flatMap((o) => rels.filter((r) => r.toEntity === o.toEntity && r.fromEntity !== entity));
  return [...ones.map((via) => ({ entity: via.toEntity, via, kind: "one" as const })), ...sibs.map((via) => ({ entity: via.fromEntity, via, kind: "sibling" as const }))];
}

/** Khoá bản dịch: đổi Quan hệ (kể cả Field khoá) hay clause đều dịch lại. */
export const relationKey = (rel: RelationDef, clause: FilterClause): string =>
  JSON.stringify([rel.id, rel.fromEntity, rel.fromField, rel.toEntity, rel.toField, clause]);

/** Clause trên phía một → clause `in` trên khoá thô phía nhiều (giữ đúng dòng propagateFilter giữ, kể cả wikilink). */
export function relationClause(
  clause: FilterClause,
  oneRows: CollectionItem[],
  rel: RelationDef,
  manyRows: CollectionItem[],
  resolveLink: ResolveLink | undefined,
  applyFilter: (rows: CollectionItem[], clause: FilterClause) => CollectionItem[]
): FilterClause {
  const kept = propagateFilter(clause, oneRows, rel, manyRows, resolveLink, applyFilter);
  const values = [...new Set(kept.map((r) => rawKey(r, rel.fromField)).filter((v): v is string => !!v && v !== "multi"))];
  return { property: rel.fromField, op: "in", value: values };
}

/** Chỉ số tính bằng biểu thức (`expr`) — không gộp trực tiếp. */
const isExpr = (m: Measure): boolean => typeof m.expr === "string" && m.expr.trim() !== "";

/** Spec có Field qua Quan hệ ở bất kỳ ô nào → bắt buộc đi đường nối (không được rơi về gộp thường). */
export function needsJoin(spec: Pick<DataSpec, "dimension" | "measures" | "breakdown" | "column">): boolean {
  const props = [spec.dimension?.prop, spec.breakdown?.prop, spec.column?.prop, ...spec.measures.map((m) => m.prop)];
  return props.some((p) => !!splitRelRef(p)) || spec.measures.some((m) => isExpr(m) && /\[[^[\]]+ › [^[\]]+\]/.test(m.expr!));
}

/** Field số của `entity` dùng làm Chỉ số được với Phương diện `dimProp` (widget đọc `own`)? */
export function joinableMeasure(dimProp: string | undefined, entity: string, own: string, rels: RelationDef[]): boolean {
  const dim = splitRelRef(dimProp);
  if (!dim || !rels.some((r) => r.fromEntity === own && r.toEntity === dim.entity)) return entity === own;
  return entity === own || entity === dim.entity || rels.some((r) => r.fromEntity === entity && r.toEntity === dim.entity);
}

export class RelationJoinError extends Error {}

/** Phân tích Chỉ số biểu thức + thay Parameter `[@tên]` (#62). Sai cú pháp / Parameter không tồn tại → lỗi rõ cho widget. */
function parseMeasureExpr(m: Measure, params: ParamValues): ExprNode {
  const p = parseExpr(m.expr);
  const b = p.ok ? bindParams(p.ast, params) : p;
  if (!b.ok) throw new RelationJoinError(vt("Biểu thức \"{v0}\" sai: {error}", { v0: m.label ?? m.expr, error: b.error }));
  return b.ast;
}

/** Áp Chỉ số biểu thức "Sau khi gộp": tham chiếu `[prop]` đọc giá trị ĐÃ GỘP của Chỉ số có cùng prop. Chia 0 → null. */
export function applyExprMeasures<R extends { values: Array<number | null> }>(rows: R[], measures: Measure[], params: ParamValues = {}): R[] {
  // "Trên từng dòng" đã tính trước khi gộp (applyRowExprMeasures) — tính lại ở đây sẽ đè giá trị đúng bằng biểu thức trên bảng rỗng.
  const parsed = measures.map((m) => (isExpr(m) && m.stage !== "row" ? parseMeasureExpr(m, params) : undefined));
  if (!parsed.some(Boolean)) return rows;
  return rows.map((r) => {
    const fields: Record<string, unknown> = {};
    measures.forEach((m, i) => {
      if (!isExpr(m) && m.prop) fields[m.prop] = r.values[i];
    });
    return { ...r, values: r.values.map((v, i) => {
      const p = parsed[i];
      return p ? evaluateExpr(p, fields) : v;
    }) };
  });
}

/** Chỉ số biểu thức "Trên từng dòng": tính trên từng bản ghi (Field của chính Entity) thành cột tạm rồi gộp như Field thường. */
export function applyRowExprMeasures<S extends Pick<DataSpec, "measures">>(items: CollectionItem[], spec: S, params: ParamValues = {}): { items: CollectionItem[]; spec: S } {
  const rowIdx = spec.measures.map((m, i) => (isExpr(m) && m.stage === "row" ? i : -1)).filter((i) => i >= 0);
  if (!rowIdx.length) return { items, spec };
  const key = (i: number) => `__pd_expr_${i}`;
  const asts = new Map(rowIdx.map((i) => {
    const m = spec.measures[i];
    if (/\[[^[\]]+ › [^[\]]+\]/.test(m.expr!)) throw new RelationJoinError(vt("\"{v0}\": Trên từng dòng chỉ dùng được Field của chính Entity — chọn Sau khi gộp.", { v0: m.label ?? m.expr }));
    return [i, parseMeasureExpr(m, params)] as const;
  }));
  return {
    items: items.map((it) => ({ ...it, properties: { ...it.properties, ...Object.fromEntries(rowIdx.map((i) => [key(i), evaluateExpr(asts.get(i)!, it.properties)])) } })),
    spec: { ...spec, measures: spec.measures.map((m, i) => (asts.has(i) ? { agg: m.agg === "count" ? "sum" : m.agg, prop: key(i), ...(m.label ? { label: m.label } : {}) } : m)) },
  };
}

/** Spec có Field qua Quan hệ → gộp qua joinAggregate. Không nối được / chưa hỗ trợ → ném RelationJoinError (Q16: lỗi rõ, không số sai). */
export function joinSpec(
  spec: Pick<DataSpec, "dimension" | "measures"> & Partial<Pick<DataSpec, "breakdown" | "column" | "sort" | "limit">>,
  entity: string,
  rels: RelationDef[],
  rowsOf: Record<string, CollectionItem[] | undefined>,
  resolveLink?: ResolveLink,
  params: ParamValues = {}
): Array<{ dimension: string; values: Array<number | null> }> | undefined {
  if (!needsJoin(spec)) return undefined;
  const fail = (m: string): never => {
    throw new RelationJoinError(m);
  };
  const dim = splitRelRef(spec.dimension?.prop);
  if (!dim) fail(vt("Chỉ số qua Quan hệ cần Phương diện là Field qua Quan hệ (vd Kênh › Tên note)."));
  const own = rels.find((r) => r.fromEntity === entity && r.toEntity === dim!.entity) ?? fail(vt("Không còn Quan hệ từ Entity của widget tới {entity} — mở Mô hình dữ liệu để nối lại.", { entity: dim!.entity }));
  const oneRows = rowsOf[dim!.entity] ?? fail(vt("Không còn Entity {entity} ở phía một của Quan hệ.", { entity: dim!.entity }));
  if (spec.breakdown || spec.column) fail(vt("Chi tiết theo / Cột (ma trận) chưa dùng được với Field qua Quan hệ."));
  if (spec.measures.some((m) => m.agg === "last")) fail(vt("Phép Gần nhất chưa dùng được với Field qua Quan hệ."));
  if (spec.measures.some((m) => m.agg === "percent-of-total")) fail(vt("Phép tỉ trọng (% tổng) chưa dùng được với Field qua Quan hệ."));
  if (typeof spec.limit === "object" && spec.limit?.others) fail(vt("Gộp nhóm \"Khác\" chưa dùng được với Field qua Quan hệ."));
  const sides: JoinSide[] = [{ rows: rowsOf[entity] ?? [], relation: own, measures: [] }];
  const oneMeasures: Measure[] = [];
  const slot: Array<[number, number] | undefined> = []; // [side (-1 = phía một), vị trí]; undefined = Chỉ số biểu thức
  for (const m of spec.measures) {
    if (isExpr(m)) {
      if (m.stage === "row" && /\[[^[\]]+ › [^[\]]+\]/.test(m.expr!)) fail(vt("\"{v0}\": Trên từng dòng chỉ dùng được Field của chính Entity — chọn Sau khi gộp.", { v0: m.label ?? m.expr }));
      slot.push(undefined);
      continue;
    }
    const ref = splitRelRef(m.prop);
    if (ref?.entity === dim!.entity) {
      slot.push([-1, oneMeasures.push({ ...m, prop: ref.field }) - 1]);
      continue;
    }
    if (!ref) {
      slot.push([0, sides[0].measures.push(m) - 1]);
      continue;
    }
    const sib = rels.find((r) => r.fromEntity === ref.entity && r.toEntity === dim!.entity) ?? fail(vt("Chỉ số {prop} không nối được với Phương diện {v1} (không có Quan hệ tới {entity}).", { prop: m.prop, v1: spec.dimension!.prop, entity: dim!.entity }));
    if (!rowsOf[ref.entity]) fail(vt("Không còn Entity {entity} của Chỉ số {prop}.", { entity: ref.entity, prop: m.prop }));
    let si = sides.findIndex((s) => s.relation === sib);
    if (si < 0) si = sides.push({ rows: rowsOf[ref.entity]!, relation: sib, measures: [] }) - 1;
    slot.push([si, sides[si].measures.push({ ...m, prop: ref.field }) - 1]);
  }
  const offset = sides.map((_, i) => sides.slice(0, i).reduce((n, s) => n + s.measures.length, 0));
  const oneAt = sides.reduce((n, s) => n + s.measures.length, 0);
  const joined = joinAggregate({ one: { rows: oneRows, relation: own, dimension: dim!.field }, sides, oneMeasures, resolveLink }).map((r) => ({
    dimension: r.label,
    values: slot.map((s) => (s ? r.values[s[0] < 0 ? oneAt + s[1] : offset[s[0]] + s[1]] ?? null : null)),
  }));
  const rows = applyExprMeasures(joined, spec.measures, params);
  // "Không khớp" luôn cuối (màn 11/12); còn lại theo Sắp xếp của widget như aggregate().
  const matched = sortRows(rows.filter((r) => r.dimension !== UNMATCHED_LABEL), spec.sort ?? { by: "measure", dir: "desc" });
  const n = typeof spec.limit === "number" ? spec.limit : spec.limit?.n;
  const bottom = typeof spec.limit === "object" && spec.limit?.from === "bottom";
  return [...(n ? (bottom ? matched.slice(-n) : matched.slice(0, n)) : matched), ...rows.filter((r) => r.dimension === UNMATCHED_LABEL)];
}
