// ADR-0008 — định dạng file dashboard: note `.md` có frontmatter `pie-dashboard` + một khối ```json
// chứa dashboard và tầng Entity/View nó dùng (tự chứa, như file Excalidraw). File là nguồn sự thật;
// module này THUẦN (không đụng vault) để test được trong Node.

import { normalizeLegacyTheme } from "./theme-roles";
import { hasFlatSource } from "./data/flat-source-migration";
import { CollectionDef, DATA_VERSION, DashboardDef, SavedViewDef } from "./types";
import { sanitizeImportDashboardInput } from "./data/import-sanitize";
import { migratePluginData } from "./store";
import { at } from "./data/json-read";
import { dashboardEntityIds, knownEntityIds } from "./data/dashboard-entities";
import { referencedEntityIds } from "./data/relation-model";
import type { RelationDef } from "./data/relations";

/** Key frontmatter đánh dấu một note là file dashboard. */
export const DASHBOARD_FILE_KEY = "pie-dashboard";

/** Nội dung một file dashboard (ADR-0008): dashboard + Entity/View nó tham chiếu hoặc sở hữu. */
export interface DashboardFileBundle {
  version: number;
  dashboard: DashboardDef;
  collections: CollectionDef[];
  views: SavedViewDef[];
}

/** Khối JSON là fence ```json đầu tiên; JSON.stringify không bao giờ sinh dòng bắt đầu bằng ``` . */
const JSON_FENCE = /^```json[^\n]*\n([\s\S]*?)\n```[ \t]*$/m;

/** Gom Entity/View một dashboard cần để file tự chạy được: View được widget dùng hoặc dashboard sở hữu,
 *  Entity của Dashboard (#72) cộng Entity của View dashboard sở hữu (để View đó không mồ côi trong file). */
export function dashboardLayers(
  dashboard: DashboardDef,
  collections: CollectionDef[],
  views: SavedViewDef[],
  /** #63 — Entity chỉ tới qua `<id> › field` và phía một của Quan hệ đi kèm (thiếu thì widget nối hỏng). */
  relations: RelationDef[] = []
): { collections: CollectionDef[]; views: SavedViewDef[] } {
  const viewIds = new Set<string>();
  for (const widget of dashboard.widgets || []) {
    const cfg = widget.config || {};
    if (typeof cfg.viewId === "string") viewIds.add(cfg.viewId);
  }
  const usedViews = views.filter((v) => viewIds.has(v.id) || v.dashboardId === dashboard.id);
  const owned = referencedEntityIds([], relations, usedViews.map((v) => v.collectionId));
  const ids = new Set([...dashboardEntityIds(dashboard, relations, views), ...owned]);
  return { collections: collections.filter((c) => ids.has(c.id)), views: usedViews };
}

/** Dựng nội dung file `.md` từ bundle. */
export function serializeDashboardFile(bundle: Omit<DashboardFileBundle, "version">): string {
  const json = JSON.stringify(
    { version: DATA_VERSION, dashboard: bundle.dashboard, collections: bundle.collections, views: bundle.views },
    null,
    2
  );
  return (
    `---\n${DASHBOARD_FILE_KEY}: parsed\n---\n\n` +
    // i18n-ignore: nội dung file phải giống nhau mọi máy, đổi theo ngôn ngữ thì vault đồng bộ giữa 2 máy khác ngôn ngữ bị ghi qua lại
    "%% Dashboard do plugin Pie Dashboard quản lý — mở bằng lệnh \"Mở file này dạng dashboard\". " +
    // i18n-ignore: như trên
    "Khối JSON dưới đây là nguồn sự thật của dashboard. %%\n\n" +
    "```json\n" +
    json +
    "\n```\n"
  );
}

/** Khối frontmatter (không gồm 2 dòng `---`) của note; không có → null. */
function frontmatterBody(text: string): string | null {
  if (!text.startsWith("---\n")) return null;
  const end = text.indexOf("\n---", 4);
  return end < 0 ? null : text.slice(4, end);
}

/**
 * Gộp các dòng frontmatter KHÔNG do Pie Dashboard quản lý (uid của plugin khác, tags, …) từ file đang có
 * trên đĩa vào nội dung sắp ghi — ghi đè cả file mà làm rơi chúng thì plugin khác sẽ gắn lại, gây ghi lật qua lại.
 */
export function mergeFrontmatter(next: string, current: string): string {
  const extra = frontmatterBody(current.replace(/\r\n/g, "\n"))
    ?.split("\n")
    .filter((line) => !new RegExp(`^${DASHBOARD_FILE_KEY}\\s*:`).test(line))
    .join("\n")
    .trim();
  if (!extra) return next;
  const head = `---\n${DASHBOARD_FILE_KEY}: parsed\n`;
  return next.startsWith(head) ? head + extra + "\n" + next.slice(head.length) : next;
}

/** true khi frontmatter của note có key `pie-dashboard` (đánh dấu file dashboard, kể cả file hỏng JSON). */
export function hasDashboardFrontmatter(text: string): boolean {
  const t = text.replace(/\r\n/g, "\n");
  if (!t.startsWith("---\n")) return false;
  const end = t.indexOf("\n---", 4);
  if (end < 0) return false;
  return new RegExp(`^${DASHBOARD_FILE_KEY}\\s*:`, "m").test(t.slice(4, end));
}

/** Phiên bản dữ liệu trước bước Bind nguồn phẳng còn sót (store.ts MIGRATIONS[31], #48). */
const FLAT_BIND_FROM = 31;

/** `version` ghi trong khối JSON của file dashboard (chưa migrate); thiếu/hỏng → undefined. */
export function dashboardFileVersion(text: string): number | undefined {
  const match = JSON_FENCE.exec(text.replace(/\r\n/g, "\n"));
  try {
    const version = match ? at(JSON.parse(match[1]) as unknown, "version") : undefined;
    return typeof version === "number" ? version : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Đọc file dashboard. Nội dung KHÔNG đáng tin (agent viết, relay đồng bộ, người sửa tay) → luôn qua
 * `sanitizeImportDashboardInput` như đường import. File thiếu `version` coi là bản hiện tại; bản cũ hơn
 * chạy qua chuỗi migration của store. Không phải file dashboard / hỏng → null, không ném.
 * `registry`: Entity đã có (data.json + file đã nạp) — bản cũ migrate CHUNG không gian id với chúng, để Entity mới
 * không trùng id (va chạm hash) với Entity của file khác; chỉ Entity file này dùng mới vào kết quả.
 */
export function parseDashboardFile(text: string, validWidgetTypes?: Iterable<string>, registry: CollectionDef[] = []): DashboardFileBundle | null {
  const normalized = text.replace(/\r\n/g, "\n");
  if (!hasDashboardFrontmatter(normalized)) return null;
  const match = JSON_FENCE.exec(normalized);
  if (!match) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(match[1]);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === "number" ? obj.version : DATA_VERSION;
  let candidate: unknown = obj;
  // #48 — nguồn phẳng viết tay ở file bản hiện tại cũng phải Bind: chạy lại từ bước Bind (v31→v32) trở đi —
  // mọi bước idempotent. Neo vào FLAT_BIND_FROM, không vào "bước cuối": thêm bước mới sau đó không được làm mất bước Bind.
  const dash = obj.dashboard as { widgets?: Array<{ config?: unknown }> } | undefined;
  const flat = Array.isArray(dash?.widgets) && dash.widgets.some((w) => hasFlatSource(w?.config));
  if (version < DATA_VERSION || flat) {
    const migrated = migratePluginData({
      version: flat ? Math.min(version, FLAT_BIND_FROM) : version,
      dashboards: [obj.dashboard],
      activeDashboardId: null,
      collections: [...registry, ...(Array.isArray(obj.collections) ? (obj.collections as CollectionDef[]) : [])],
      views: Array.isArray(obj.views) ? obj.views : [],
    });
    const dashboard = migrated.dashboards[0];
    const registryIds = new Set(registry.map((c) => c.id));
    const migratedCollections = migrated.collections ?? [];
    const used = new Set(dashboardLayers(dashboard, migratedCollections, migrated.views ?? []).collections.map((c) => c.id));
    const collections = migratedCollections.filter((c) => !registryIds.has(c.id) || used.has(c.id));
    candidate = { dashboard, collections, views: migrated.views };
  }
  const sanitized = sanitizeImportDashboardInput(candidate, validWidgetTypes);
  // id rỗng (agent viết tay) vẫn nhận — sync cấp id rồi ghi lại file.
  if (!sanitized || !("dashboard" in sanitized)) return null;
  // ADR-0011: file dashboard cũ mang theme.id cũ → đọc ra thành Theme mới gần nhất (file chỉ đổi khi người dùng lưu).
  const theme = normalizeLegacyTheme(sanitized.dashboard.theme);
  // #72 — id Entity gắn không có trong file lẫn registry bị bỏ (id là hash nguồn: Entity tạo lại sau không tự gắn lại).
  const known = [...registry, ...(sanitized.collections ?? [])];
  const dashboard = { ...sanitized.dashboard, ...knownEntityIds(sanitized.dashboard.entityIds, known), ...(theme === sanitized.dashboard.theme ? {} : { theme }) };
  return {
    version: DATA_VERSION,
    dashboard,
    collections: sanitized.collections ?? [],
    views: sanitized.views ?? [],
  };
}
