// #32 (spec #30) — migration v16 → v17: widget khai nguồn PHẲNG trên config (`sourceKind` + field đi kèm) chuyển
// sang Bind qua Entity. THUẦN + bất biến (chạy được trong Node, dùng chung cho data.json và file dashboard).
//
// Luật: widget đọc đúng nguồn nó đang đọc TRƯỚC migration (luật "ai thắng" của prefersSavedCollection):
//   - có `collectionId` trỏ Entity cùng Source với config → giữ Entity đó;
//   - còn lại (chưa có collectionId, Entity mất, hoặc lệch nguồn) → Entity có Source = nguồn config
//     (dùng lại Entity sẵn có cùng Source, chưa có thì tạo mới với id TẠM duy nhất theo khoá Source).
// Sau đó field khai phẳng bị xoá khỏi config. Gộp Entity trùng Source là bước riêng (mergeDuplicateEntities) và
// BẮT BUỘC chạy ngay sau: nó đặt id thật (entityIdOf, tách salt khi va chạm hash) và thay mọi id tạm.
// Id tạm thay vì entityIdOf: hash 32-bit va chạm được (p332789/p529192) — hai nguồn khác nhau không được chung id.
import type { CollectionDef } from "../types";
import type { DataSourceDef } from "./source-types";
import { canonicalStringify, entityIdOf } from "./entity-identity";
import { remoteTypeOf } from "./connection-types";
import { asArr, at, isObj, type JsonObj } from "./json-read";
import { vt } from "../i18n";

type Config = Record<string, unknown>;

/** Chuyển chuỗi y hệt `String(v)` của code cũ (object vẫn ra "[object Object]") — đổi cách chuyển chuỗi sẽ đổi dữ liệu ghi ra đĩa. */
const legacyString = (v: unknown): string => `${v as string}`;

/** Config phẳng remote cũ → Source remote (thiếu tham số vẫn giữ kind remote: adapter báo "chưa cấu hình", không rơi về vault). */
export function configToRemoteSource(cfg: Config): Config | undefined {
  const ct = remoteTypeOf(typeof cfg.sourceKind === "string" ? cfg.sourceKind : undefined);
  if (!ct) return undefined;
  const out: Config = { kind: cfg.sourceKind, connectionId: legacyString(cfg.connectionId ?? "") };
  for (const f of ct.resourceFields) {
    const v = cfg[f.key];
    if (v !== undefined && v !== null && legacyString(v) !== "") out[f.key] = legacyString(v);
  }
  return out;
}

/** Config phẳng cũ → Source mà widget đọc TRƯỚC #32 (đường đọc runtime đã gỡ ở #48, chỉ migration dùng). */
export function sourceFromConfig(cfg: Config): DataSourceDef {
  const remote = configToRemoteSource(cfg);
  if (remote) return remote as unknown as DataSourceDef;
  if (cfg.sourceKind === "folder")
    return typeof cfg.recursive === "boolean"
      ? { kind: "folder", path: legacyString(cfg.folder ?? ""), recursive: cfg.recursive }
      : { kind: "folder", path: legacyString(cfg.folder ?? "") };
  if (cfg.sourceKind === "tag")
    return { kind: "tag", tag: legacyString(cfg.tag ?? ""), includeChildren: typeof cfg.includeChildren === "boolean" ? cfg.includeChildren : true };
  if (cfg.sourceKind === "task")
    return { kind: "task", path: cfg.taskPath ? legacyString(cfg.taskPath) : undefined, status: (cfg.taskStatus as "open" | "done" | "any") || "any" };
  if (cfg.sourceKind === "bases") return { kind: "bases", file: legacyString(cfg.basesFile ?? "") };
  if (cfg.sourceKind === "dataview") return { kind: "dataview", query: legacyString(cfg.dataviewQuery ?? "") };
  return {
    kind: "property",
    property: legacyString(cfg.property || "type"),
    // Giữ false/0 (khai báo thật); chỉ rỗng/thiếu mới là "không lọc".
    equals: cfg.equals === "" || cfg.equals == null ? undefined : (cfg.equals as string | number | boolean),
    folder: (cfg.folder as string) || undefined,
  };
}

/** Field config mỗi kind vault mà `sourceFromConfig` đọc (cùng `folder`/`recursive` cho folder, như applySourceToConfig ghi). */
const VAULT_KEYS: Record<string, string[]> = {
  folder: ["folder", "recursive"],
  tag: ["tag", "includeChildren"],
  property: ["property", "equals", "folder"],
  task: ["taskPath", "taskStatus"],
  bases: ["basesFile"],
  dataview: ["dataviewQuery"],
};

/** Field khai phẳng của kind này; undefined = kind không đọc qua config phẳng (để nguyên widget). */
function flatKeysOf(kind: string): string[] | undefined {
  const remote = remoteTypeOf(kind);
  if (remote) return ["connectionId", ...remote.resourceFields.map((f) => f.key)];
  return VAULT_KEYS[kind];
}

/** Bỏ key giá trị undefined — Source lưu qua JSON không có chúng, so khớp và băm phải giống bản lưu. */
function cleanSource(source: DataSourceDef): DataSourceDef {
  return JSON.parse(JSON.stringify(source)) as DataSourceDef;
}

/** Khoá so khớp Source: bước migrate trước (trong bộ nhớ) có thể để lại key undefined mà bản trên đĩa không có. */
function sourceKey(source: DataSourceDef): string {
  return canonicalStringify(cleanSource(source));
}

interface Registry {
  collections: CollectionDef[];
  bySource: Map<string, CollectionDef>;
  viewIds: Set<string>;
}

/** Entity đúng Source mà widget đang đọc; thêm Entity mới vào registry khi chưa có (trả registry mới, không mutate). */
function entityFor(cfg: Config, source: DataSourceDef, reg: Registry, labelOf: (s: DataSourceDef) => string): [CollectionDef, Registry] {
  const key = canonicalStringify(source);
  const bound = typeof cfg.collectionId === "string" ? reg.collections.find((c) => c.id === cfg.collectionId) : undefined;
  if (bound?.source && sourceKey(bound.source) === key) return [bound, reg];
  const existing = reg.bySource.get(key);
  if (existing) return [existing, reg];
  const label = [cfg.title, cfg.label].find((v): v is string => typeof v === "string" && !!v.trim());
  const created: CollectionDef = { id: `__flat_source:${key}`, name: label ?? labelOf(source), entityType: source.kind, source };
  return [
    created,
    { ...reg, collections: [...reg.collections, created], bySource: new Map(reg.bySource).set(key, created) },
  ];
}

/** Config mới của một widget khai phẳng: trỏ Entity, bỏ field nguồn. Widget không khai phẳng đi qua nguyên vẹn. */
function migrateWidget(w: unknown, reg: Registry, labelOf: (s: DataSourceDef) => string): [unknown, Registry] {
  const rawCfg = at(w, "config");
  const cfg: Config | undefined = rawCfg && typeof rawCfg === "object" ? (rawCfg as Config) : undefined;
  const kind = typeof cfg?.sourceKind === "string" ? cfg.sourceKind : "";
  const keys = kind ? flatKeysOf(kind) : undefined;
  if (!isObj(w) || !cfg || !keys) return [w, reg];
  const [entity, next] = entityFor(cfg, cleanSource(sourceFromConfig(cfg)), reg, labelOf);
  // NocoDB có resourceField `viewId` trùng tên với SavedView — giữ nếu nó là id một View đã lưu.
  const drop = new Set(["sourceKind", "sourceFingerprint", ...keys.filter((k) => !(k === "viewId" && reg.viewIds.has(String(cfg.viewId))))]);
  const config = Object.fromEntries(Object.entries(cfg).filter(([k]) => !drop.has(k)));
  return [{ ...w, config: { ...config, collectionId: entity.id } }, next];
}

/**
 * v16 → v17 bước 1: mọi widget khai nguồn phẳng → Bind qua Entity (tạo Entity khi chưa có).
 * `labelOf` đặt tên Entity mới khi widget không có tiêu đề. Chạy lại trên kết quả: không đổi gì.
 */
export function bindFlatSourcesToEntities(d: unknown, labelOf: (s: DataSourceDef) => string): unknown {
  if (!isObj(d) || !Array.isArray(d.dashboards)) return d;
  const collections = asArr(d.collections) as CollectionDef[];
  const bySource = new Map<string, CollectionDef>();
  for (const c of collections) {
    if (!c?.source) continue;
    const key = sourceKey(c.source);
    if (!bySource.has(key)) bySource.set(key, c);
  }
  const views = asArr(d.views);
  const viewIds = new Set<string>(views.map((v) => String(at(v, "id"))));
  let reg: Registry = { collections, bySource, viewIds };
  const uses = new Map<string, string[]>(); // viewId → Entity của các widget vừa migrate dùng View đó
  const anchored = new Set<string>(); // View còn được widget KHÔNG migrate dùng → giữ nguyên Entity của View
  const dashboards = (d.dashboards as unknown[]).map((dash) => {
    if (!isObj(dash) || !Array.isArray(dash.widgets)) return dash;
    const widgets = (dash.widgets as unknown[]).map((w) => {
      const [out, next] = migrateWidget(w, reg, labelOf);
      reg = next;
      const viewId = at(out, "config", "viewId");
      if (typeof viewId === "string" && viewIds.has(viewId)) {
        if (out === w) anchored.add(viewId);
        else uses.set(viewId, [...(uses.get(viewId) ?? []), at(out, "config", "collectionId") as string]);
      }
      return out;
    });
    return { ...dash, widgets };
  });
  const plan = planViews(views, uses, anchored);
  const repointed = plan.rename.size
    ? dashboards.map((dash) =>
        !isObj(dash) || !Array.isArray(dash.widgets)
          ? dash
          : {
              ...dash,
              widgets: (dash.widgets as unknown[]).map((w) => {
                const id = plan.rename.get(`${String(at(w, "config", "viewId"))}\u0000${String(at(w, "config", "collectionId"))}`);
                return id ? { ...(w as JsonObj), config: { ...(at(w, "config") as JsonObj), viewId: id } } : w;
              }),
            }
      )
    : dashboards;
  return { ...d, dashboards: repointed, collections: reg.collections, ...(Array.isArray(d.views) ? { views: plan.views } : {}) };
}

/**
 * View của widget vừa migrate phải trỏ Entity mới của widget. View dùng chung bởi nhiều Entity (hoặc còn widget
 * không migrate dùng) → View gốc giữ một Entity, mỗi Entity còn lại một bản sao View (id `<view>-<n>`), có cảnh báo.
 * `rename`: `${viewId}\0${entityId}` → id bản sao widget phải trỏ.
 */
function planViews(views: unknown[], uses: Map<string, string[]>, anchored: Set<string>): { views: unknown[]; rename: Map<string, string> } {
  const rename = new Map<string, string>();
  if (!uses.size) return { views, rename };
  const taken = new Set(views.map((v) => String(at(v, "id"))));
  const out = views.flatMap((raw) => {
    const entities = [...new Set(uses.get(String(at(raw, "id"))) ?? [])];
    if (!entities.length) return [raw];
    const v = raw as JsonObj;
    const vid = String(v.id);
    const keeper = anchored.has(v.id as string) || entities.includes(v.collectionId as string) ? v.collectionId : entities[0];
    const clones = entities
      .filter((e) => e !== keeper)
      .map((e) => {
        let n = 2;
        while (taken.has(`${vid}-${n}`)) n++;
        const id = `${vid}-${n}`;
        taken.add(id);
        rename.set(`${vid}\u0000${e}`, id);
        return { ...v, id, collectionId: e };
      });
    if (clones.length) console.warn(vt("[PieDashboard] View \"{vid}\" dùng chung bởi nhiều nguồn khác nhau — tách bản sao:", { vid }), clones.map((c) => c.id));
    return [{ ...v, collectionId: keeper }, ...clones];
  });
  return { views: out, rename };
}

/** Widget còn khai nguồn phẳng (kind đọc được qua config phẳng). */
export function hasFlatSource(cfg: unknown): boolean {
  const kind = cfg && typeof cfg === "object" ? (cfg as Config).sourceKind : undefined;
  return typeof kind === "string" && !!flatKeysOf(kind);
}

const anyFlat = (widgets: unknown): boolean => Array.isArray(widgets) && widgets.some((w) => hasFlatSource(at(w, "config")));

/** Id tạm `__flat_source:` → entityIdOf(source), tách salt khi trùng id đã có. Entity sẵn có GIỮ id. */
function settleTempIds(d: JsonObj): JsonObj {
  const collections = (d.collections ?? []) as CollectionDef[];
  const taken = new Set(collections.filter((c) => !String(c.id).startsWith("__flat_source:")).map((c) => c.id));
  const rename = new Map<string, string>();
  for (const c of collections) {
    if (!String(c.id).startsWith("__flat_source:")) continue;
    let salt = 0;
    let id = entityIdOf(c.source);
    while (taken.has(id)) id = entityIdOf({ ...(c.source as object), __hashCollisionSalt: ++salt } as unknown as DataSourceDef);
    taken.add(id);
    rename.set(c.id, id);
  }
  if (!rename.size) return d;
  const fix = (id: unknown) => (typeof id === "string" && rename.has(id) ? rename.get(id) : id);
  return {
    ...d,
    collections: collections.map((c) => (rename.has(c.id) ? { ...c, id: fix(c.id) } : c)),
    views: Array.isArray(d.views) ? (d.views as unknown[]).map((v) => (v ? { ...(v as JsonObj), collectionId: fix((v as JsonObj).collectionId) } : v)) : d.views,
    dashboards: (d.dashboards as unknown[]).map((dash) => {
      const widgets = (dash as JsonObj | null | undefined)?.widgets;
      return dash && Array.isArray(widgets)
        ? { ...(dash as JsonObj), widgets: (widgets as unknown[]).map((w) => {
            const cid = at(w, "config", "collectionId");
            return cid ? { ...(w as JsonObj), config: { ...(at(w, "config") as JsonObj), collectionId: fix(cid) } } : w;
          }) }
        : dash;
    }),
  };
}

/**
 * #48 — Bind lại nguồn phẳng còn sót SAU v17 (config modal cũ vẫn ghi `sourceKind` tới v31; file/gói/bản nhập viết tay).
 * Cùng luật v17: config thắng khi lệch Entity, dùng lại Entity cùng Source, key phẳng bị bỏ. KHÁC v17: không gộp/đổi id
 * Entity sẵn có (Entity tạo sau v17 có thể đang được file dashboard khác trỏ tới) — chỉ Entity mới nhận id entityIdOf.
 * Không còn nguồn phẳng → trả nguyên `d` (chạy lại không đổi). Áp cả customTemplates[].bundle.
 */
export function bindLeftoverFlatSources(d: unknown, labelOf: (s: DataSourceDef) => string): unknown {
  if (!d || typeof d !== "object") return d;
  const src = d as JsonObj;
  let out = src;
  if (asArr(src.dashboards).some((dash) => anyFlat(at(dash, "widgets")))) {
    out = settleTempIds(bindFlatSourcesToEntities(src, labelOf) as JsonObj);
  }
  if (asArr(out.customTemplates).some((t) => anyFlat(at(t, "bundle", "widgets")))) {
    const customTemplates = asArr(out.customTemplates).map((t) => {
      const b = at(t, "bundle") as JsonObj | undefined;
      if (!b || !anyFlat(b.widgets)) return t;
      const m = settleTempIds(bindFlatSourcesToEntities({ dashboards: [{ widgets: b.widgets }], collections: asArr(b.collections), views: asArr(b.views) }, labelOf) as JsonObj);
      return { ...(t as JsonObj), bundle: { ...b, widgets: (m.dashboards as JsonObj[])[0].widgets, collections: m.collections, views: m.views } };
    });
    out = { ...out, customTemplates };
  }
  return out;
}
