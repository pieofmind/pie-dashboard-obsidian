import { normalizeLegacyTheme } from "./theme-roles";
import { fillFolderPlaceholder } from "./data/pack-placeholder-fix";
import { Notice, Plugin } from "obsidian";
import { buildBackup, missingBundles, parseBackup, type DashboardBackup } from "./data/backup";
import { setPrefs } from "./prefs";
import {
  CollectionDef,
  DashboardDef,
  DashboardCoverConfig,
  DashboardThemeConfig,
  DashboardTemplateBundle,
  DATA_VERSION,
  DEFAULT_SETTINGS,
  EntitySchema,
  PluginData,
  PluginSettings,
  SavedDashboardBundle,
  SavedViewDef,
  SavedDashboardTemplate,
  WidgetInstance,
} from "./types";
import type { PartialEntitySchema } from "./data/entity-schema";
import { detectCalculatedFieldCycles } from "./data/expr";
import { defaultDashboardSeed } from "./templates/builtin-templates";
import {
  CollectionQuery,
  CollectionViewConfig,
  CollectionViewType,
  DataSourceDef,
  MEASURE_AGGS,
} from "./data/source-types";
import { migrateGoogleConnectionTypes } from "./data/google-connection-migrate";
import { sanitizeImportDashboardInput, sanitizeSavedDashboardTemplate } from "./data/import-sanitize";
import { canonicalStringify, entityIdOf } from "./data/entity-identity";
import { bindFlatSourcesToEntities, bindLeftoverFlatSources } from "./data/flat-source-migration";
import { migrateComboLimits, migrateKpiWidgets } from "./data/kpi-migration";
import { migrateKindMerge } from "./data/kind-merge";
import { migrateVaultFileWidgets } from "./data/vaultfile-migration";
import { mergeFilterKinds } from "./data/filter-kind-migration";
import { slotFor } from "./data/label-colors";
import { pairTaken, relationsOf, remapRelations, type RelationDef } from "./data/relations";
import { emptyHistory, recordStep, redoStep, undoStep, type EditHistory } from "./edit-history";
import { ALL_LAYOUT_ID, configRelRefs, entityDeleteImpact, widgetsUsingRelation, mergeRelationsReport, relationsWithin, sanitizeModelLayouts, sanitizeRelations, type DeleteImpact, type ModelLayout } from "./data/relation-model";
import { attachEntity, attachedIds, dashboardEntityIds, detachEntity, knownEntityIds, remapEntityIds } from "./data/dashboard-entities";
import { at, isObj, str, type JsonObj } from "./data/json-read";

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
function sourceLabel(source: DataSourceDef): string {
  const s = source as unknown as Record<string, unknown>;
  if (source.kind === "property") {
    const prop = nonEmptyString(s.property) ?? "property";
    const eq = s.equals;
    const eqSuffix =
      typeof eq === "string" || typeof eq === "number" || typeof eq === "boolean" ? ` = ${eq}` : "";
    return `${prop}${eqSuffix}`;
  }
  if (source.kind === "folder") return nonEmptyString(s.path) ?? "Thư mục";
  if (source.kind === "tag") {
    const tag = nonEmptyString(s.tag);
    return tag ? `#${tag.replace(/^#/, "")}` : "Tag";
  }
  if (source.kind === "task") return nonEmptyString(s.path) ?? "Việc trong vault";
  if (source.kind === "bases") return nonEmptyString(s.file) ?? "Bases";
  if (source.kind === "nocodb") return nonEmptyString(s.tableName) ?? nonEmptyString(s.tableId) ?? "NocoDB";
  // (connection label không truy cập được từ hàm thuần này → dùng tableName/tableId.)
  if (source.kind === "dataview") return nonEmptyString(s.query) ?? "Dataview";
  return "Nguồn dữ liệu"; // kind lạ/hỏng, không khớp nhánh nào ở trên — vẫn không được ném.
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

function extractCollectionLayers(d: JsonObj): JsonObj {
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

function normalizeStudentHeader(d: JsonObj): JsonObj {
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

function normalizeDashboards(d: JsonObj): JsonObj {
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
function migrateRemotesToConnections(d: JsonObj): JsonObj {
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

function stripTransientFilterKeys(d: JsonObj): JsonObj {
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
function addDataSpecToCharts(d: JsonObj): JsonObj {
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

/** Pipeline migrate theo version. Thêm dòng khi bump schema. */
const MIGRATIONS: Record<number, (d: JsonObj) => unknown> = {
  // v1 -> v2: thêm settings (bake convention vault), không xoá gì.
  1: (d) => ({ ...d, settings: { ...DEFAULT_SETTINGS, ...((d.settings ?? {}) as JsonObj) } }),
  // v2 -> v3: tách Data/View ra khỏi widget config, giữ fields cũ để tương thích.
  2: (d) => extractCollectionLayers(d),
  // v3 -> v4: thêm custom template storage.
  3: (d) => ({ ...d, customTemplates: Array.isArray(d.customTemplates) ? d.customTemplates : [] }),
  // v4 -> v5: dọn header Student Life OS cũ để cover/title gọn hơn.
  4: (d) => normalizeStudentHeader(d),
  // v5 -> v6: thêm cờ khóa dashboard.
  5: (d) => normalizeDashboards(d),
  // v6 -> v7: thêm role permission nhẹ cho dashboard.
  6: (d) => normalizeDashboards(d),
  // v7 -> v8: dọn key lọc transient đã lỡ persist (AD-2).
  7: (d) => stripTransientFilterKeys(d),
  // v8 -> v9: settings.remotes.nocodb → Connection Registry (AD-9).
  8: (d) => migrateRemotesToConnections(d),
  // v9 -> v10: thêm config.dataSpec cho widget chart (AD-10), giữ nguyên field cũ.
  9: (d) => addDataSpecToCharts(d),
  // v10 -> v11: dọn `items` bị String() thành "[object Object]…" (bug form Sửa cũ) → mảng rỗng,
  // để widget không kẹt chuỗi rác và người dùng cấu hình lại được.
  10: (d) => cleanCorruptItems(d),
  // v11 -> v12: sidebar trước ẩn theo theme operations-dark qua CSS; giờ dùng flag hideSidebar.
  // Giữ NGUYÊN diện mạo cũ: dashboard operations-dark → hideSidebar=true.
  11: (d) => hideSidebarForOperations(d),
  // v12 -> v13 (S16.2, AD-12 R9): cấp lại id CollectionDef bằng entityIdOf(source), gộp Entity
  // trùng nguồn, trỏ lại collectionId ở views[] và widgets[].config.
  12: (d) => mergeDuplicateEntities(d),
  // v13 -> v14 (S27): bỏ section-shell — phẳng config.section:{title,icon,sourceTag} (+ các key rời
  // sectionTitle/Icon/SourceTag) vào config.{title,icon,sourceTag} để widget tự render header.
  13: (d) => flattenSectionConfigs(d),
  // v14 -> v15 (S28a): đổi tên theme id bỏ hậu tố -dark gây mâu thuẫn (có bản light):
  // cozy-dark→cozy, academia-dark→academia, operations-dark→operations.
  14: (d) => renameThemeIds(d),
  // v15 -> v16 (S30a): gán chủ sở hữu Dashboard cho SavedViewDef cũ (tầng dữ liệu quyền sở hữu View
  // theo dashboard) — sở hữu ≠ sử dụng, xem assignViewOwnership().
  15: (d) => assignViewOwnership(d),
  // v16 -> v17 (#32): nguồn khai phẳng trên widget → Bind qua Entity, rồi gộp lại Entity trùng Source
  // (cài Gói nhiều lần sinh id không theo hash) và trỏ lại widget/View — xem flat-source-migration.ts.
  16: (d) => migrateTemplateBundles(bindAndMergeFlatSources(d)),
  // v17 -> v18 (#39): filter-select / filter-daterange / dc-slicer → một Kiểu `filter` — xem filter-kind-migration.ts.
  17: (d) => mergeFilterKinds(d),
  // v18 -> v19 (#34): cấu hình kpi cũ → Phương diện/Chỉ số (bảng chuyển đổi theo Kiểu, kpi-migration.ts).
  18: (d) => migrateKpiWidgets(d),
  // v19 -> v20 (#41): recent-files / folder-list / vault-stats → widget Bind qua Entity "tệp trong vault".
  19: (d) => migrateVaultFileWidgets(d),
  // v20 -> v21 (#37): donut/dc-donut/dc-pie → Tròn, bar-rank/dc-leaderboard/group-bars → Cột (cùng bảng theo Kiểu).
  20: (d) => migrateKpiWidgets(d),
  // v21 -> v22 (#38): Đường gộp line-area/dc-line/dc-stacked-area/kpi-spark/dc-spark-rows; dc-scorecard/dc-funnel/
  // dc-grouped-bars/dc-databar vào hợp đồng; dc-table → Bảng (cùng bảng theo Kiểu).
  21: (d) => migrateKpiWidgets(d),
  // v22 -> v23 (#38): dc-combo / dc-pivot / dc-kpi-tiles vào hợp đồng (cùng bảng theo Kiểu).
  22: (d) => migrateKpiWidgets(d),
  // v23 -> v24 (#53): ô topN/sort riêng của dc-combo → mục Hiển thị chung (dataSpec.limit).
  23: (d) => migrateComboLimits(d),
  // v24 -> v25 (#42): họ gauge → `gauge`, họ rings → `rings` (ô Kiểu dáng); bullet/nhiệt kế/thực tế/tiến độ vào hợp đồng.
  24: (d) => migrateKpiWidgets(d),
  // v25 -> v26 (#43): treemap / sunburst / cây phân tích vào hợp đồng (Phương diện cha, Breakdown con, 1 Chỉ số).
  25: (d) => migrateKpiWidgets(d),
  // v26 -> v27 (#43 phần 2): nhóm phân bố + dòng chảy vào hợp đồng (Phương diện/Breakdown/Chỉ số theo ô cũ).
  26: (d) => migrateKpiWidgets(d),
  // v27 -> v28 (#43 phần 3): radar, yếu tố ảnh hưởng, bản đồ ô, tóm tắt, trực quan R/Python vào hợp đồng.
  27: (d) => migrateKpiWidgets(d),
  // v28 -> v29 (#47): widget Life khai Ô dữ liệu (Phương diện ngày, Chỉ số theo ô property cũ).
  28: (d) => migrateKpiWidgets(d),
  // v29 -> v30 (#47 phần 2): sleep, nhịp tim, bước, cân nặng, ngân sách, tiết kiệm, tài sản ròng, năng lượng khai Ô dữ liệu.
  29: (d) => migrateKpiWidgets(d),
  // v30 -> v31 (#46): 12 widget Garmin khai Ô dữ liệu (Phương diện ngày, Chỉ số = Field Garmin mặc định).
  30: (d) => migrateKpiWidgets(d),
  // v31 -> v32 (#48): nguồn phẳng còn sót sau v17 (config modal cũ ghi tới v31) → Bind Entity, config thắng khi lệch;
  // radar, goal-tracker, dc-stacked, heatmap-cal khai Ô dữ liệu (ô property cũ → dataSpec).
  31: (d) => migrateKpiWidgets(bindLeftoverFlatSources(d, sourceLabel)),
  // v32 -> v33 (#31): Kiểu widget tĩnh trùng nhau gộp về một Kiểu mỗi nhóm, biến thể thành ô Kiểu dáng.
  32: (d) => migrateKindMerge(d),
};

/** S28a — ghi lại theme.id data SỐNG theo tên mới. Bảng phải KHỚP THEME_ID_ALIASES ở themes.ts. */
const THEME_ID_RENAME: Record<string, string> = {
  "cozy-dark": "cozy",
  "academia-dark": "academia",
  "operations-dark": "operations",
};
function renameThemeIds(d: JsonObj): JsonObj {
  if (!Array.isArray(d.dashboards)) return d;
  return {
    ...d,
    dashboards: (d.dashboards as unknown[]).map((dash) => {
      const id = at(dash, "theme", "id");
      return typeof id === "string" && THEME_ID_RENAME[id]
        ? { ...(dash as JsonObj), theme: { ...(at(dash, "theme") as JsonObj), id: THEME_ID_RENAME[id] } }
        : dash;
    }),
  };
}

/**
 * S30a — gán chủ Dashboard cho View cũ (v15→v16). Luật gán, MỖI view trong `d.views`:
 *  - Dựng danh sách dashboard (theo THỨ TỰ mảng `d.dashboards`) có widget trỏ view đó
 *    (`widget.config?.viewId === view.id`).
 *  - Referenced bởi ĐÚNG 1 dashboard → dashboardId = id dashboard đó.
 *  - Referenced bởi ≥2 dashboard → dashboardId = dashboard ĐẦU TIÊN theo thứ tự mảng (tất định) —
 *    vì danh sách dashboard tham chiếu đã được dựng theo đúng thứ tự `d.dashboards`, phần tử đầu
 *    của nó chính là dashboard đầu tiên toàn cục từng dùng view này.
 *  - Referenced bởi 0 dashboard (orphan) → để dashboardId UNDEFINED (shared) — KHÔNG gán bừa.
 *  - Idempotent: view đã có `dashboardId` (khác null/undefined) → GIỮ NGUYÊN, không ghi đè.
 * Thuần + bất biến: không mutate `d`, không có gì để gán thì view đi qua nguyên vẹn.
 * Sở hữu ≠ sử dụng: migration chỉ gán CHỦ, KHÔNG đụng gì tới các dashboard khác đang DÙNG view này
 * (filter S30b owned∪used∪shared sẽ tôn trọng cả sở hữu lẫn sử dụng, xem entity-usage.ts).
 */
function assignViewOwnership(d: JsonObj): JsonObj {
  if (!Array.isArray(d.views) || d.views.length === 0) return d;
  const dashboards: unknown[] = Array.isArray(d.dashboards) ? (d.dashboards as unknown[]) : [];
  return {
    ...d,
    views: (d.views as unknown[]).map((view) => {
      if (!view || typeof view !== "object" || (view as JsonObj).dashboardId != null) return view;
      const viewId = (view as JsonObj).id;
      const owners = dashboards.filter(
        (dash) =>
          isObj(dash) && Array.isArray(dash.widgets) && (dash.widgets as unknown[]).some((w) => at(w, "config", "viewId") === viewId)
      );
      if (owners.length === 0) return view; // orphan → shared, không gán bừa
      return { ...view, dashboardId: at(owners[0], "id") };
    }),
  };
}

/**
 * S27 — gộp 1 đường header: đưa section-shell (config.section object hoặc sectionTitle/sectionIcon/
 * sectionSourceTag) về các field phẳng title/icon/sourceTag mà chính widget đọc để tự render header.
 * KHÔNG ghi đè field phẳng đã có (widget tự đặt thắng); dọn sạch các key section cũ.
 */
function flattenSectionConfigs(d: JsonObj): JsonObj {
  if (!Array.isArray(d.dashboards)) return d;
  const fill = (c: JsonObj, key: string, val: unknown) =>
    val != null && val !== "" && (c[key] == null || c[key] === "") ? { [key]: val } : {};
  return {
    ...d,
    dashboards: (d.dashboards as unknown[]).map((dash) => {
      if (!isObj(dash) || !Array.isArray(dash.widgets)) return dash;
      return {
        ...dash,
        widgets: (dash.widgets as unknown[]).map((w) => {
          const cfg = at(w, "config");
          if (!cfg || typeof cfg !== "object") return w;
          const c = cfg as JsonObj;
          const obj: JsonObj = c.section && typeof c.section === "object" ? (c.section as JsonObj) : {};
          const title = obj.title ?? c.sectionTitle;
          const icon = obj.icon ?? c.sectionIcon;
          const sourceTag = obj.sourceTag ?? c.sectionSourceTag;
          if (title == null && icon == null && sourceTag == null) return w;
          const { section, sectionTitle, sectionIcon, sectionSourceTag, ...rest } = c;
          return {
            ...(w as JsonObj),
            config: {
              ...rest,
              ...fill(rest, "title", title),
              ...fill(rest, "icon", icon),
              ...fill(rest, "sourceTag", sourceTag),
            },
          };
        }),
      };
    }),
  };
}

/** Chuyển "ẩn sidebar theo theme" (CSS cũ) sang flag per-dashboard, giữ nguyên diện mạo. */
function hideSidebarForOperations(d: JsonObj): JsonObj {
  if (!Array.isArray(d.dashboards)) return d;
  return {
    ...d,
    dashboards: (d.dashboards as unknown[]).map((dash) =>
      at(dash, "theme", "id") === "operations-dark" && (dash as JsonObj).hideSidebar === undefined
        ? { ...(dash as JsonObj), hideSidebar: true }
        : dash
    ),
  };
}

/** Dọn config.items = "[object Object]…" (không cứu được nội dung; trả về mảng rỗng để sửa lại). */
function cleanCorruptItems(d: JsonObj): JsonObj {
  if (!Array.isArray(d.dashboards)) return d;
  const isCorrupt = (v: unknown) => typeof v === "string" && v.includes("[object Object]");
  return {
    ...d,
    dashboards: (d.dashboards as unknown[]).map((dash) => {
      if (!isObj(dash) || !Array.isArray(dash.widgets)) return dash;
      return {
        ...dash,
        widgets: (dash.widgets as unknown[]).map((w) =>
          isCorrupt(at(w, "config", "items"))
            ? { ...(w as JsonObj), config: { ...(at(w, "config") as JsonObj), items: [] } }
            : w
        ),
      };
    }),
  };
}

/**
 * Tên rơi về id thô, không còn ý nghĩa để hiển thị (AC5): trùng chính `source.tableId` (wizard
 * NocoDB vứt mất label người-đọc-được), hoặc trùng id cũ của chính bản ghi (mọi kind — lỡ persist
 * name = id).
 */
function isRawEntityName(c: JsonObj): boolean {
  if (typeof c.name !== "string" || !c.name.trim()) return true;
  if (c.name === c.id) return true;
  const tableId = at(c.source, "tableId");
  if (typeof tableId === "string" && c.name === tableId) return true;
  return false;
}

/** entityIdOf() ép kiểu DataSourceDef ở tham số — nội bộ migration cần băm cả "source giả" (đã
 *  gắn hậu tố salt) để tách va chạm hash, canonicalStringify() không quan tâm shape lúc runtime,
 *  chỉ TS mới đòi type khớp. Không viết hàm băm mới — CHỈ tái dùng entityIdOf() qua wrapper này. */
function hashOf(value: unknown): string {
  return entityIdOf(value as DataSourceDef);
}

/**
 * v12 -> v13 (S16.2, AD-12 R9): cấp lại id cho MỌI CollectionDef bằng entityIdOf(source) — id
 * tất định của S16.1 giờ áp cho cả dữ liệu tạo trước đó (id cũ từng sinh qua stableHash phụ
 * thuộc thứ tự key, hoặc Math.random()). Hai Entity ra cùng id (cùng nguồn) ⇒ gộp một, giữ bản
 * ĐẦU TIÊN theo thứ tự mảng gốc (tất định — KHÔNG phụ thuộc thứ tự khoá object, xem Dev Notes).
 * Tên rơi về id thô (isRawEntityName) được khôi phục: ưu tiên tên đọc-được còn lại trong nhóm,
 * không có thì sourceLabel(source) (AC5).
 *
 * Trỏ lại CẢ HAI nơi giữ collectionId — bỏ sót 1 trong 2 là tham chiếu treo (AC4, điểm dễ trượt
 * nhất của story):
 *   - views[].collectionId
 *   - dashboards[].widgets[].config.collectionId
 *
 * Thuần + bất biến: không mutate `d`, không có gì để gộp thì đi qua nguyên vẹn (AC7).
 *
 * ---- Codex review round (3 lỗ đã vá) ----
 *
 * LỖ 1 — GỘP THEO CANONICAL STRING, KHÔNG THEO HASH: `entityIdOf()` là hash FNV-1a 32-bit — CÓ
 * THỂ va chạm (2 source khác nhau ra cùng hash). Gộp trực tiếp theo hash sẽ nuốt mất 1 Entity thật
 * khi va chạm xảy ra (đã brute-force tìm được va chạm thật để test: folder path "p332789" và
 * "p529192"). Vì vậy nhóm theo `canonicalStringify(source)` (so khớp CHÍNH XÁC cấu trúc source),
 * hash chỉ dùng để ĐẶT ID cho từng nhóm sau khi đã xác định đúng nhóm. Nếu 2 canonical string
 * KHÁC nhau lại trùng hash cơ sở (va chạm thật), tách id tất định: sắp xếp các canonical string
 * va chạm theo thứ tự chuỗi (không phụ thuộc thứ tự duyệt mảng gốc) — bản đầu giữ hash gốc, các
 * bản sau tái dùng entityIdOf() (không viết hàm băm mới, xem hashOf()) trên chính source đã gắn
 * thêm hậu tố salt tăng dần cho tới khi ra id chưa dùng.
 *
 * LỖ 2 — 2 CollectionDef CŨ trùng `id` nhưng KHÁC `source`: bản ĐẦU TIÊN theo thứ tự mảng gốc
 * thắng khi ánh xạ oldId → newId (nhất quán quy tắc "phần tử đầu tiên là chuẩn" ở trên) — không để
 * bản đứng sau âm thầm ghi đè, dồn nhầm view/widget của bản đầu sang bản sau.
 *
 * LỖ 3 — KHÔNG BAO GIỜ NÉM vì dữ liệu hỏng: `sourceLabel()` đã được làm phòng thủ cho mọi kind
 * (xem hàm đó). Ở đây, nếu tính canonicalStringify/entityIdOf trên 1 bản ghi cụ thể vẫn ném vì lý
 * do bất ngờ khác (vd tham chiếu vòng), bản ghi đó bị coi như "hỏng" — bỏ qua bước gộp, giữ
 * nguyên, KHÔNG chặn cả migration (các bản ghi lành khác vẫn phải chạy đúng).
 */
function mergeDuplicateEntities(d: JsonObj): JsonObj {
  if (!Array.isArray(d.collections) || d.collections.length === 0) return d;
  const all = d.collections as unknown[];

  // canonicalStr(source) -> các bản ghi trùng NGUỒN THẬT, giữ THỨ TỰ xuất hiện trong mảng gốc.
  const bySourceKey = new Map<string, JsonObj[]>();
  // Bản ghi không gộp được (thiếu `source`, hoặc tính key/hash bị ném vì lý do bất ngờ) — giữ
  // nguyên nguyên trạng, không tham gia idMap (LỖ 3: không được chặn cả migration).
  const malformed = new Set<unknown>();
  for (const item of all) {
    if (!item || typeof item !== "object" || !(item as JsonObj).source) {
      malformed.add(item);
      continue;
    }
    const c = item as JsonObj;
    try {
      const key = canonicalStringify(c.source);
      const bucket = bySourceKey.get(key);
      if (bucket) bucket.push(c);
      else bySourceKey.set(key, [c]);
    } catch {
      malformed.add(c);
    }
  }

  // Hash cơ sở cho từng nhóm nguồn thật; phát hiện va chạm hash (LỖ 1) và tách tất định.
  const byBaseId = new Map<string, string[]>(); // baseId -> [canonicalStr,...] va chạm hash
  for (const key of bySourceKey.keys()) {
    const base = hashOf(bySourceKey.get(key)![0].source);
    const arr = byBaseId.get(base);
    if (arr) arr.push(key);
    else byBaseId.set(base, [key]);
  }

  const idOfKey = new Map<string, string>(); // canonicalStr(source) -> id THẬT sau migration
  for (const [base, keys] of byBaseId) {
    if (keys.length === 1) {
      idOfKey.set(keys[0], base);
      continue;
    }
    // Va chạm hash thật. Nhóm nào đã mang sẵn id của chính nó (hash gốc hoặc hash có salt — dữ liệu đã
    // migrate, hay Entity của file dashboard khác trong cùng registry) GIỮ id đó: đổi sẽ làm treo tham chiếu
    // ở nơi không nằm trong lần migrate này. Còn lại sắp theo thứ tự CHUỖI (tất định): lấy hash gốc nếu còn
    // trống, không thì salt tăng dần (tái dùng entityIdOf(), Lỗ 1).
    const used = new Set<string>();
    const rest: string[] = [];
    for (const key of keys) {
      const source = bySourceKey.get(key)![0].source as Record<string, unknown>;
      const own = bySourceKey.get(key)!.map((m) => m.id as string).find((id) => !used.has(id) && isOwnEntityId(source, base, id));
      if (own) {
        used.add(own);
        idOfKey.set(key, own);
      } else rest.push(key);
    }
    for (const key of rest.sort()) {
      const source = bySourceKey.get(key)![0].source as Record<string, unknown>;
      let salt = 0;
      let id = base;
      while (used.has(id)) {
        salt += 1;
        id = hashOf({ ...source, __hashCollisionSalt: salt });
      }
      used.add(id);
      idOfKey.set(key, id);
    }
  }

  // oldId -> newId. LỖ 2: nếu 2 CollectionDef CŨ trùng `id` nhưng khác `source`, bản ĐẦU TIÊN
  // theo thứ tự mảng gốc thắng — KHÔNG để bản đứng sau ghi đè âm thầm.
  const idMap = new Map<string, string>();
  for (const item of all) {
    if (malformed.has(item)) continue;
    const c = item as JsonObj;
    const key = canonicalStringify(c.source);
    if (!idMap.has(c.id as string)) idMap.set(c.id as string, idOfKey.get(key)!);
  }

  // Dựng lại collections theo ĐÚNG vị trí xuất hiện đầu tiên trong mảng gốc (tất định + giữ thứ
  // tự): bản trùng nguồn đứng sau bị loại; bản "hỏng" (không gộp được) giữ nguyên tại chỗ.
  const emittedKeys = new Set<string>();
  const collections: CollectionDef[] = [];
  for (const item of all) {
    if (malformed.has(item)) {
      collections.push(item as CollectionDef);
      continue;
    }
    const c = item as JsonObj;
    const key = canonicalStringify(c.source);
    if (emittedKeys.has(key)) continue; // đã gộp vào bản đầu tiên của nhóm này rồi
    emittedKeys.add(key);
    const members = bySourceKey.get(key)!;
    const canonical = members[0]; // bản đầu tiên theo thứ tự mảng gốc — tất định.
    const newId = idOfKey.get(key)!;
    let name = canonical.name;
    if (isRawEntityName(canonical)) {
      const readable = members.find((m) => !isRawEntityName(m));
      name = readable ? readable.name : sourceLabel(canonical.source as DataSourceDef);
    }
    collections.push({ ...mergeEntityFields(members), id: newId, name } as CollectionDef);
  }

  const remapId = (id: unknown): unknown => (typeof id === "string" && idMap.has(id) ? idMap.get(id) : id);

  const views = Array.isArray(d.views)
    ? (d.views as unknown[]).map((v) => (v && typeof v === "object" ? { ...v, collectionId: remapId((v as JsonObj).collectionId) } : v))
    : d.views;

  const dashboards = Array.isArray(d.dashboards)
    ? (d.dashboards as unknown[]).map((dash) => {
        if (!isObj(dash) || !Array.isArray(dash.widgets)) return dash;
        return {
          ...dash,
          // #72 (Q10) — danh sách Entity gắn đi theo id Entity mới.
          ...(Array.isArray(dash.entityIds) ? { entityIds: remapEntityIds(dash.entityIds, (id) => remapId(id) as string) } : {}),
          widgets: (dash.widgets as unknown[]).map((w) => {
            const cfg = at(w, "config");
            if (!cfg || typeof cfg !== "object" || !("collectionId" in cfg)) return w;
            return { ...(w as JsonObj), config: { ...cfg, collectionId: remapId(cfg.collectionId) } };
          }),
        };
      })
    : d.dashboards;

  // #63 — Quan hệ chuyển theo id Entity mới (ADR-0013); Quan hệ thành tự nối hoặc trùng cặp sau gộp bị bỏ.
  const relations = Array.isArray(d.relations) ? remapRelations(d.relations as RelationDef[], (id) => remapId(id) as string) : d.relations;

  return { ...d, collections, views, dashboards, relations };
}

/** `id` là id tất định của `source`: hash gốc, hoặc hash có salt mà bước tách va chạm có thể đã cấp. */
function isOwnEntityId(source: Record<string, unknown>, base: string, id: unknown): boolean {
  if (id === base) return true;
  // shortcut: chỉ dò salt 1..16 — cần >16 nguồn cùng va chạm một hash 32-bit mới vượt.
  for (let salt = 1; salt <= 16; salt++) if (hashOf({ ...source, __hashCollisionSalt: salt }) === id) return true;
  return false;
}

/**
 * Gộp các Entity cùng Source theo từng field: bản đầu thắng, field bản đầu thiếu lấy từ bản sau (schema,
 * publishedSnapshot… người dùng đã sửa không được mất). schema/publishedSnapshot khác nhau → giữ bản đầu + cảnh báo.
 */
function mergeEntityFields(members: JsonObj[]): JsonObj {
  return members.slice(1).reduce((acc, m) => {
    for (const k of ["schema", "publishedSnapshot"]) {
      if (acc[k] != null && m[k] != null && canonicalStringify(acc[k]) !== canonicalStringify(m[k])) {
        console.warn(`[PieDashboard] gộp Entity trùng nguồn: ${k} của "${String(m.id)}" khác "${String(acc.id)}" — giữ bản của "${String(acc.id)}"`, m[k]);
      }
    }
    const fill = Object.fromEntries(Object.entries(m).filter(([k, v]) => acc[k] == null && v != null));
    return { ...acc, ...fill };
  }, members[0]);
}

/** v16 → v17 trên một tập dashboard + registry: Bind nguồn phẳng rồi gộp Entity trùng (luôn đi cặp, xem flat-source-migration.ts). */
function bindAndMergeFlatSources(d: JsonObj): JsonObj {
  return mergeDuplicateEntities(bindFlatSourcesToEntities(d, sourceLabel) as JsonObj);
}

/** #32 — Gói tự lưu (customTemplates[].bundle) cũng chứa widget khai phẳng: migrate y như dashboard. */
function migrateTemplateBundles(d: JsonObj): JsonObj {
  if (!Array.isArray(d.customTemplates)) return d;
  const customTemplates = (d.customTemplates as unknown[]).map((t) => {
    const b = at(t, "bundle");
    if (!isObj(b) || !Array.isArray(b.widgets)) return t;
    const m = bindAndMergeFlatSources({
      dashboards: [{ widgets: b.widgets, entityIds: b.entityIds }],
      collections: Array.isArray(b.collections) ? b.collections : [],
      views: Array.isArray(b.views) ? b.views : [],
    });
    const dash0 = (m.dashboards as JsonObj[])[0];
    const entityIds = dash0.entityIds;
    return { ...(t as JsonObj), bundle: { ...b, widgets: dash0.widgets, collections: m.collections, views: m.views, ...(entityIds ? { entityIds } : {}) } };
  });
  return { ...d, customTemplates };
}

/** Phiên bản của nội dung nhập (gói/template/bản sao lưu). Thiếu `version` = 16 (định dạng trước Entity, ADR-0002). */
function importVersion(raw: unknown): number {
  const v = raw && typeof raw === "object" ? (raw as { version?: unknown }).version : undefined;
  return typeof v === "number" && v > 0 ? Math.min(v, DATA_VERSION) : 16;
}

/** #48 — nội dung nhập đi qua CÙNG chuỗi migration với data.json, tách riêng khỏi registry đang có (không đổi id Entity đang dùng). */
function migrateImportPart(version: number, part: { dashboards?: unknown[]; collections?: unknown[]; views?: unknown[]; customTemplates?: unknown[] }): PluginData {
  return migrate({ version, activeDashboardId: null, dashboards: [], collections: [], views: [], customTemplates: [], ...part });
}

/** Chuỗi migration dùng chung cho data.json và nội dung file dashboard bản cũ (ADR-0008). */
export function migratePluginData(raw: unknown): PluginData {
  return migrate(raw);
}

/** Kết nối Google tạo trước khi gộp một loại 'google' → đổi loại khi nạp (giữ id/config/token). */
function withGoogleConnections<T extends { connections?: Array<{ type: string }> }>(settings: T): T {
  return settings.connections ? { ...settings, connections: migrateGoogleConnectionTypes(settings.connections) } : settings;
}

function withModernTheme(d: DashboardDef): DashboardDef {
  const theme = normalizeLegacyTheme(d?.theme);
  return theme === d?.theme ? d : { ...d, theme };
}

function migrate(raw: unknown): PluginData {
  let d: JsonObj =
    isObj(raw) && Array.isArray(raw.dashboards)
      ? raw
      : { version: 1, dashboards: [], activeDashboardId: null };
  // Cast giữ nguyên hành vi cũ (version không phải số vẫn đi tiếp như trước).
  let v = (d.version as number | undefined) ?? 1;
  while (MIGRATIONS[v]) {
    d = MIGRATIONS[v](d) as JsonObj;
    v += 1;
  }
  return {
    version: DATA_VERSION,
    // ADR-0011: theme.id cũ chuyển sang Theme mới gần nhất khi nạp (Kiểu dáng giữ nguyên; thuần, chạy lại không đổi).
    dashboards: (d.dashboards as DashboardDef[]).map(withModernTheme),
    activeDashboardId: (d.activeDashboardId as string | null | undefined) ?? null,
    collections: Array.isArray(d.collections) ? (d.collections as CollectionDef[]) : [],
    views: Array.isArray(d.views) ? (d.views as SavedViewDef[]) : [],
    customTemplates: Array.isArray(d.customTemplates) ? (d.customTemplates as SavedDashboardTemplate[]) : [],
    settings: withGoogleConnections({ ...DEFAULT_SETTINGS, ...((d.settings ?? {}) as Partial<PluginSettings>) }),
    ...(d.dashboardStorage === "files" ? { dashboardStorage: "files" as const } : {}),
    ...(sanitizeRelations(d.relations).length ? { relations: sanitizeRelations(d.relations) } : {}),
    ...(sanitizeModelLayouts(d.modelLayouts).length ? { modelLayouts: sanitizeModelLayouts(d.modelLayouts) } : {}),
  };
}

/** ADR-0008 — đầu ghi dashboard ra file `.md`; DashboardFileSync cài. Không gắn = chế độ data.json cũ. */
export interface DashboardFileBackend {
  /** Ghi các dashboard đã đổi ra file, trash file của dashboard đã xoá. */
  flush(data: PluginData): Promise<void>;
}

/** Một dashboard nạp từ file: dashboard + Entity/View đi kèm (file thắng registry khi nạp). */
export interface FileDashboardInput {
  dashboard: DashboardDef;
  collections: CollectionDef[];
  views: SavedViewDef[];
}

/**
 * Store: đọc/ghi layout (data.json) qua Plugin.loadData/saveData.
 * Cập nhật theo kiểu bất biến — luôn trả object mới, không mutate tại chỗ.
 */
export class DashboardStore {
  private data: PluginData;
  /** true khi đã backup data.json → data.json.bak trong phiên hiện tại (tránh copy lặp mỗi persist). */
  private backedUpThisSession = false;
  /** true khi phát hiện data.json hỏng mà KHÔNG có backup hợp lệ → chặn MỌI ghi đè để bảo toàn file. */
  private degraded = false;
  /**
   * S15.4 (AD-5) — danh sách widget.type hợp lệ (từ registry đang chạy), dùng để lọc template/
   * dashboard nhập vào tại importTemplate/importDashboard. undefined = chưa được nối (main.ts
   * gọi setValidWidgetTypes() sau khi dựng registry) → KHÔNG lọc theo type, chỉ lọc field lạ/toạ độ
   * (back-compat cho test/caller cũ chưa nối registry).
   */
  private validWidgetTypes?: Set<string>;
  /** ADR-0008 — đầu ghi file dashboard (chỉ có ở chế độ "files" sau khi sync khởi động). */
  private files?: DashboardFileBackend;
  /** Nghe thay đổi đến từ NGOÀI UI (file dashboard sửa/xoá trên đĩa) để view render lại. */
  private listeners = new Set<() => void>();
  /** #67 — ngăn xếp Undo/redo theo dashboard, CHỈ có khi dashboard đang ở Edit mode (chỉ trong bộ nhớ). */
  private editHistory = new Map<string, EditHistory<WidgetInstance[]>>();

  constructor(private plugin: Plugin) {
    this.data = DashboardStore.empty();
  }

  /** Nối danh sách widget.type hợp lệ (registry đang chạy) — gọi 1 lần từ main.ts sau khi dựng registry. */
  setValidWidgetTypes(types: Iterable<string>): void {
    this.validWidgetTypes = new Set(types);
  }

  static empty(): PluginData {
    return {
      version: DATA_VERSION,
      dashboards: [],
      activeDashboardId: null,
      collections: [],
      views: [],
      customTemplates: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  }

  /** true khi dashboards sống trong file `.md` (ADR-0008). */
  /** Phiên không lưu được xuống đĩa (sao lưu/khôi phục lỗi). */
  isDegraded(): boolean {
    return this.degraded;
  }

  isFileMode(): boolean {
    return this.data.dashboardStorage === "files";
  }

  /** Gắn đầu ghi file — gọi bởi DashboardFileSync. */
  attachFileBackend(backend: DashboardFileBackend): void {
    this.files = backend;
  }

  /** Bật chế độ file sau khi migration đã ghi + đọc lại khớp mọi dashboard; persist làm data.json bỏ mảng dashboards. */
  async enableFileMode(): Promise<void> {
    this.data = { ...this.data, dashboardStorage: "files" };
    await this.persist();
  }

  /** Đăng ký nghe thay đổi từ file; trả hàm huỷ. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * #45 — ô Phân loại của `label` trên dashboard (Màu theo nhãn). Nhãn mới được ghi IM LẶNG: không emitChange
   * (tránh vòng vẽ lại, vì chính lúc vẽ mới gặp nhãn mới); chỉ nhãn mới mới ghi đĩa, vẽ lại nhãn cũ không ghi gì.
   */
  labelSlot(dashboardId: string, label: string): string | undefined {
    const dash = this.data.dashboards.find((d) => d.id === dashboardId);
    if (!dash) return undefined;
    const r = slotFor(dash.labelColors, label);
    if (Object.keys(r.map).length !== Object.keys(dash.labelColors ?? {}).length) {
      this.data = { ...this.data, dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, labelColors: r.map } : d)) };
      this.persist().catch((err) => console.error("[PieDashboard] lưu Màu theo nhãn lỗi", err));
    }
    return r.slot;
  }

  private emitChange(): void {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.error("[PieDashboard] change listener failed", err);
      }
    });
  }

  /** Ghi ngay trạng thái hiện tại (data.json + file đã đổi). Dùng sau các thay đổi đến từ file. */
  async save(): Promise<void> {
    await this.persist();
  }

  /**
   * Nạp/cập nhật dashboard từ file (KHÔNG persist — caller gọi save()). Mặc định thêm/thay theo id;
   * `replaceAll` = kết quả quét toàn bộ lúc khởi động. Entity/View trong file ghi đè bản trong registry.
   */
  applyFileDashboards(inputs: FileDashboardInput[], replaceAll = false): void {
    const collections = [...(this.data.collections || [])];
    const views = [...(this.data.views || [])];
    for (const input of inputs) {
      for (const c of input.collections) {
        const idx = collections.findIndex((x) => x.id === c.id);
        if (idx >= 0) collections[idx] = c;
        else collections.push(c);
      }
      for (const v of input.views) {
        const idx = views.findIndex((x) => x.id === v.id);
        if (idx >= 0) views[idx] = v;
        else views.push(v);
      }
    }
    // #72 — id Entity gắn mà registry không có bị bỏ khi nạp (id là hash nguồn: để lại thì Entity tạo lại sẽ tự gắn lại).
    const incoming = inputs.map(({ dashboard: d }) => (d.entityIds === undefined ? d : { ...d, ...knownEntityIds(d.entityIds, collections) }));
    const incomingIds = new Set(incoming.map((d) => d.id));
    const dashboards = replaceAll
      ? incoming
      : [...this.data.dashboards.map((d) => incoming.find((x) => x.id === d.id) ?? d),
         ...incoming.filter((d) => !this.data.dashboards.some((x) => x.id === d.id))];
    const activeOk = dashboards.some((d) => d.id === this.data.activeDashboardId);
    this.data = {
      ...this.data,
      collections,
      views,
      dashboards,
      activeDashboardId: activeOk ? this.data.activeDashboardId : dashboards[0]?.id ?? null,
    };
    // #67 — file đổi từ ngoài (echo của chính mình đã bị sync lọc): bản chụp cũ có thể đè bản sửa đó → bỏ.
    if (replaceAll) this.editHistory.clear();
    else incomingIds.forEach((id) => this.editHistory.delete(id));
    if (incomingIds.size || replaceAll) this.emitChange();
  }

  /** File dashboard bị xoá/ngoài vault → gỡ khỏi bộ nhớ (KHÔNG persist — caller gọi save()). */
  removeFileDashboard(dashboardId: string): void {
    const dashboards = this.data.dashboards.filter((d) => d.id !== dashboardId);
    if (dashboards.length === this.data.dashboards.length) return;
    this.editHistory.delete(dashboardId);
    const activeDashboardId =
      this.data.activeDashboardId === dashboardId ? dashboards[0]?.id ?? null : this.data.activeDashboardId;
    this.data = { ...this.data, dashboards, activeDashboardId };
    this.emitChange();
  }

  getSettings() {
    return this.data.settings ?? DEFAULT_SETTINGS;
  }

  /** Ghi đè một phần settings (immutable) + persist. Dùng cho Settings tab (AD-7 NocoDB). */
  async updateSettings(patch: Partial<PluginSettings>, notify = false): Promise<void> {
    this.data = { ...this.data, settings: { ...this.getSettings(), ...patch } };
    setPrefs(this.getSettings());
    await this.persist();
    if (notify) this.emitChange();
  }

  getCollection(id: string | undefined): CollectionDef | undefined {
    return this.data.collections?.find((c) => c.id === id);
  }

  getCollections(): CollectionDef[] {
    return [...(this.data.collections || [])];
  }

  getView(id: string | undefined): SavedViewDef | undefined {
    return this.data.views?.find((v) => v.id === id);
  }

  getViews(): SavedViewDef[] {
    return [...(this.data.views || [])];
  }

  getCustomTemplates(): SavedDashboardTemplate[] {
    return [...(this.data.customTemplates || [])];
  }

  async load(): Promise<void> {
    // (a) Bọc loadData: parse lỗi KHÔNG được làm onload chết — coi như raw=null.
    let raw: unknown = null;
    try {
      raw = await this.plugin.loadData();
    } catch (err) {
      console.warn("[PieDashboard] loadData failed", err);
      raw = null;
    }
    this.data = migrate(raw);
    const rawVersion = at(raw, "version");
    const needsPersist = !raw || rawVersion !== DATA_VERSION;
    if (typeof rawVersion === "number" && rawVersion < DATA_VERSION && !(await this.backupBeforeMigration())) {
      // Không có bản sao bản cũ kiểm được → chạy bản đã migrate trong bộ nhớ, KHÔNG ghi gì xuống đĩa phiên này.
      this.degraded = true;
      new Notice("Pie Dashboard: không sao lưu được data.json trước khi nâng cấp — phiên này không lưu thay đổi. Xem console.", 10000);
    }

    // (b) migrate ra 0 dashboard: phân biệt DEGRADED (file có nội dung mà hỏng) vs first-run thật.
    // Chế độ file: data.json cố ý không có dashboard — DashboardFileSync nạp từ note sau onLayoutReady.
    if (this.data.dashboards.length === 0 && !this.isFileMode()) {
      const physical = await this.readPhysicalData();
      if (this.isDegradedPhysical(physical)) {
        // (c) File có nội dung thực nhưng không ra dashboard = hỏng → khôi phục từ .bak.
        await this.recoverFromBackup();
        return;
      }
      // First-run thật (không file / file rỗng): tạo dashboard mặc định như cũ.
      const seed = defaultDashboardSeed();
      const first: DashboardDef = {
        ...DashboardStore.newDashboard("Trung tâm điều hành"),
        widgets: seed.widgets,
      };
      const have = new Set((this.data.collections || []).map((col) => col.id));
      this.data = {
        ...this.data,
        collections: [...(this.data.collections || []), ...seed.collections.filter((col) => !have.has(col.id))],
        dashboards: [first],
        activeDashboardId: first.id,
      };
      await this.persist();
      return;
    }

    if (needsPersist) await this.persist();
    if (!this.data.activeDashboardId && this.data.dashboards.length > 0) {
      this.data = {
        ...this.data,
        activeDashboardId: this.data.dashboards[0].id,
      };
      await this.persist();
    }
  }

  /** Thư mục chứa data.json của plugin trên đĩa (mobile-safe, qua adapter). */
  private dataDir(): string {
    return `${this.plugin.app.vault.configDir}/plugins/${this.plugin.manifest.id}`;
  }

  /**
   * #32 — data.json bản cũ sắp bị ghi bản đã migrate: chép nguyên văn sang `data.json.pre-v<DATA_VERSION>.bak`
   * (một lần, không ghi đè bản đã có — khác `data.json.bak` bị thay mỗi phiên). Trả false khi không đọc được
   * data.json hoặc bản sao đọc lại không khớp — người gọi KHÔNG được ghi bản đã migrate.
   */
  private async backupBeforeMigration(): Promise<boolean> {
    try {
      const adapter = this.plugin.app.vault.adapter;
      const path = `${this.dataDir()}/data.json.pre-v${DATA_VERSION}.bak`;
      if (await adapter.exists(path)) return true;
      const content = await adapter.read(`${this.dataDir()}/data.json`);
      if (!content) throw new Error("data.json rỗng hoặc không đọc được");
      await adapter.write(path, content);
      if ((await adapter.read(path)) !== content) throw new Error("bản sao lưu đọc lại không khớp");
      return true;
    } catch (err) {
      console.error("[PieDashboard] không sao lưu được data.json trước migration — không ghi bản đã migrate", err);
      return false;
    }
  }

  /** Đọc nội dung data.json vật lý trên đĩa; lỗi/không có → "" (best-effort). */
  private async readPhysicalData(): Promise<string> {
    try {
      const adapter = this.plugin.app.vault.adapter;
      const dataPath = `${this.dataDir()}/data.json`;
      return (await adapter.exists(dataPath)) ? await adapter.read(dataPath) : "";
    } catch (err) {
      console.warn("[PieDashboard] read physical data.json failed", err);
      return "";
    }
  }

  /** File có nội dung thực (không rỗng, không chỉ {}/[]) = dấu hiệu hỏng khi migrate ra 0 dashboard. */
  private isDegradedPhysical(physical: string): boolean {
    const t = physical.trim();
    return t.length > 2 && t !== "{}" && t !== "[]";
  }

  /** Nội dung nguồn hợp lệ để làm backup: JSON parse được + có ≥1 dashboard. */
  private isValidBackupSource(content: string): boolean {
    try {
      const parsed: unknown = JSON.parse(content);
      if (at(parsed, "dashboardStorage") === "files") return Array.isArray(at(parsed, "dashboards"));
      const dashboards = at(parsed, "dashboards");
      return Array.isArray(dashboards) && dashboards.length > 0;
    } catch {
      return false;
    }
  }

  /**
   * DEGRADED recovery: data.json hỏng nhưng file có nội dung.
   * - Nếu .bak hợp lệ (≥1 dashboard): chép file hỏng sang .corrupt (forensics), nạp .bak, vá lại data.json.
   *   Đặt backedUpThisSession=true để persist KHÔNG chép bản rác đè .bak tốt.
   * - Nếu .bak không hợp lệ/không có: KHÔNG tạo default, KHÔNG persist, đặt cờ degraded để chặn mọi ghi đè.
   */
  private async recoverFromBackup(): Promise<void> {
    const dir = this.dataDir();
    const adapter = this.plugin.app.vault.adapter;
    const bakPath = `${dir}/data.json.bak`;
    const dataPath = `${dir}/data.json`;

    let recovered: PluginData | null = null;
    try {
      if (await adapter.exists(bakPath)) {
        const bakRaw: unknown = JSON.parse(await adapter.read(bakPath));
        const migrated = migrate(bakRaw);
        if (migrated.dashboards.length > 0 || migrated.dashboardStorage === "files") recovered = migrated;
      }
    } catch (err) {
      console.warn("[PieDashboard] backup parse failed", err);
    }

    if (recovered) {
      // Giữ file hỏng cho user (forensics); lỗi thì bỏ qua.
      try {
        if (await adapter.exists(dataPath)) {
          const corrupt = await adapter.read(dataPath);
          await adapter.write(`${dir}/data.json.corrupt`, corrupt);
        }
      } catch (err) {
        console.warn("[PieDashboard] corrupt snapshot skip", err);
      }
      this.data = recovered;
      this.backedUpThisSession = true; // chặn backupDataFileOnce chép bản rác đè .bak tốt
      await this.persist(); // vá bản tốt trở lại data.json (chỉ saveData)
      new Notice("Pie Dashboard: data.json hỏng — đã khôi phục từ backup (.bak).", 10000);
      return;
    }

    // Không có backup hợp lệ: bảo toàn file trên đĩa, KHÔNG ghi gì.
    this.degraded = true;
    this.data = DashboardStore.empty(); // để render không crash, nhưng KHÔNG persist
    new Notice(
      "Pie Dashboard: data.json có vẻ hỏng và không có backup hợp lệ. KHÔNG ghi đè để bảo toàn — kiểm tra Pie Git rồi reload.",
      0
    );
  }

  private async persist(): Promise<void> {
    if (this.degraded) return; // phiên hỏng không backup hợp lệ: chặn mọi ghi đè
    if (!this.backedUpThisSession) await this.backupDataFileOnce();
    if (!this.isFileMode()) {
      await this.plugin.saveData(this.data);
      return;
    }
    // ADR-0008: dashboard là file — data.json chỉ giữ registry/settings, phần dashboard ghi ra note.
    await this.plugin.saveData({ ...this.data, dashboards: [] });
    await this.files?.flush(this.data);
  }

  /**
   * Bảo hiểm mất dữ liệu: copy nội dung data.json hiện có trên đĩa sang data.json.bak TRƯỚC lần
   * ghi đầu tiên của phiên (persist đầu sau load). Best-effort qua app.vault.adapter (mobile-safe,
   * không dùng Node fs/path). Lỗi bất kỳ (kể cả môi trường test không có app) chỉ log cảnh báo,
   * không chặn persist — cờ backedUpThisSession luôn set trước để không thử lại.
   */
  private async backupDataFileOnce(): Promise<void> {
    this.backedUpThisSession = true;
    try {
      const adapter = this.plugin.app.vault.adapter;
      const dir = `${this.plugin.app.vault.configDir}/plugins/${this.plugin.manifest.id}`;
      const dataPath = `${dir}/data.json`;
      if (!(await adapter.exists(dataPath))) return;
      const content = await adapter.read(dataPath);
      // (d) Chỉ ghi .bak khi nguồn hợp lệ (parse được + ≥1 dashboard) — đừng để rác/rỗng đè .bak tốt.
      if (!this.isValidBackupSource(content)) {
        console.warn("[PieDashboard] backup skip: source data.json invalid/empty");
        return;
      }
      await adapter.write(`${dir}/data.json.bak`, content);
    } catch (err) {
      console.warn("[PieDashboard] backup skip", err);
    }
  }

  getAll(): DashboardDef[] {
    return this.data.dashboards;
  }

  getActiveId(): string | null {
    return this.data.activeDashboardId;
  }

  getActive(): DashboardDef | null {
    return (
      this.data.dashboards.find((d) => d.id === this.data.activeDashboardId) ??
      this.data.dashboards[0] ??
      null
    );
  }

  async setActive(id: string): Promise<void> {
    this.data = { ...this.data, activeDashboardId: id };
    await this.persist();
  }

  static newId(): string {
    // Không dùng Date.now/Math.random ở nơi cần reproducible; ở đây id runtime là ổn.
    return "w" + Math.random().toString(36).slice(2, 9);
  }

  static newMetaId(prefix: string): string {
    return prefix + Math.random().toString(36).slice(2, 9);
  }

  static newDashboard(name: string): DashboardDef {
    return { id: "d" + Math.random().toString(36).slice(2, 9), name, widgets: [], locked: false, role: "editor" };
  }

  async addDashboard(name: string, widgets: WidgetInstance[] = []): Promise<DashboardDef> {
    const theme = this.getSettings().defaultTheme;
    const d: DashboardDef = { ...DashboardStore.newDashboard(name), widgets, ...(theme ? { theme: structuredClone(theme) } : {}) };
    this.data = {
      ...this.data,
      dashboards: [...this.data.dashboards, d],
      activeDashboardId: d.id,
    };
    await this.persist();
    return d;
  }

  async addDashboardFromTemplate(name: string, bundle: DashboardTemplateBundle): Promise<DashboardDef> {
    const collections = [...(this.data.collections || [])];
    for (const c of bundle.collections || []) {
      if (!collections.some((existing) => existing.id === c.id)) collections.push(c);
    }
    const views = [...(this.data.views || [])];
    for (const v of bundle.views || []) {
      if (!views.some((existing) => existing.id === v.id)) views.push(v);
    }
    const d: DashboardDef = {
      ...DashboardStore.newDashboard(name),
      widgets: bundle.widgets,
      theme: bundle.theme,
      cover: bundle.cover,
      ...knownEntityIds(bundle.entityIds, collections),
    };
    this.data = {
      ...this.data,
      collections,
      views,
      ...this.withImportedRelations(collections, bundle.relations),
      dashboards: [...this.data.dashboards, d],
      activeDashboardId: d.id,
    };
    await this.persist();
    return d;
  }

  async removeDashboard(dashboardId: string): Promise<boolean> {
    if (this.data.dashboards.length <= 1) return false;
    const dashboards = this.data.dashboards.filter((d) => d.id !== dashboardId);
    if (dashboards.length === this.data.dashboards.length) return false;
    this.editHistory.delete(dashboardId);
    const activeDashboardId =
      this.data.activeDashboardId === dashboardId
        ? dashboards[0]?.id || null
        : this.data.activeDashboardId;
    this.data = {
      ...this.data,
      dashboards,
      activeDashboardId,
    };
    await this.persist();
    return true;
  }

  async renameDashboard(dashboardId: string, name: string): Promise<boolean> {
    const trimmed = name.trim();
    if (!trimmed) return false;
    const exists = this.data.dashboards.some((d) => d.id === dashboardId);
    if (!exists) return false;
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, name: trimmed } : d)),
    };
    await this.persist();
    return true;
  }

  async duplicateDashboard(dashboardId: string, name?: string): Promise<DashboardDef | null> {
    const source = this.data.dashboards.find((d) => d.id === dashboardId);
    if (!source) return null;
    const duplicate: DashboardDef = {
      ...(JSON.parse(JSON.stringify(source)) as DashboardDef),
      ...DashboardStore.newDashboard(name?.trim() || `${source.name} Copy`),
      widgets: (source.widgets || []).map((widget) => ({
        ...widget,
        id: DashboardStore.newId(),
        config: { ...(widget.config || {}) },
      })),
      locked: false,
    };
    this.data = {
      ...this.data,
      dashboards: [...this.data.dashboards, duplicate],
      activeDashboardId: duplicate.id,
    };
    await this.persist();
    return duplicate;
  }

  async addCollection(def: CollectionDef): Promise<void> {
    const collections = [...(this.data.collections || [])];
    const idx = collections.findIndex((c) => c.id === def.id);
    if (idx >= 0) collections[idx] = def;
    else collections.push(def);
    this.data = { ...this.data, collections };
    await this.persist();
  }

  async addView(def: SavedViewDef): Promise<void> {
    const views = [...(this.data.views || [])];
    const idx = views.findIndex((v) => v.id === def.id);
    if (idx >= 0) views[idx] = def;
    else views.push(def);
    this.data = { ...this.data, views };
    await this.persist();
  }

  async updateDashboardMeta(
    dashboardId: string,
    patch: { name?: string; theme?: DashboardThemeConfig; cover?: DashboardCoverConfig; locked?: boolean; role?: "editor" | "viewer"; hideSidebar?: boolean; layout?: "data" | "search"; sidebarNav?: import("./widgets/sidebar-nav").NavGroupCfg[]; compare?: DashboardDef["compare"] }
  ): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId
          ? {
              ...d,
              name: patch.name ?? d.name,
              theme: patch.theme ?? d.theme,
              cover: patch.cover ?? d.cover,
              locked: patch.locked ?? d.locked,
              role: patch.role ?? d.role,
              hideSidebar: patch.hideSidebar ?? d.hideSidebar,
              layout: patch.layout ?? d.layout,
              sidebarNav: patch.sidebarNav ?? d.sidebarNav,
              compare: patch.compare ?? d.compare,
            }
          : d
      ),
    };
    await this.persist();
  }

  async setDashboardRole(dashboardId: string, role: "editor" | "viewer"): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, role } : d)),
    };
    await this.persist();
  }

  async setDashboardLocked(dashboardId: string, locked: boolean): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, locked } : d)),
    };
    await this.persist();
  }

  /** Ghim/bỏ ghim dashboard trong switcher (S1.2) — field optional, không cần migration. */
  async setDashboardPinned(dashboardId: string, pinned: boolean): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, pinned } : d)),
    };
    await this.persist();
  }

  private widgetReferences(): { collectionIds: Set<string>; viewIds: Set<string> } {
    const collectionIds = new Set<string>();
    const viewIds = new Set<string>();
    for (const dashboard of this.data.dashboards) {
      for (const widget of dashboard.widgets || []) {
        const cfg = widget.config || {};
        if (typeof cfg.collectionId === "string") collectionIds.add(cfg.collectionId);
        if (typeof cfg.viewId === "string") viewIds.add(cfg.viewId);
        // #63 — Entity chỉ tới qua `<id> › field` cũng đang được dùng.
        for (const r of configRelRefs(cfg)) collectionIds.add(r.entity);
      }
    }
    return { collectionIds, viewIds };
  }

  /** #63 (Q5) — Quan hệ giữa các Entity gói dùng; không có thì bỏ hẳn khoá (gói cũ giữ nguyên hình). */
  private bundleRelations(collections: CollectionDef[]): { relations?: RelationDef[] } {
    const rels = relationsWithin(this.getRelations(), new Set(collections.map((c) => c.id)));
    return rels.length ? { relations: rels } : {};
  }

  /** #63 (Q5) — nhập gói: Quan hệ của gói vào cạnh Quan hệ đang có (chỉ khi hai đầu là Entity có thật). */
  private withImportedRelations(collections: CollectionDef[], incoming: RelationDef[] | undefined): { relations?: RelationDef[] } {
    if (!incoming?.length) return {};
    const { relations, conflicts } = mergeRelationsReport(this.getRelations(), incoming, new Set(collections.map((c) => c.id)));
    const name = (id: string) => collections.find((c) => c.id === id)?.name ?? id;
    // Cặp Entity đã có Quan hệ khác trong vault: giữ cái đang có, nói rõ — widget gói dùng khoá khác có thể ra số khác.
    if (conflicts.length) new Notice(`Pie Dashboard: giữ Quan hệ đang có, bỏ ${conflicts.length} Quan hệ của gói trùng cặp nhưng khác cột khoá: ${conflicts.map((r) => `${name(r.fromEntity)} → ${name(r.toEntity)} qua ${r.fromField}`).join("; ")}.`, 12000);
    return { relations };
  }

  private referencedLayers(dashboard: Pick<DashboardDef, "widgets" | "entityIds">): { collections: CollectionDef[]; views: SavedViewDef[] } {
    const widgets = dashboard.widgets;
    const viewIds = new Set<string>();
    const collectionIds = new Set<string>();
    for (const widget of widgets) {
      const cfg = widget.config || {};
      if (typeof cfg.viewId === "string") viewIds.add(cfg.viewId);
      if (typeof cfg.collectionId === "string") collectionIds.add(cfg.collectionId);
    }
    const views = (this.data.views || []).filter((v) => {
      const keep = viewIds.has(v.id) || collectionIds.has(v.collectionId);
      if (keep) collectionIds.add(v.collectionId);
      return keep;
    });
    // #63 (Q5) — kèm Entity tới qua `<id> › field` và phía một của Quan hệ đi ra, để bundleRelations giữ được Quan hệ.
    const ids = dashboardEntityIds(dashboard, this.getRelations(), this.data.views || []);
    const collections = (this.data.collections || []).filter((c) => ids.has(c.id));
    return { collections, views };
  }

  /** "Cài dữ liệu mẫu" — điền `{{folder:key}}` trong Source của MỌI Entity, lưu và vẽ lại. Trả số Entity đã đổi. */
  async fillCollectionFolder(key: string, folder: string): Promise<number> {
    const before = this.data.collections || [];
    const collections = fillFolderPlaceholder(before, key, folder);
    const changed = collections.filter((c, i) => c !== before[i]).length;
    if (!changed) return 0;
    this.data = { ...this.data, collections };
    await this.persist();
    this.emitChange();
    return changed;
  }

  async renameCollection(collectionId: string, name: string): Promise<boolean> {
    const trimmed = name.trim();
    if (!trimmed) return false;
    this.data = {
      ...this.data,
      collections: (this.data.collections || []).map((collection) =>
        collection.id === collectionId ? { ...collection, name: trimmed } : collection
      ),
    };
    await this.persist();
    return true;
  }

  /**
   * S17.4b (AD-12 R2, AD-2 R…, AC4/AC7) — lưu override ngữ nghĩa field của Entity (`CollectionDef.schema`),
   * theo mẫu `renameCollection()` ở trên. `schema` truyền vào PHẢI là kết quả `setFieldOverrideAttr()`/
   * `setFamilyOverride()` (`data/entity-schema.ts`) — CHỈ chứa thuộc tính người dùng thật sự đổi, không
   * phải toàn bộ EntitySchema đã hoà (điểm dễ trượt #3 của story: lưu cả field chưa đụng tới sẽ đóng
   * băng chúng, kho cập nhật kiểu cột về sau sẽ không có tác dụng — trách nhiệm giữ đúng phạm vi này
   * thuộc về CALLER, `updateCollectionSchema()` chỉ ghi NGUYÊN VẸN những gì nhận được).
   *
   * `schema` ép kiểu sang `EntitySchema` — BIÊN DUY NHẤT trong toàn bộ codebase làm việc này. Lý do:
   * `CollectionDef.schema` khai kiểu `EntitySchema` (đầy đủ) từ S17.1, gate `verify:entity-schema`
   * khoá literal `schema?: EntitySchema` nên không đổi sang `PartialEntitySchema` ở story này được —
   * nhưng RUNTIME nó luôn được đọc lại như một override CÓ THỂ THIẾU thuộc tính (xem
   * `config-modal.ts` `ensureFieldTypes()`: đọc thẳng `collection.schema` làm tham số `override`
   * của `resolveEntitySchema()`, vốn nhận `PartialEntitySchema`). Entity CHƯA có `schema` (`undefined`,
   * AC7) vẫn cập nhật được — không cần trạng thái khởi tạo đặc biệt.
   */
  async updateCollectionSchema(collectionId: string, schema: PartialEntitySchema): Promise<boolean> {
    // S18.2 (AD-12 R16, điểm dễ trượt #3) — chặn chu trình giữa CalculatedField NGAY LÚC LƯU, đây
    // là chỗ DUY NHẤT ghi `CollectionDef.schema` (kể cả `.calculated`). Chặn ở render (lúc widget
    // đọc field tính toán) là QUÁ MUỘN: một chu trình lọt tới đó sẽ đệ quy vô hạn giữa các
    // CalculatedField và treo UI, thay vì báo lỗi ngay khi người dùng bấm lưu.
    // `schema.calculated` là TOÀN BỘ mảng calculated người dùng muốn lưu (không phải patch từng
    // phần tử — xem entity-schema.ts `mergeEntitySchema()`: "calculated" hoà nguyên khối, không
    // theo key như FieldSpec), nên kiểm ngay trên mảng này là đủ, không cần đọc lại schema cũ.
    if (schema.calculated && !detectCalculatedFieldCycles(schema.calculated).ok) return false;
    const idx = (this.data.collections || []).findIndex((c) => c.id === collectionId);
    if (idx < 0) return false;
    const collections = [...(this.data.collections || [])];
    collections[idx] = { ...collections[idx], schema };
    this.data = { ...this.data, collections };
    await this.persist();
    return true;
  }

  /**
   * S17.5 (AD-12 R5, sửa sau review) — lưu bản CHỤP schema kho công bố mới nhất
   * (`CollectionDef.publishedSnapshot`), theo mẫu `updateCollectionSchema()` ở trên. `snapshot`
   * THAY HẲN giá trị cũ (không gộp nông) — mỗi lần chụp lại là một bức ảnh MỚI, không phải bản vá.
   *
   * CALLER (EditEntitySchemaModal) BẮT BUỘC đã so `published` mới với snapshot CŨ
   * (`diffAgainstSnapshot()`, `data/schema-drift.ts`) TRƯỚC KHI gọi hàm này — gọi trước khi so sẽ
   * làm snapshot cũ/mới giống hệt nhau, lệch không bao giờ báo được (điểm dễ trượt của bản sửa).
   */
  async updatePublishedSnapshot(collectionId: string, snapshot: PartialEntitySchema): Promise<boolean> {
    const idx = (this.data.collections || []).findIndex((c) => c.id === collectionId);
    if (idx < 0) return false;
    const collections = [...(this.data.collections || [])];
    collections[idx] = { ...collections[idx], publishedSnapshot: snapshot };
    this.data = { ...this.data, collections };
    await this.persist();
    return true;
  }

  async renameView(viewId: string, name: string): Promise<boolean> {
    const trimmed = name.trim();
    if (!trimmed) return false;
    this.data = {
      ...this.data,
      views: (this.data.views || []).map((view) => (view.id === viewId ? { ...view, name: trimmed } : view)),
    };
    await this.persist();
    return true;
  }

  /**
   * S22.1 (AC3) — sửa CÁCH HIỂN THỊ của một View đã có: merge `patch` vào `SavedViewDef.config`
   * hiện có (giữ nguyên field patch không đụng tới, KHÔNG ghi đè cả object — mẫu giống
   * `updateCollectionSchema`/`updatePublishedSnapshot` ở trên). `patch.query` chỉ thay khi PATCH
   * thật sự mang khoá "query" (kể cả giá trị `undefined` — nghĩa là "xoá sắp xếp/giới hạn"); thiếu
   * khoá này thì query cũ giữ nguyên.
   *
   * AC4 — `collectionId` của View CỐ ĐỊNH: `patch` không có field này (ép kiểu chặn ở biên gọi),
   * và hàm CỐ Ý không đọc/spread `patch.collectionId` dù nó có lỡ lọt qua runtime — View thuộc
   * Entity nào là bất biến, đổi collectionId của View đang có = một View khác, mọi widget trỏ nó
   * sẽ đọc sai nguồn.
   */
  async updateViewConfig(
    viewId: string,
    patch: { config?: Partial<CollectionViewConfig>; query?: CollectionQuery }
  ): Promise<boolean> {
    const idx = (this.data.views || []).findIndex((v) => v.id === viewId);
    if (idx < 0) return false;
    const views = [...(this.data.views || [])];
    const current = views[idx];
    const nextConfig = patch.config ? { ...current.config, ...patch.config } : current.config;
    const nextQuery = "query" in patch ? patch.query : current.query;
    views[idx] = { ...current, config: nextConfig, query: nextQuery };
    this.data = { ...this.data, views };
    await this.persist();
    return true;
  }

  async removeView(viewId: string): Promise<{ ok: boolean; reason?: string }> {
    const { viewIds } = this.widgetReferences();
    if (viewIds.has(viewId)) return { ok: false, reason: "View đang được widget sử dụng" };
    const next = (this.data.views || []).filter((view) => view.id !== viewId);
    if (next.length === (this.data.views || []).length) return { ok: false, reason: "Không tìm thấy view" };
    this.data = { ...this.data, views: next };
    await this.persist();
    return { ok: true };
  }

  getRelations(): RelationDef[] {
    return this.data.relations ?? [];
  }

  /** #63 — thêm Quan hệ; tối đa một Quan hệ giữa một cặp Entity, hai phía phải là Entity có thật. */
  async addRelation(rel: RelationDef): Promise<{ ok: boolean; reason?: string }> {
    const rels = this.getRelations();
    if (rel.fromEntity === rel.toEntity) return { ok: false, reason: "Hai phía của Quan hệ phải là hai Entity khác nhau" };
    if (![rel.fromEntity, rel.toEntity].every((id) => this.getCollection(id))) return { ok: false, reason: "Không tìm thấy entity" };
    if (pairTaken(rels, rel)) return { ok: false, reason: "Hai Entity này đã có Quan hệ" };
    this.data = { ...this.data, relations: [...rels, { ...rel }] };
    await this.persist();
    this.emitChange();
    return { ok: true };
  }

  async removeRelation(relationId: string): Promise<RelationDef | undefined> {
    const rels = this.getRelations();
    const hit = rels.find((r) => r.id === relationId);
    if (!hit) return undefined;
    this.data = { ...this.data, relations: rels.filter((r) => r.id !== relationId) };
    await this.persist();
    this.emitChange();
    return hit;
  }

  /** #63 — Hoàn tác "Đã xoá Entity … và N Quan hệ": đưa Entity và Quan hệ của nó trở lại. */
  async restoreCollection(def: CollectionDef, relations: RelationDef[], detachedFrom: string[] = []): Promise<void> {
    const collections = this.data.collections || [];
    const rels = this.getRelations();
    this.data = {
      ...this.data,
      // #72 — gắn lại vào đúng các Dashboard đã có nó trước khi xoá.
      dashboards: this.data.dashboards.map((d) => (detachedFrom.includes(d.id) ? attachEntity(d, def.id) : d)),
      collections: collections.some((c) => c.id === def.id) ? collections : [...collections, def],
      // Bỏ Quan hệ có đầu kia đã mất, hoặc cặp đã có Quan hệ khác trong lúc chờ Hoàn tác (luật một cặp một Quan hệ).
      relations: relations.reduce((acc, r) => {
        const ends = [r.fromEntity, r.toEntity].every((id) => id === def.id || collections.some((c) => c.id === id));
        return ends && !acc.some((x) => x.id === r.id) && !pairTaken(acc, r) ? [...acc, r] : acc;
      }, rels),
    };
    await this.persist();
    this.emitChange();
  }

  /** #63 (màn 10) — sửa Quan hệ tại chỗ (đổi Entity/cột khoá); vẫn giữ luật một cặp một Quan hệ. */
  async updateRelation(rel: RelationDef): Promise<{ ok: boolean; reason?: string }> {
    const others = this.getRelations().filter((r) => r.id !== rel.id);
    if (rel.fromEntity === rel.toEntity) return { ok: false, reason: "Hai phía của Quan hệ phải là hai Entity khác nhau" };
    if (![rel.fromEntity, rel.toEntity].every((id) => this.getCollection(id))) return { ok: false, reason: "Không tìm thấy entity" };
    if (pairTaken(others, rel)) return { ok: false, reason: "Hai Entity này đã có Quan hệ" };
    this.data = { ...this.data, relations: this.getRelations().map((r) => (r.id === rel.id ? { ...rel } : r)) };
    await this.persist();
    this.emitChange();
    return { ok: true };
  }

  /** #63 màn 10 — bố cục Mô hình dữ liệu (tab dưới). */
  getModelLayouts(): ModelLayout[] {
    return this.data.modelLayouts ?? [];
  }

  /** Thêm hoặc ghi đè (theo id) một bố cục: tạo tab, đổi tập Entity, thả thẻ sau khi kéo. */
  async saveModelLayout(layout: ModelLayout): Promise<void> {
    const list = this.getModelLayouts();
    const next = list.some((l) => l.id === layout.id) ? list.map((l) => (l.id === layout.id ? layout : l)) : [...list, layout];
    this.data = { ...this.data, modelLayouts: next };
    await this.persist();
  }

  /** Xoá bố cục có tên; "Tất cả Entity" luôn còn. */
  async removeModelLayout(id: string): Promise<void> {
    if (id === ALL_LAYOUT_ID) return;
    this.data = { ...this.data, modelLayouts: this.getModelLayouts().filter((l) => l.id !== id) };
    await this.persist();
  }

  /** #63 (Q15) — Quan hệ, widget, trường tính toán hỏng khi xoá Entity này. */
  deleteImpact(collectionId: string): DeleteImpact {
    return entityDeleteImpact(this.data, collectionId);
  }

  /** #63 — widget dùng Field qua Quan hệ này (`<id> › field`), để đếm khi xoá Quan hệ. */
  widgetsUsingRelation(rel: RelationDef): WidgetInstance[] {
    return widgetsUsingRelation(this.data.dashboards, rel, this.getRelations());
  }

  /** Quan hệ sẽ mất khi xoá Entity này (để hỏi xác nhận, Q15). */
  relationsOfCollection(collectionId: string): RelationDef[] {
    return relationsOf(this.getRelations(), collectionId);
  }

  /** #72 — gắn Entity có thật vào Dashboard (idempotent). false = không có Dashboard/Entity đó. */
  async attachEntity(dashboardId: string, entityId: string): Promise<boolean> {
    if (!this.getCollection(entityId) || !this.data.dashboards.some((d) => d.id === dashboardId)) return false;
    const dashboards = this.data.dashboards.map((d) => (d.id === dashboardId ? attachEntity(d, entityId) : d));
    if (dashboards.every((d, i) => d === this.data.dashboards[i])) return true;
    this.data = { ...this.data, dashboards };
    await this.persist();
    this.emitChange();
    return true;
  }

  /** #72 (Q4) — gỡ Entity khỏi Dashboard, KHÔNG xoá Entity. Còn widget của Dashboard dùng nó → chặn, trả các widget đó. */
  async detachEntity(dashboardId: string, entityId: string): Promise<{ ok: boolean; widgets: WidgetInstance[] }> {
    const dash = this.data.dashboards.find((d) => d.id === dashboardId);
    if (!dash) return { ok: false, widgets: [] };
    const res = detachEntity(dash, entityId, this.data.views || []);
    if (!res.ok) return { ok: false, widgets: res.widgets };
    if (res.dashboard !== dash) {
      this.data = { ...this.data, dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? res.dashboard : d)) };
      await this.persist();
      this.emitChange();
    }
    return { ok: true, widgets: [] };
  }

  /** `force` (#63 Q15) — người dùng đã xác nhận danh sách widget/View sẽ hỏng: xoá dù đang dùng; widget hiện khối lỗi, View giữ lại để Hoàn tác. */
  async removeCollection(collectionId: string, opts: { force?: boolean } = {}): Promise<{ ok: boolean; reason?: string; removed?: CollectionDef; removedRelations?: RelationDef[]; detachedFrom?: string[] }> {
    const { collectionIds } = this.widgetReferences();
    if (!opts.force && collectionIds.has(collectionId)) return { ok: false, reason: "Entity đang được widget sử dụng" };
    if (!opts.force && (this.data.views || []).some((view) => view.collectionId === collectionId)) {
      return { ok: false, reason: "Entity còn Saved View đang dùng" };
    }
    const next = (this.data.collections || []).filter((collection) => collection.id !== collectionId);
    if (next.length === (this.data.collections || []).length) return { ok: false, reason: "Không tìm thấy entity" };
    // #63 — Quan hệ dính tới Entity bị xoá cùng, và trả về để Hoàn tác (không bỏ âm thầm).
    const removed = (this.data.collections || []).find((c) => c.id === collectionId);
    const removedRelations = this.relationsOfCollection(collectionId);
    // #72 — Entity đã xoá rời mọi Dashboard đã gắn nó; trả các Dashboard đó để Hoàn tác gắn lại.
    const detachedFrom = this.data.dashboards.filter((d) => attachedIds(d).includes(collectionId)).map((d) => d.id);
    const dashboards = this.data.dashboards.map((d) => (detachedFrom.includes(d.id) ? { ...d, entityIds: attachedIds(d).filter((id) => id !== collectionId) } : d));
    this.data = { ...this.data, collections: next, dashboards, relations: this.getRelations().filter((r) => !removedRelations.includes(r)) };
    await this.persist();
    return { ok: true, removed, removedRelations, detachedFrom };
  }

  async saveActiveAsTemplate(name: string, desc?: string): Promise<SavedDashboardTemplate | null> {
    const active = this.getActive();
    if (!active) return null;
    const { collections, views } = this.referencedLayers(active);
    const template: SavedDashboardTemplate = {
      id: DashboardStore.newMetaId("tpl_"),
      name,
      desc,
      icon: "layout-template",
      category: "Custom",
      themeId: active.theme?.id,
      bundle: {
        widgets: active.widgets.map((w) => ({ ...w, config: { ...(w.config || {}) } })),
        collections,
        views,
        ...this.bundleRelations(collections),
        ...(active.entityIds ? { entityIds: [...active.entityIds] } : {}),
        theme: active.theme,
        cover: active.cover,
        sampleMode: "hybrid",
      },
    };
    this.data = {
      ...this.data,
      customTemplates: [...(this.data.customTemplates || []), template],
    };
    await this.persist();
    return template;
  }

  /**
   * S15.4 (AD-5) — CHỦ DUY NHẤT lọc template nhập vào: `template` là JSON không đáng tin (dán tay/
   * import file) → luôn đi qua sanitizeSavedDashboardTemplate (whitelist field mọi tầng, chặn
   * prototype pollution, loại widget type lạ) TRƯỚC khi merge vào data.json. Cấm validate lẻ ở
   * tầng khác (UI modal) — mọi đường import phải đi qua đây.
   */
  async importTemplate(template: unknown): Promise<void> {
    const clean = sanitizeSavedDashboardTemplate(template, this.validWidgetTypes);
    // #48 — template nhập (có thể còn nguồn phẳng) đi qua chuỗi migration như template đã lưu.
    const sanitized = migrateImportPart(importVersion(template), { customTemplates: [clean] }).customTemplates?.[0] ?? clean;
    const customTemplates = [...(this.data.customTemplates || [])];
    const id = sanitized.id || DashboardStore.newMetaId("tpl_");
    const normalized: SavedDashboardTemplate = {
      ...sanitized,
      id,
      category: sanitized.category || "Custom",
      icon: sanitized.icon || "layout-template",
    };
    const idx = customTemplates.findIndex((t) => t.id === id);
    if (idx >= 0) customTemplates[idx] = normalized;
    else customTemplates.push(normalized);
    this.data = { ...this.data, customTemplates };
    await this.persist();
  }

  exportActiveDashboardBundle(): SavedDashboardTemplate | null {
    const active = this.getActive();
    if (!active) return null;
    const { collections, views } = this.referencedLayers(active);
    return {
      id: DashboardStore.newMetaId("tpl_"),
      name: active.name,
      desc: "Exported dashboard template",
      icon: "layout-template",
      category: "Custom",
      themeId: active.theme?.id,
      bundle: {
        widgets: active.widgets.map((w) => ({ ...w, config: { ...(w.config || {}) } })),
        collections,
        views,
        ...this.bundleRelations(collections),
        ...(active.entityIds ? { entityIds: [...active.entityIds] } : {}),
        theme: active.theme,
        cover: active.cover,
        sampleMode: "hybrid",
      },
    };
  }

  exportActiveDashboard(): SavedDashboardBundle | null {
    const active = this.getActive();
    if (!active) return null;
    const { collections, views } = this.referencedLayers(active);
    return {
      id: DashboardStore.newMetaId("dash_"),
      name: active.name,
      dashboard: JSON.parse(JSON.stringify(active)) as DashboardDef,
      collections,
      views,
      ...this.bundleRelations(collections),
    };
  }

  /**
   * S15.4 (AD-5) — CHỦ DUY NHẤT lọc dashboard nhập vào: `raw` là JSON không đáng tin, luôn đi qua
   * sanitizeImportDashboardInput TRƯỚC khi merge (cùng bộ lọc với importTemplate — không có bản
   * sao logic thứ hai). Rác không phân giải được (null/thiếu widgets hợp lệ) → coi như dashboard
   * rỗng tên "Imported dashboard", KHÔNG ném.
   */
  /** Toàn bộ dữ liệu plugin để sao lưu (bỏ secrets). */
  exportBackup(): DashboardBackup {
    return buildBackup(this.data);
  }

  /** Nhập bản sao lưu: chỉ thêm dashboard chưa có, trả về số dashboard đã thêm. */
  async restoreBackup(raw: unknown): Promise<number> {
    const backup = parseBackup(raw);
    // #48 — bản sao lưu cũ chạy migration theo version của chính nó, rồi nhập như bản hiện tại.
    const migrated = migrateImportPart(importVersion(backup.data), { dashboards: backup.data.dashboards, collections: backup.data.collections ?? [], views: backup.data.views ?? [] });
    const bundles = missingBundles({ ...backup, data: { ...backup.data, dashboards: migrated.dashboards, collections: migrated.collections ?? [], views: migrated.views ?? [] } }, this.data.dashboards);
    for (const b of bundles) await this.importDashboard({ ...b, version: DATA_VERSION });
    return bundles.length;
  }

  async importDashboard(raw: unknown): Promise<DashboardDef> {
    const sanitized = sanitizeImportDashboardInput(raw, this.validWidgetTypes);
    const bundleOrDashboard: SavedDashboardBundle | DashboardDef =
      sanitized ?? { id: "", name: "Imported dashboard", widgets: [] };
    const rawDashboard = "dashboard" in bundleOrDashboard ? bundleOrDashboard.dashboard : bundleOrDashboard;
    // #48 — gói nhập chạy migration riêng (Entity của gói, không đụng registry đang có); thiếu version = 16.
    const m = migrateImportPart(importVersion(raw), {
      dashboards: [rawDashboard],
      collections: "dashboard" in bundleOrDashboard ? bundleOrDashboard.collections || [] : [],
      views: "dashboard" in bundleOrDashboard ? bundleOrDashboard.views || [] : [],
    });
    const dashboard: DashboardDef = m.dashboards[0] ?? rawDashboard;
    const importedCollections = m.collections ?? [];
    const importedViews = m.views ?? [];
    const collections = [...(this.data.collections || [])];
    importedCollections.forEach((collection) => {
      if (!collections.some((existing) => existing.id === collection.id)) collections.push(collection);
    });
    const views = [...(this.data.views || [])];
    importedViews.forEach((view) => {
      if (!views.some((existing) => existing.id === view.id)) views.push(view);
    });
    const { entityIds: _ids, ...rest } = dashboard;
    const imported: DashboardDef = {
      ...rest,
      ...knownEntityIds(dashboard.entityIds, collections),
      id: DashboardStore.newDashboard(dashboard.name || "Imported dashboard").id,
      locked: !!dashboard.locked,
      widgets: Array.isArray(dashboard.widgets)
        ? dashboard.widgets.map((widget) => ({
            ...widget,
            id: DashboardStore.newId(),
            config: { ...(widget.config || {}) },
          }))
        : [],
    };
    this.data = {
      ...this.data,
      collections,
      views,
      ...this.withImportedRelations(collections, "dashboard" in bundleOrDashboard ? bundleOrDashboard.relations : undefined),
      dashboards: [...this.data.dashboards, imported],
      activeDashboardId: imported.id,
    };
    await this.persist();
    return imported;
  }

  /** Ghi đè toàn bộ widget của dashboard đang active (gọi sau khi kéo-thả). */
  async saveWidgets(dashboardId: string, widgets: WidgetInstance[]): Promise<void> {
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId ? { ...d, widgets } : d
      ),
    };
    await this.persist();
  }

  async addWidget(dashboardId: string, widget: WidgetInstance): Promise<void> {
    this.checkpointWidgets(dashboardId);
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId ? { ...d, widgets: [...d.widgets, widget] } : d
      ),
    };
    await this.persist();
  }

  /** `type` tuỳ chọn — S10.4: đổi loại biểu đồ tại chỗ, GIỮ NGUYÊN `config` (kể cả dataSpec). */
  async updateWidgetConfig(
    dashboardId: string,
    widgetId: string,
    config: Record<string, unknown>,
    type?: string
  ): Promise<void> {
    this.checkpointWidgets(dashboardId);
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId
          ? {
              ...d,
              widgets: d.widgets.map((w) => (w.id === widgetId ? { ...w, config, ...(type ? { type } : {}) } : w)),
            }
          : d
      ),
    };
    await this.persist();
  }

  async removeWidget(dashboardId: string, widgetId: string): Promise<void> {
    this.checkpointWidgets(dashboardId);
    this.data = {
      ...this.data,
      dashboards: this.data.dashboards.map((d) =>
        d.id === dashboardId
          ? { ...d, widgets: d.widgets.filter((w) => w.id !== widgetId) }
          : d
      ),
    };
    await this.persist();
  }

  /**
   * #67 — bật/tắt phiên Undo/redo của dashboard theo Edit mode. Bật lại phiên đang có thì giữ lịch sử
   * (renderAll gọi nhiều lần trong Edit); tắt = xoá ngăn xếp.
   */
  setEditHistory(dashboardId: string, on: boolean): void {
    if (!on) this.editHistory.delete(dashboardId);
    else if (!this.editHistory.has(dashboardId)) this.editHistory.set(dashboardId, emptyHistory());
  }

  /**
   * #67 — chụp danh sách widget hiện tại thành một bước (chỉ khi dashboard đang có phiên sửa).
   * add/remove/updateWidgetConfig tự gọi; kéo/đổi cỡ thì view gọi lúc BẮT ĐẦU kéo, nên lưu bố cục
   * (saveWidgets) không thành bước riêng — xoá widget rồi lưới tự dồn vẫn chỉ là một bước Undo.
   */
  checkpointWidgets(dashboardId: string): void {
    const h = this.editHistory.get(dashboardId);
    const dash = this.data.dashboards.find((d) => d.id === dashboardId);
    if (h && dash) this.editHistory.set(dashboardId, recordStep(h, dash.widgets));
  }

  /** #67 — Undo một bước sửa; false = không còn bước (hoặc không ở Edit). Chỉ đổi widget, không đụng Entity/Quan hệ. */
  async undoWidgets(dashboardId: string): Promise<boolean> {
    return this.moveHistory(dashboardId, undoStep);
  }

  /** #67 — Redo một bước vừa Undo. */
  async redoWidgets(dashboardId: string): Promise<boolean> {
    return this.moveHistory(dashboardId, redoStep);
  }

  private async moveHistory(
    dashboardId: string,
    step: (h: EditHistory<WidgetInstance[]>, cur: WidgetInstance[]) => { history: EditHistory<WidgetInstance[]>; state: WidgetInstance[] } | null
  ): Promise<boolean> {
    const h = this.editHistory.get(dashboardId);
    const dash = this.data.dashboards.find((d) => d.id === dashboardId);
    const move = h && dash ? step(h, dash.widgets) : null;
    if (!move) return false;
    this.editHistory.set(dashboardId, move.history);
    // Ghi qua đúng đường saveWidgets (không chụp bước) → persist/file sync như mọi thao tác sửa.
    await this.saveWidgets(dashboardId, move.state);
    return true;
  }
}
