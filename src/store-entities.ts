import { fillFolderPlaceholder } from "./data/pack-placeholder-fix";
import { CollectionDef, SavedViewDef, WidgetInstance } from "./types";
import type { PartialEntitySchema } from "./data/entity-schema";
import { detectCalculatedFieldCycles } from "./data/expr";
import { CollectionQuery, CollectionViewConfig } from "./data/source-types";
import { pairTaken, relationsOf, type RelationDef } from "./data/relations";
import { ALL_LAYOUT_ID, configRelRefs, entityDeleteImpact, widgetsUsingRelation, type DeleteImpact, type ModelLayout } from "./data/relation-model";
import { attachEntity, attachedIds, detachEntity } from "./data/dashboard-entities";
import { StoreCore } from "./store-core";
import { vt } from "./i18n";

export class StoreEntities extends StoreCore {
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

  protected widgetReferences(): { collectionIds: Set<string>; viewIds: Set<string> } {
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
    if (viewIds.has(viewId)) return { ok: false, reason: vt("View đang được widget sử dụng") };
    const next = (this.data.views || []).filter((view) => view.id !== viewId);
    if (next.length === (this.data.views || []).length) return { ok: false, reason: vt("Không tìm thấy view") };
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
    if (rel.fromEntity === rel.toEntity) return { ok: false, reason: vt("Hai phía của Quan hệ phải là hai Entity khác nhau") };
    if (![rel.fromEntity, rel.toEntity].every((id) => this.getCollection(id))) return { ok: false, reason: vt("Không tìm thấy entity") };
    if (pairTaken(rels, rel)) return { ok: false, reason: vt("Hai Entity này đã có Quan hệ") };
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
    if (rel.fromEntity === rel.toEntity) return { ok: false, reason: vt("Hai phía của Quan hệ phải là hai Entity khác nhau") };
    if (![rel.fromEntity, rel.toEntity].every((id) => this.getCollection(id))) return { ok: false, reason: vt("Không tìm thấy entity") };
    if (pairTaken(others, rel)) return { ok: false, reason: vt("Hai Entity này đã có Quan hệ") };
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
    if (!opts.force && collectionIds.has(collectionId)) return { ok: false, reason: vt("Entity đang được widget sử dụng") };
    if (!opts.force && (this.data.views || []).some((view) => view.collectionId === collectionId)) {
      return { ok: false, reason: vt("Entity còn Saved View đang dùng") };
    }
    const next = (this.data.collections || []).filter((collection) => collection.id !== collectionId);
    if (next.length === (this.data.collections || []).length) return { ok: false, reason: vt("Không tìm thấy entity") };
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
}
