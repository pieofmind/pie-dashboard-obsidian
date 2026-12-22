import { normalizeLegacyTheme } from "./theme-roles";
import { CollectionDef, DashboardDef, DATA_VERSION, DEFAULT_SETTINGS, PluginData, PluginSettings, SavedViewDef, SavedDashboardTemplate } from "./types";
import { DataSourceDef } from "./data/source-types";
import { migrateGoogleConnectionTypes } from "./data/google-connection-migrate";
import { canonicalStringify, entityIdOf } from "./data/entity-identity";
import { bindFlatSourcesToEntities, bindLeftoverFlatSources } from "./data/flat-source-migration";
import { migrateComboLimits, migrateKpiWidgets } from "./data/kpi-migration";
import { migrateKindMerge } from "./data/kind-merge";
import { migrateVaultFileWidgets } from "./data/vaultfile-migration";
import { mergeFilterKinds } from "./data/filter-kind-migration";
import { remapRelations, type RelationDef } from "./data/relations";
import { sanitizeModelLayouts, sanitizeRelations } from "./data/relation-model";
import { remapEntityIds } from "./data/dashboard-entities";
import { at, isObj, type JsonObj } from "./data/json-read";

import { addDataSpecToCharts, sourceLabel, extractCollectionLayers, migrateRemotesToConnections, normalizeDashboards, normalizeStudentHeader, stripTransientFilterKeys } from "./store-migrate-legacy";
import { vt } from "./i18n";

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
        console.warn(vt("[PieDashboard] gộp Entity trùng nguồn: {k} của \"{v1}\" khác \"{v2}\" — giữ bản của \"{v3}\"", { k, v1: String(m.id), v2: String(acc.id), v3: String(acc.id) }), m[k]);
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
export function importVersion(raw: unknown): number {
  const v = raw && typeof raw === "object" ? (raw as { version?: unknown }).version : undefined;
  return typeof v === "number" && v > 0 ? Math.min(v, DATA_VERSION) : 16;
}

/** #48 — nội dung nhập đi qua CÙNG chuỗi migration với data.json, tách riêng khỏi registry đang có (không đổi id Entity đang dùng). */
export function migrateImportPart(version: number, part: { dashboards?: unknown[]; collections?: unknown[]; views?: unknown[]; customTemplates?: unknown[] }): PluginData {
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

export function migrate(raw: unknown): PluginData {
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
