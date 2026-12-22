import { CollectionDef, DashboardDef, SavedViewDef } from "./types";
import { CollectionQuery, CollectionViewConfig, CollectionViewType, DataSourceDef, MEASURE_AGGS } from "./data/source-types";
import { entityIdOf } from "./data/entity-identity";
import { at, isObj, str, type JsonObj } from "./data/json-read";
import { vt } from "./i18n";

function stableHash(input: unknown): string {
  const s = JSON.stringify(input);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function legacySource(c: Record<string, unknown>): DataSourceDef {
  const kind = c.sourceKind;
  if (kind === "folder") return { kind: "folder", path: str(c.folder || "") };
  if (kind === "tag") return { kind: "tag", tag: str(c.tag || ""), includeChildren: true };
  if (kind === "task")
    return {
      kind: "task",
      path: c.taskPath ? str(c.taskPath) : undefined,
      status: (c.taskStatus as "open" | "done" | "any") || "any",
    };
  if (kind === "bases") return { kind: "bases", file: str(c.basesFile || "") };
  if (kind === "dataview") return { kind: "dataview", query: str(c.dataviewQuery || "") };
  return {
    kind: "property",
    property: str(c.property || "type"),
    equals: c.equals === "" ? undefined : (c.equals as string | number | boolean | undefined),
    folder: c.folder ? str(c.folder) : undefined,
  };
}

function isCollectionViewType(v: unknown): v is CollectionViewType {
  return v === "list" || v === "table" || v === "gallery" || v === "calendar" || v === "board" || v === "timeline";
}

function legacyView(c: Record<string, unknown>): CollectionViewConfig {
  return {
    view: isCollectionViewType(c.view) ? c.view : "list",
    titleProp: c.titleProp ? str(c.titleProp) : undefined,
    statusProp: c.statusProp ? str(c.statusProp) : undefined,
    coverProp: c.coverProp ? str(c.coverProp) : undefined,
    dateProp: c.dateProp ? str(c.dateProp) : undefined,
    groupProp: c.groupProp ? str(c.groupProp) : undefined,
  };
}

function legacyQuery(c: Record<string, unknown>): CollectionQuery | undefined {
  const limit = Number(c.limit);
  return Number.isFinite(limit) && limit > 0 ? { limit } : undefined;
}

/** Chuỗi khác rỗng hay không — dùng để phòng field định danh bị thiếu/null/không phải chuỗi. */
function nonEmptyString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v : undefined;
}

/**
 * (Lỗ 3 — Codex review) PHÒNG THỦ cho MỌI nhánh, không riêng "tag". Trước đây `source.tag.replace()`
 * ném khi `tag` thiếu (migration ném = plugin không load được). Field định danh của source hoàn
 * toàn có thể bị dữ liệu hỏng làm thiếu/null/không phải chuỗi (không chỉ ở migration — bất kỳ chỗ
 * nào khác gọi sourceLabel() với source hỏng cũng phải an toàn) — nguyên tắc chung: hàm này KHÔNG
 * BAO GIỜ được ném, luôn trả về một nhãn dự phòng hợp lệ.
 */
export function sourceLabel(source: DataSourceDef): string {
  const s = source as unknown as Record<string, unknown>;
  if (source.kind === "property") {
    const prop = nonEmptyString(s.property) ?? "property";
    const eq = s.equals;
    const eqSuffix =
      typeof eq === "string" || typeof eq === "number" || typeof eq === "boolean" ? ` = ${eq}` : "";
    return `${prop}${eqSuffix}`;
  }
  if (source.kind === "folder") return nonEmptyString(s.path) ?? vt("Thư mục");
  if (source.kind === "tag") {
    const tag = nonEmptyString(s.tag);
    return tag ? `#${tag.replace(/^#/, "")}` : "Tag";
  }
  if (source.kind === "task") return nonEmptyString(s.path) ?? vt("Việc trong vault");
  if (source.kind === "bases") return nonEmptyString(s.file) ?? "Bases";
  if (source.kind === "nocodb") return nonEmptyString(s.tableName) ?? nonEmptyString(s.tableId) ?? "NocoDB";
  // (connection label không truy cập được từ hàm thuần này → dùng tableName/tableId.)
  if (source.kind === "dataview") return nonEmptyString(s.query) ?? "Dataview";
  return vt("Nguồn dữ liệu"); // kind lạ/hỏng, không khớp nhánh nào ở trên — vẫn không được ném.
}

function ensureCollection(
  collections: CollectionDef[],
  source: DataSourceDef,
  name?: unknown
): CollectionDef {
  // S16.1 (AD-12 R9) — id Entity PHẢI sinh qua entityIdOf() dùng chung với 2 đường mint
  // còn lại (view.ts wizard, config-modal.ts AddEntityModal), không tự hash riêng ở đây nữa.
  const id = entityIdOf(source);
  const found = collections.find((c) => c.id === id);
  if (found) return found;
  const def: CollectionDef = {
    id,
    name: typeof name === "string" && name.trim() ? name : sourceLabel(source),
    entityType: source.kind,
    source,
  };
  collections.push(def);
  return def;
}

function ensureView(
  views: SavedViewDef[],
  collectionId: string,
  query: CollectionQuery | undefined,
  config: CollectionViewConfig,
  name?: unknown
): SavedViewDef {
  const id = `v_${stableHash({ collectionId, query, config })}`;
  const found = views.find((v) => v.id === id);
  if (found) return found;
  const def: SavedViewDef = {
    id,
    collectionId,
    name: typeof name === "string" && name.trim() ? name : config.view,
    query,
    config,
  };
  views.push(def);
  return def;
}

export function extractCollectionLayers(d: JsonObj): JsonObj {
  const collections: CollectionDef[] = Array.isArray(d.collections) ? [...(d.collections as CollectionDef[])] : [];
  const views: SavedViewDef[] = Array.isArray(d.views) ? [...(d.views as SavedViewDef[])] : [];
  const dashboards = Array.isArray(d.dashboards)
    ? (d.dashboards as DashboardDef[]).map((dash) => ({
        ...dash,
        widgets: (dash.widgets || []).map((w) => {
          if (w.type !== "collection" && w.type !== "kpi") return w;
          const cfg = { ...(w.config || {}) };
          if (cfg.collectionId) return w;
          const source = legacySource(cfg);
          const collection = ensureCollection(collections, source, cfg.title || cfg.label);
          const view = ensureView(
            views,
            collection.id,
            w.type === "collection" ? legacyQuery(cfg) : undefined,
            w.type === "collection" ? legacyView(cfg) : { view: "list" },
            cfg.title || cfg.label
          );
          return {
            ...w,
            config: {
              ...cfg,
              collectionId: collection.id,
              viewId: view.id,
              sourceFingerprint: stableHash(source),
            },
          };
        }),
      }))
    : [];
  return { ...d, dashboards, collections, views };
}

export function normalizeStudentHeader(d: JsonObj): JsonObj {
  const dashboards = Array.isArray(d.dashboards)
    ? (d.dashboards as DashboardDef[]).map((dash) => {
        const widgets = Array.isArray(dash.widgets) ? dash.widgets : [];
        const heading = widgets.find(
          (w) =>
            w.type === "heading" &&
            w.x === 0 &&
            w.y === 0 &&
            w.w === 12 &&
            (at(w.config, "text") === "Student Life OS" || dash.name === "Student Life OS")
        );
        if (!heading) return dash;
        return {
          ...dash,
          cover: { ...(dash.cover || {}), kind: (dash.cover?.kind || "gradient"), height: Math.min(dash.cover?.height || 124, 96) },
          widgets: widgets
            .filter((w) => w !== heading)
            .map((w) => ({ ...w, y: w.y > 0 ? w.y - 1 : w.y })),
        };
      })
    : d.dashboards;
  return { ...d, dashboards };
}

export function normalizeDashboards(d: JsonObj): JsonObj {
  const dashboards = Array.isArray(d.dashboards)
    ? (d.dashboards as DashboardDef[]).map((dash) => ({ ...dash, locked: !!dash.locked, role: dash.role || "editor" }))
    : d.dashboards;
  return { ...d, dashboards };
}

/** ID cố định cho connection/secret sinh khi migrate settings.remotes.nocodb → Connection Registry (deterministic). */
const MIGRATED_NOCODB_CONN_ID = "conn_nocodb_migrated";
const MIGRATED_NOCODB_SECRET_REF = "sec_nocodb_migrated";

/**
 * Migrate v8→v9 (AD-9): settings.remotes.nocodb (ad-hoc) → settings.connections[] + settings.secrets{}.
 * Immutable — không mutate input. Chỉ đụng settings; dashboards/collections/views giữ nguyên.
 * Không có remotes → chỉ đảm bảo connections=[]/secrets={} (không phá). ID sinh cố định (deterministic).
 */
export function migrateRemotesToConnections(d: JsonObj): JsonObj {
  const settings: JsonObj = { ...((d.settings ?? {}) as JsonObj) };
  const { remotes, ...restSettings } = settings;
  const connections: unknown[] = Array.isArray(restSettings.connections) ? [...(restSettings.connections as unknown[])] : [];
  const secrets: Record<string, string> = { ...((restSettings.secrets ?? {}) as Record<string, string>) };
  const nocodb = at(remotes, "nocodb");
  if (isObj(nocodb) && (nocodb.baseUrl || nocodb.token)) {
    connections.push({
      id: MIGRATED_NOCODB_CONN_ID,
      type: "nocodb",
      label: "NocoDB",
      config: {
        baseUrl: nocodb.baseUrl ?? "",
        apiVersion: nocodb.apiVersion ?? "v2",
        ttlSec: nocodb.ttlSec ?? 300,
      },
      secretRef: MIGRATED_NOCODB_SECRET_REF,
    });
    if (nocodb.token) secrets[MIGRATED_NOCODB_SECRET_REF] = nocodb.token as string;
  }
  return { ...d, settings: { ...restSettings, connections, secrets } };
}

/** Key lọc transient (AD-2): sống in-memory trong widget, không được persist. */
const TRANSIENT_FILTER_KEYS = ["searchText", "filterValue", "quickFilterProp"];

export function stripTransientFilterKeys(d: JsonObj): JsonObj {
  const cleanWidgets = (widgets: unknown[]) =>
    widgets.map((w) => {
      if (!isObj(w) || typeof w.config !== "object" || w.config === null) return w;
      const config: JsonObj = { ...w.config };
      for (const k of TRANSIENT_FILTER_KEYS) delete config[k];
      return { ...w, config };
    });
  const cleanDash = (dash: unknown) =>
    isObj(dash) && Array.isArray(dash.widgets) ? { ...dash, widgets: cleanWidgets(dash.widgets as unknown[]) } : dash;
  return {
    ...d,
    dashboards: Array.isArray(d.dashboards) ? (d.dashboards as unknown[]).map(cleanDash) : d.dashboards,
    customTemplates: Array.isArray(d.customTemplates)
      ? (d.customTemplates as unknown[]).map((t) => {
          const bundle = at(t, "bundle");
          return isObj(bundle) && Array.isArray(bundle.widgets)
            ? { ...(t as JsonObj), bundle: { ...bundle, widgets: cleanWidgets(bundle.widgets as unknown[]) } }
            : t;
        })
      : d.customTemplates,
  };
}

/** Widget chart có cấu hình truy vấn tổng hợp → cần dataSpec (AD-10). */
const DATASPEC_WIDGET_TYPES = ["donut", "bar-rank", "line-area", "kpi-spark", "gauge", "rings"];
/** Dùng CHUNG danh sách phép tính (source-types) — cấm chép bản sao (guard verify:agg-registry). */
const VALID_AGGS: string[] = MEASURE_AGGS;

/**
 * Suy DataSpec từ config chart cũ. Thuần + deterministic; không đọc field ngoài config.
 * Export vì chart-pack tái dùng ĐÚNG logic này khi widget chưa có `config.dataSpec` (back-compat) —
 * migration và render phải suy giống hệt nhau, cấm chép lại.
 */
export function deriveDataSpec(c: JsonObj): unknown {
  const agg = typeof c.metricAgg === "string" && VALID_AGGS.includes(c.metricAgg) ? c.metricAgg : "count";
  const prop = c.metricProp ? str(c.metricProp) : "";
  const spec: JsonObj = { measures: [prop ? { agg, prop } : { agg }] };

  const groupProp = c.groupProp ? str(c.groupProp) : "";
  const dateProp = c.dateProp ? str(c.dateProp) : "";
  if (groupProp) spec.dimension = { prop: groupProp };
  else if (dateProp) {
    const g = c.dateGranularity === "week" || c.dateGranularity === "month" ? c.dateGranularity : "day";
    spec.dimension = { prop: dateProp, granularity: g };
  }

  const breakdownProp = c.breakdownProp ? str(c.breakdownProp) : "";
  if (breakdownProp) spec.breakdown = { prop: breakdownProp };

  if (c.sortBy === "value" || c.sortBy === "label") {
    const sort: JsonObj = { by: c.sortBy === "label" ? "dimension" : "measure", dir: c.sortDir === "asc" ? "asc" : "desc" };
    if (sort.by === "measure") sort.measureIndex = 0;
    spec.sort = sort;
  }
  const limit = Number(c.limit);
  if (Number.isFinite(limit) && limit > 0) spec.limit = limit;
  return spec;
}

/**
 * v9 -> v10 (AD-10): thêm `config.dataSpec` cho mọi widget chart, GIỮ NGUYÊN field cũ
 * (render hiện tại vẫn đọc field cũ; S9.2 mới dọn). Immutable, chỉ đụng config của widget chart.
 */
export function addDataSpecToCharts(d: JsonObj): JsonObj {
  if (!Array.isArray(d.dashboards)) return d;
  return {
    ...d,
    dashboards: (d.dashboards as unknown[]).map((dash) => {
      if (!isObj(dash) || !Array.isArray(dash.widgets)) return dash;
      return {
        ...dash,
        widgets: (dash.widgets as unknown[]).map((w) => {
          if (!isObj(w) || !DATASPEC_WIDGET_TYPES.includes(w.type as string)) return w;
          const config: JsonObj = w.config && typeof w.config === "object" ? (w.config as JsonObj) : {};
          if (config.dataSpec) return w;
          return { ...w, config: { ...config, dataSpec: deriveDataSpec(config) } };
        }),
      };
    }),
  };
}
