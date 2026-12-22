import { Notice } from "obsidian";
import { buildBackup, missingBundles, parseBackup, type DashboardBackup } from "./data/backup";
import { CollectionDef, DashboardDef, DashboardTemplateBundle, DATA_VERSION, SavedDashboardBundle, SavedViewDef, SavedDashboardTemplate } from "./types";
import { sanitizeImportDashboardInput, sanitizeSavedDashboardTemplate } from "./data/import-sanitize";
import { type RelationDef } from "./data/relations";
import { mergeRelationsReport, relationsWithin } from "./data/relation-model";
import { dashboardEntityIds, knownEntityIds } from "./data/dashboard-entities";
import { migrateImportPart, importVersion } from "./store-migrate";
import { StoreCore } from "./store-core";
import { StoreEntities } from "./store-entities";
import { vt } from "./i18n";

export class StoreTemplates extends StoreEntities {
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
      ...StoreCore.newDashboard(name),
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

  /** #63 (Q5) — Quan hệ giữa các Entity gói dùng; không có thì bỏ hẳn khoá (gói cũ giữ nguyên hình). */
  protected bundleRelations(collections: CollectionDef[]): { relations?: RelationDef[] } {
    const rels = relationsWithin(this.getRelations(), new Set(collections.map((c) => c.id)));
    return rels.length ? { relations: rels } : {};
  }

  /** #63 (Q5) — nhập gói: Quan hệ của gói vào cạnh Quan hệ đang có (chỉ khi hai đầu là Entity có thật). */
  protected withImportedRelations(collections: CollectionDef[], incoming: RelationDef[] | undefined): { relations?: RelationDef[] } {
    if (!incoming?.length) return {};
    const { relations, conflicts } = mergeRelationsReport(this.getRelations(), incoming, new Set(collections.map((c) => c.id)));
    const name = (id: string) => collections.find((c) => c.id === id)?.name ?? id;
    // Cặp Entity đã có Quan hệ khác trong vault: giữ cái đang có, nói rõ — widget gói dùng khoá khác có thể ra số khác.
    if (conflicts.length) new Notice(vt("Pie Dashboard: giữ Quan hệ đang có, bỏ {length} Quan hệ của gói trùng cặp nhưng khác cột khoá: {v1}.", { length: conflicts.length, v1: conflicts.map((r) => `${name(r.fromEntity)} → ${name(r.toEntity)} qua ${r.fromField}`).join("; ") }), 12000);
    return { relations };
  }

  protected referencedLayers(dashboard: Pick<DashboardDef, "widgets" | "entityIds">): { collections: CollectionDef[]; views: SavedViewDef[] } {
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

  async saveActiveAsTemplate(name: string, desc?: string): Promise<SavedDashboardTemplate | null> {
    const active = this.getActive();
    if (!active) return null;
    const { collections, views } = this.referencedLayers(active);
    const template: SavedDashboardTemplate = {
      id: StoreCore.newMetaId("tpl_"),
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
    const id = sanitized.id || StoreCore.newMetaId("tpl_");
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
      id: StoreCore.newMetaId("tpl_"),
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
      id: StoreCore.newMetaId("dash_"),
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
      id: StoreCore.newDashboard(dashboard.name || "Imported dashboard").id,
      locked: !!dashboard.locked,
      widgets: Array.isArray(dashboard.widgets)
        ? dashboard.widgets.map((widget) => ({
            ...widget,
            id: StoreCore.newId(),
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
}
