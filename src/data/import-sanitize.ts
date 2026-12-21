// S15.4 (AD-5) — Bộ lọc DUY NHẤT cho template/dashboard NHẬP VÀO, sống ở biên store.
// File này KHÔNG import "obsidian" — test được thẳng trong Node, không cần esbuild stub
// (xem scripts/verify-import-sanitize.mjs).
//
// Nguyên tắc: đầu vào là `unknown` (JSON người dùng dán, không đáng tin). Với MỌI tầng có
// hợp đồng kiểu rõ ràng (template / dashboard / widget / collection / view) ta dựng lại
// object MỚI bằng cách đọc TỪNG field đã biết — không bao giờ spread nguyên `raw` — nên
// field lạ tự động bị loại và "__proto__"/"constructor"/"prototype" không bao giờ được
// dùng làm key khi dựng object mới (loại prototype pollution tận gốc, không cần lọc riêng).
// Với phần tự do (widget.config, collection.source, view.query/config) — nội dung vốn khác
// nhau theo từng loại — ta chỉ dọn sâu 3 key nguy hiểm trên, giữ nguyên phần còn lại.

import { readCompare } from "./compare-period";
import { safeFontName } from "./font-name";
import { bgStyle, type DashboardBackground } from "./dashboard-bg";
import { contentMaxWidth } from "./content-width";
import {
  CollectionDef,
  DashboardCoverConfig,
  DashboardDef,
  DashboardTemplateBundle,
  DashboardTemplateCategory,
  DashboardThemeConfig,
  DashboardThemeId,
  EntitySchema,
  SavedDashboardBundle,
  SavedDashboardTemplate,
  SavedViewDef,
  WidgetInstance,
} from "../types";
import { CollectionQuery, CollectionViewConfig, DataSourceDef } from "./source-types";
import type { PartialEntitySchema } from "./entity-schema";
import { sanitizeLabelColors } from "./label-colors";
import { sanitizeRelations } from "./relation-model";

/** 3 tên key có thể gây prototype pollution nếu bị copy làm key khi dựng object mới. */
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function toStringSafe(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function toFiniteNumber(v: unknown, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Dọn sâu một giá trị JSON tuỳ ý: loại __proto__/constructor/prototype ở MỌI tầng lồng nhau,
 * giữ nguyên các key khác nguyên trạng. Dùng cho phần cấu hình tự do (config/source/query)
 * mà ta không whitelist field-by-field (khác nhau theo từng loại widget/nguồn).
 */
/**
 * Trần độ sâu. Config widget thật sâu nhất trong repo chưa tới 10 tầng; 64 là dư thoải mái.
 * KHÔNG có trần thì JSON lồng ~20.000 tầng làm đệ quy tràn stack (`RangeError`) ⇒ import chết —
 * người dán một file rác là treo được giao diện. Cắt còn giữ được phần nông; ném thì mất tất.
 */
const MAX_DEPTH = 64;

function deepStripDangerousKeys(value: unknown, depth = 0): unknown {
  // Quá sâu → bỏ nhánh này, KHÔNG ném. Dữ liệu thật không bao giờ chạm tới đây.
  if (depth > MAX_DEPTH) return undefined;
  if (Array.isArray(value)) return value.map((v) => deepStripDangerousKeys(v, depth + 1));
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      out[key] = deepStripDangerousKeys(value[key], depth + 1);
    }
    return out;
  }
  return value;
}

/* ================= Tầng widget ================= */

/**
 * `widget.type` phải nằm trong `validTypes` (registry đang chạy) mới được giữ — không thì
 * LOẠI RIÊNG widget này (không loại cả template/dashboard). `validTypes` undefined = chưa
 * cấu hình (store chưa gọi setValidWidgetTypes) → không lọc theo type, chỉ lọc field lạ/toạ độ
 * (back-compat cho các chỗ gọi store.importTemplate/importDashboard chưa nối registry).
 */
function sanitizeWidget(raw: unknown, validTypes?: Set<string>): WidgetInstance | null {
  if (!isPlainObject(raw)) return null;
  const type = toStringSafe(raw.type);
  if (!type) return null;
  if (validTypes && !validTypes.has(type)) return null;
  return {
    id: toStringSafe(raw.id),
    type,
    x: toFiniteNumber(raw.x, 0),
    y: toFiniteNumber(raw.y, 0),
    w: toFiniteNumber(raw.w, 1),
    h: toFiniteNumber(raw.h, 1),
    config: isPlainObject(raw.config) ? (deepStripDangerousKeys(raw.config) as Record<string, unknown>) : {},
  };
}

function sanitizeWidgets(raw: unknown, validTypes?: Set<string>): WidgetInstance[] {
  if (!Array.isArray(raw)) return [];
  const out = raw.map((w) => sanitizeWidget(w, validTypes)).filter((w): w is WidgetInstance => w !== null);
  // id rỗng/trùng → cấp id mới. gridstack khoá widget theo id: để nguyên thì nhiều widget chồng lên
  // một ô và cả dashboard chỉ hiện widget cuối — đúng loại "sai lặng lẽ" mà file do agent ghi hay dính.
  const seen = new Set<string>();
  return out.map((w) => {
    if (w.id && !seen.has(w.id)) {
      seen.add(w.id);
      return w;
    }
    let id: string;
    do {
      id = "w" + Math.random().toString(36).slice(2, 9);
    } while (seen.has(id));
    seen.add(id);
    return { ...w, id };
  });
}

/* ================= Tầng collection / view ================= */

function sanitizeCollection(raw: unknown): CollectionDef | null {
  if (!isPlainObject(raw)) return null;
  const id = toStringSafe(raw.id);
  if (!id) return null;
  const out: CollectionDef = {
    id,
    name: toStringSafe(raw.name),
    source: isPlainObject(raw.source)
      ? (deepStripDangerousKeys(raw.source) as DataSourceDef)
      : { kind: "folder", path: "" },
  };
  if (typeof raw.entityType === "string") out.entityType = raw.entityType;
  // ADR-0008 — file dashboard tự chứa Entity: rơi schema/snapshot là mất khai báo field của người dùng.
  if (isPlainObject(raw.schema)) out.schema = deepStripDangerousKeys(raw.schema) as PartialEntitySchema;
  if (isPlainObject(raw.publishedSnapshot)) {
    out.publishedSnapshot = deepStripDangerousKeys(raw.publishedSnapshot) as PartialEntitySchema;
  }
  return out;
}

function sanitizeView(raw: unknown): SavedViewDef | null {
  if (!isPlainObject(raw)) return null;
  const id = toStringSafe(raw.id);
  const collectionId = toStringSafe(raw.collectionId);
  if (!id || !collectionId) return null;
  const out: SavedViewDef = {
    id,
    collectionId,
    name: toStringSafe(raw.name),
    config: isPlainObject(raw.config)
      ? (deepStripDangerousKeys(raw.config) as CollectionViewConfig)
      : { view: "list" },
  };
  if (raw.query !== undefined) out.query = deepStripDangerousKeys(raw.query) as CollectionQuery;
  // S30 — giữ chủ sở hữu View qua export/import, không thì mất dashboardId.
  if (typeof raw.dashboardId === "string") out.dashboardId = raw.dashboardId;
  return out;
}

/* ================= Tầng theme / cover (lồng trong dashboard) ================= */

const THEME_MODES = new Set(["light", "dark", "auto", "system"]);
const THEME_RADIUS = new Set(["soft", "sharp", "round"]);
const THEME_DENSITY = new Set(["cozy", "compact", "spacious"]);
const THEME_FONT = new Set(["system", "serif", "mono"]);
const THEME_CARD_STYLE = new Set(["solid", "outlined", "glass", "flat"]);

function sanitizeTheme(raw: unknown): DashboardThemeConfig | undefined {
  if (!isPlainObject(raw)) return undefined;
  const id = toStringSafe(raw.id);
  if (!id) return undefined;
  return {
    id: id as DashboardThemeId,
    label: toStringSafe(raw.label),
    mode: THEME_MODES.has(String(raw.mode)) ? (raw.mode as DashboardThemeConfig["mode"]) : "auto",
    accent: toStringSafe(raw.accent),
    surface: toStringSafe(raw.surface),
    radius: THEME_RADIUS.has(String(raw.radius)) ? (raw.radius as DashboardThemeConfig["radius"]) : "soft",
    density: THEME_DENSITY.has(String(raw.density)) ? (raw.density as DashboardThemeConfig["density"]) : "cozy",
    font: THEME_FONT.has(String(raw.font)) ? (raw.font as DashboardThemeConfig["font"]) : "system",
    cardStyle: THEME_CARD_STYLE.has(String(raw.cardStyle))
      ? (raw.cardStyle as DashboardThemeConfig["cardStyle"])
      : "solid",
    ...(raw.headCase === "upper" || raw.headCase === "normal" ? { headCase: raw.headCase } : {}),
    ...(safeFontName(raw.headFont) ? { headFont: safeFontName(raw.headFont) } : {}),
    ...(safeFontName(raw.bodyFont) ? { bodyFont: safeFontName(raw.bodyFont) } : {}),
    ...(bgStyle(raw.background as DashboardBackground | undefined) ? { background: bgStyle(raw.background as DashboardBackground | undefined)! } : {}),
    ...(contentMaxWidth(raw.contentWidth) ? { contentWidth: contentMaxWidth(raw.contentWidth)! } : {}),
  };
}

const COVER_KINDS = new Set(["gradient", "image", "url", "none"]);

function sanitizeCover(raw: unknown): DashboardCoverConfig | undefined {
  if (!isPlainObject(raw)) return undefined;
  const kind = COVER_KINDS.has(String(raw.kind)) ? (raw.kind as DashboardCoverConfig["kind"]) : undefined;
  if (!kind) return undefined;
  const out: DashboardCoverConfig = { kind };
  if (typeof raw.src === "string") out.src = raw.src;
  if (typeof raw.avatar === "string") out.avatar = raw.avatar;
  if (typeof raw.position === "string") out.position = raw.position;
  if (typeof raw.height === "number" && Number.isFinite(raw.height)) out.height = raw.height;
  return out;
}

/** #72 — danh sách id Entity gắn vào Dashboard: chuỗi khác rỗng, bỏ trùng; không phải mảng → undefined. */
function sanitizeEntityIds(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return [...new Set(raw.filter((id): id is string => typeof id === "string" && !!id && !DANGEROUS_KEYS.has(id)))];
}

/* ================= Tầng bundle / dashboard / template (export) ================= */

/** Lọc `DashboardTemplateBundle` (dùng bởi importTemplate). */
export function sanitizeTemplateBundle(
  raw: unknown,
  validWidgetTypes?: Iterable<string>
): DashboardTemplateBundle {
  const validTypes = validWidgetTypes ? new Set(validWidgetTypes) : undefined;
  if (!isPlainObject(raw)) return { widgets: [] };
  const out: DashboardTemplateBundle = { widgets: sanitizeWidgets(raw.widgets, validTypes) };
  if (Array.isArray(raw.collections)) {
    out.collections = raw.collections.map(sanitizeCollection).filter((c): c is CollectionDef => c !== null);
  }
  if (Array.isArray(raw.views)) {
    out.views = raw.views.map(sanitizeView).filter((v): v is SavedViewDef => v !== null);
  }
  const relations = sanitizeRelations(raw.relations);
  if (relations.length) out.relations = relations;
  const theme = sanitizeTheme(raw.theme);
  if (theme) out.theme = theme;
  const cover = sanitizeCover(raw.cover);
  if (cover) out.cover = cover;
  if (raw.sampleMode === "hybrid" || raw.sampleMode === "live" || raw.sampleMode === "sample") {
    out.sampleMode = raw.sampleMode;
  }
  const entityIds = sanitizeEntityIds(raw.entityIds);
  if (entityIds) out.entityIds = entityIds;
  return out;
}

const TEMPLATE_CATEGORIES = new Set<DashboardTemplateCategory>(["Personal", "Business", "Custom"]);

/** Lọc `SavedDashboardTemplate` nguyên khối — CHỦ DUY NHẤT cho `store.importTemplate`. */
export function sanitizeSavedDashboardTemplate(
  raw: unknown,
  validWidgetTypes?: Iterable<string>
): SavedDashboardTemplate {
  if (!isPlainObject(raw)) {
    return { id: "", name: "", category: "Custom", bundle: { widgets: [] } };
  }
  const category = TEMPLATE_CATEGORIES.has(raw.category as DashboardTemplateCategory)
    ? (raw.category as DashboardTemplateCategory)
    : "Custom";
  const out: SavedDashboardTemplate = {
    id: toStringSafe(raw.id),
    name: toStringSafe(raw.name),
    category,
    bundle: sanitizeTemplateBundle(raw.bundle, validWidgetTypes),
  };
  if (typeof raw.desc === "string") out.desc = raw.desc;
  if (typeof raw.icon === "string") out.icon = raw.icon;
  if (typeof raw.themeId === "string") out.themeId = raw.themeId as DashboardThemeId;
  return out;
}

/** Lọc `DashboardDef` nguyên khối (phần "dashboard" của SavedDashboardBundle, hoặc dạng cũ trần). */
function sanitizeDashboardDef(raw: unknown, validTypes?: Set<string>): DashboardDef | null {
  if (!isPlainObject(raw)) return null;
  const out: DashboardDef = {
    id: toStringSafe(raw.id),
    name: toStringSafe(raw.name),
    widgets: sanitizeWidgets(raw.widgets, validTypes),
  };
  const theme = sanitizeTheme(raw.theme);
  if (theme) out.theme = theme;
  const cover = sanitizeCover(raw.cover);
  if (cover) out.cover = cover;
  if (typeof raw.locked === "boolean") out.locked = raw.locked;
  if (raw.role === "editor" || raw.role === "viewer") out.role = raw.role;
  if (typeof raw.pinned === "boolean") out.pinned = raw.pinned;
  if (typeof raw.hideSidebar === "boolean") out.hideSidebar = raw.hideSidebar;
  if (raw.layout === "search") out.layout = "search";
  if (Array.isArray(raw.sidebarNav)) out.sidebarNav = deepStripDangerousKeys(raw.sidebarNav) as DashboardDef["sidebarNav"];
  const labelColors = sanitizeLabelColors(raw.labelColors);
  if (labelColors) out.labelColors = labelColors;
  const compare = readCompare(raw.compare);
  if (compare) out.compare = compare;
  const entityIds = sanitizeEntityIds(raw.entityIds);
  if (entityIds) out.entityIds = entityIds;
  return out;
}

/**
 * Lọc đầu vào của `store.importDashboard` — CHỦ DUY NHẤT cho cả 2 dạng chấp nhận:
 * `SavedDashboardBundle` ({dashboard, collections, views}) hoặc `DashboardDef` trần (dạng cũ).
 * Rác (null/số/chuỗi/mảng/thiếu widgets hợp lệ) → trả null, KHÔNG ném — caller (store.ts)
 * tự quyết định fallback an toàn.
 */
export function sanitizeImportDashboardInput(
  raw: unknown,
  validWidgetTypes?: Iterable<string>
): SavedDashboardBundle | DashboardDef | null {
  const validTypes = validWidgetTypes ? new Set(validWidgetTypes) : undefined;
  if (!isPlainObject(raw)) return null;
  if (isPlainObject(raw.dashboard)) {
    const dashboard = sanitizeDashboardDef(raw.dashboard, validTypes);
    if (!dashboard) return null;
    const out: SavedDashboardBundle = {
      id: toStringSafe(raw.id),
      name: toStringSafe(raw.name) || dashboard.name,
      dashboard,
    };
    if (Array.isArray(raw.collections)) {
      out.collections = raw.collections.map(sanitizeCollection).filter((c): c is CollectionDef => c !== null);
    }
    if (Array.isArray(raw.views)) {
      out.views = raw.views.map(sanitizeView).filter((v): v is SavedViewDef => v !== null);
    }
    const relations = sanitizeRelations(raw.relations);
    if (relations.length) out.relations = relations;
    return out;
  }
  // Dạng cũ: raw chính là DashboardDef trần (không bọc {dashboard, collections, views}).
  return sanitizeDashboardDef(raw, validTypes);
}
