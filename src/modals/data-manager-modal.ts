// MS — modal quản lý nguồn dữ liệu + saved view của dashboard.
import { addPlaceholderFixButton } from "../widgets/widget-error";
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { CollectionDef, SavedViewDef, WidgetInstance } from "../types";
import { CollectionQuery, CollectionViewConfig } from "../data/source-types";
import { PartialEntitySchema } from "../data/entity-schema";
import { CollectionService } from "../data/collection-service";
import { visibleViewsForScope } from "../data/entity-usage";
import { sourcePlaceholders } from "../data/source-placeholder";
import { UnresolvedPlaceholderError } from "../data/errors";
import { EditEntitySchemaModal } from "./edit-entity-schema-modal";
import { EditViewModal } from "./edit-view-modal";
import { getDataModelHost } from "./data-model-host";
import { DataModelModal } from "./data-model-modal";
import { dashEntityList, renderDashEntityActions, renderDashEntityRows, type DashEntityCtx, type DashEntityUi } from "./data-manager-entities";
import { EntityAttachModal } from "./entity-attach-modal";
import { SourceWizardModal } from "../source-wizard";
import { entityIdOf } from "../data/entity-identity";
import type { DataModelHost } from "./data-model-host";
import { vt } from "../i18n";

export class DataManagerModal extends PdModal {
  constructor(
    app: App,
    private collections: CollectionDef[],
    private views: SavedViewDef[],
    private onRenameCollection: (id: string, name: string) => Promise<boolean>,
    private onDeleteCollection: (id: string) => Promise<{ ok: boolean; reason?: string }>,
    private onRenameView: (id: string, name: string) => Promise<boolean>,
    private onDeleteView: (id: string) => Promise<{ ok: boolean; reason?: string }>,
    private onRefresh: () => void,
    /** S17.4b (AC1) — cần để mở EditEntitySchemaModal (đọc mẫu item + schema kho công bố). Tuỳ
     * chọn: caller cũ chưa truyền vẫn chạy được, chỉ là nút "Sửa schema" không hiện. */
    private dataService?: CollectionService,
    private onUpdateSchema?: (id: string, schema: PartialEntitySchema) => Promise<boolean>,
    /** S17.5 (sửa sau review) — chuyển tiếp vào EditEntitySchemaModal để lưu bản chụp schema kho
     * (`CollectionDef.publishedSnapshot`) sau mỗi lần đọc thành công. Tuỳ chọn: caller cũ chưa
     * truyền vẫn mở được modal, chỉ là nhánh "kho tự đổi" không có gì để lưu cho lần sau. */
    private onUpdateSnapshot?: (id: string, snapshot: PartialEntitySchema) => Promise<boolean>,
    /** S22.1 (AC1/AC3) — cần để mở EditViewModal (sửa kiểu hiển thị/cột/sắp xếp của View). Tuỳ
     * chọn: caller cũ chưa truyền vẫn mở được modal, chỉ là nút "Sửa view" không hiện. */
    private onUpdateViewConfig?: (
      viewId: string,
      patch: { config?: Partial<CollectionViewConfig>; query?: CollectionQuery }
    ) => Promise<boolean>,
    /** S29 — khi mở "Dữ liệu của dashboard này…", `collections`/`views` đã được lọc theo usage
     * (`src/data/entity-usage.ts`) trước khi truyền vào; nhãn này chỉ để hiện phụ đề cho biết
     * đang xem phạm vi nào. Tuỳ chọn: caller cũ (Quản lý dữ liệu không lọc) không truyền vẫn chạy. */
    private scopeLabel?: string,
    /** S30b — khi có `dashboardScope`, `collections`/`views` truyền vào là ĐẦY ĐỦ (không pre-filter
     * nữa); modal tự lọc theo scope này (mặc định chỉ dashboard này) và cho bật toggle "Xem tất
     * cả" để xem lại full list — cần vì View mới tạo cho dashboard nhưng CHƯA đặt widget thì
     * usage=0, bị ẩn oan nếu chỉ lọc theo usage cứng như S29. Tuỳ chọn: caller cũ (Quản lý dữ liệu
     * global) không truyền → modal hiện tất cả, không có toggle.
     * Đặt tên `dashboardScope` thay vì `scope` — `Modal` (Obsidian) đã có field public `scope:
     * Scope` (keymap), trùng tên sẽ vỡ kiểu (TS2415: property access modifier không khớp lớp cha). */
    private dashboardScope?: {
      dashboardId: string;
      usedViewIds: Set<string>;
      usedCollectionIds: Set<string>;
      /** #73 — "Mở widget" ở khối gỡ bị chặn: mở cài đặt widget (view.openConfig). */
      openWidget?: (w: WidgetInstance) => void;
    }
  ) {
    super(app);
  }

  private activeTab: "entities" | "views" = "entities";
  /** S30b — mặc định chỉ hiện dữ liệu của dashboard đang mở khi có scope; bật lên để xem full. */
  private showAll = false;
  /** #73 — trạng thái dòng Entity khi mở theo Dashboard (khối gỡ bị chặn, ô đổi tên). */
  private entityUi: DashEntityUi = { blocked: null, renaming: null };
  private counts = new Map<string, Promise<number | undefined>>();

  /** S30b — list Entity HIỆU LỰC dùng CHUNG cho cả đếm tab lẫn render body (đừng để lệch nhau).
   * Entity giữ luật USAGE (không phải sở hữu) — entity dùng chung giữa nhiều dashboard. */
  private effectiveCollections(): CollectionDef[] {
    const ctx = this.entityCtx();
    if (ctx) return dashEntityList(ctx);
    if (this.dashboardScope && !this.showAll) {
      return this.collections.filter((c) => this.dashboardScope!.usedCollectionIds.has(c.id));
    }
    return this.collections;
  }

  /** S30b — list View HIỆU LỰC: owned∪used theo visibleViewsForScope() (orphan/shared chỉ ở "Xem tất cả"). */
  private effectiveViews(): SavedViewDef[] {
    if (this.dashboardScope && !this.showAll) {
      return visibleViewsForScope(this.views, {
        dashboardId: this.dashboardScope.dashboardId,
        usedViewIds: this.dashboardScope.usedViewIds,
      });
    }
    return this.views;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: vt("Quản lý dữ liệu") });
    // #63 màn 10 — lối vào Mô hình dữ liệu (Entity + Quan hệ, dùng chung mọi Dashboard).
    const host = getDataModelHost();
    if (host) {
      const btn = contentEl.createEl("button", { cls: "pd-cfgx-btn pd-dm-model-btn", text: vt("Mô hình dữ liệu") });
      btn.onclick = () => {
        this.close();
        new DataModelModal(host, { dashboardId: this.dashboardScope?.dashboardId }).open();
      };
    }
    this.headEl = contentEl.createDiv();
    this.renderHead();
    // Tách 2 tab (Nguyên 2026-07-24): trước đây Entities + Saved Views xếp dọc một danh sách dài,
    // Saved Views bị đẩy quá màn hình nên gần như không tìm ra. Tái dùng khuôn tab pd-config-tab.
    this.tabsEl = contentEl.createDiv({ cls: "pd-config-tabs" });
    this.bodyEl = contentEl.createDiv({ cls: "pd-config-body" });
    this.renderTabs();
    this.renderBody();
  }

  private tabsEl?: HTMLElement;
  private bodyEl?: HTMLElement;
  private headEl?: HTMLElement;

  /** Phụ đề phạm vi (ẩn ở "Xem tất cả" khi có hàng nút #73) + S30b toggle "Chỉ dashboard này" / "Xem tất cả" + #73 hàng nút Thêm/Gắn Entity. */
  private renderHead(): void {
    if (!this.headEl) return;
    this.headEl.empty();
    const ctx = this.entityCtx();
    if (this.scopeLabel && !(ctx && this.showAll)) {
      this.headEl.createDiv({ cls: "pd-dm-scope", text: vt("Chỉ hiện dữ liệu của: {scopeLabel}", { scopeLabel: this.scopeLabel }) });
    }
    if (!this.dashboardScope) return;
    const toggleEl = this.headEl.createDiv({ cls: "pd-dm-toggle" });
    if (ctx) renderDashEntityActions(this.headEl, ctx);
    const mk = (value: boolean, label: string) => {
      const btn = toggleEl.createEl("button", {
        cls: "pd-dm-toggle-btn" + (this.showAll === value ? " on" : ""),
        text: label,
      });
      btn.onclick = () => {
        if (this.showAll === value) return;
        this.showAll = value;
        this.entityUi = { blocked: null, renaming: null };
        this.renderHead();
        this.renderTabs();
        this.renderBody();
      };
    };
    mk(false, vt("Chỉ dashboard này"));
    mk(true, vt("Xem tất cả"));
  }

  private renderTabs(): void {
    if (!this.tabsEl) return;
    this.tabsEl.empty();
    const mk = (id: "entities" | "views", label: string, count: number) => {
      const btn = this.tabsEl!.createEl("button", {
        cls: "pd-config-tab" + (this.activeTab === id ? " on" : ""),
        text: `${label} (${count})`,
      });
      btn.onclick = () => {
        this.activeTab = id;
        this.renderTabs();
        this.renderBody();
      };
    };
    mk("entities", "Entity", this.effectiveCollections().length);
    mk("views", "Saved View", this.effectiveViews().length);
  }

  private renderBody(): void {
    if (!this.bodyEl) return;
    this.bodyEl.empty();
    if (this.activeTab === "entities") this.renderEntities(this.bodyEl);
    else this.renderViews(this.bodyEl);
  }

  /** #73 — dòng Entity theo Dashboard (màn 16); null khi không mở theo Dashboard hoặc chưa có host. */
  private entityCtx(): DashEntityCtx | null {
    const host = getDataModelHost();
    const scope = this.dashboardScope;
    if (!host || !scope) return null;
    const store = host.store;
    const dashboardName = store.getAll().find((d) => d.id === scope.dashboardId)?.name ?? this.scopeLabel ?? "";
    const rerender = () => {
      this.collections = store.getCollections();
      this.renderTabs();
      this.renderBody();
    };
    const { dataService, onUpdateSchema, onUpdateSnapshot } = this;
    const ctx: DashEntityCtx = {
      store,
      dashboardId: scope.dashboardId,
      dashboardName,
      showAll: this.showAll,
      ui: this.entityUi,
      rerender,
      editSchema:
        dataService && onUpdateSchema
          ? (c) => new EditEntitySchemaModal(this.app, c, dataService, onUpdateSchema, onUpdateSnapshot).open()
          : undefined,
      rename: async (c, name) => {
        const ok = await this.onRenameCollection(c.id, name);
        if (ok) {
          new Notice(vt("Đã lưu entity"));
          this.onRefresh();
        }
        return ok;
      },
      openModel: (c) => {
        this.close();
        new DataModelModal(host, { dashboardId: scope.dashboardId, select: { k: "ent", id: c.id } }).open();
      },
      remove: (c) => void this.deleteEntity(c.id),
      openWidget: (w) => {
        this.close();
        scope.openWidget?.(w);
      },
      openPicker: (mode) =>
        new EntityAttachModal(this.app, {
          store,
          dashboardId: scope.dashboardId,
          dashboardName,
          mode,
          onDone: rerender,
          onCreate: () => this.createEntity(host, scope.dashboardId, dashboardName, rerender),
          countOf: ctx.countOf,
        }).open(),
      countOf: (c) => this.countOf(c),
      decorate: (c, el) => this.placeholderHint(c, el),
    };
    return ctx;
  }

  /** "Mở trình Thêm Entity": trình kết nối nguồn có sẵn (như view.openSourceWizard), tạo xong tự gắn vào Dashboard. */
  private createEntity(host: DataModelHost, dashboardId: string, dashboardName: string, done: () => void): void {
    new SourceWizardModal(this.app, host.data, async (source, name) => {
      try {
        const def: CollectionDef = { id: entityIdOf(source), name, entityType: source.kind, source };
        await host.store.addCollection(def);
        await host.store.attachEntity(dashboardId, def.id);
        new Notice(vt("Đã tạo {name} và gắn vào {dashboardName}.", { name, dashboardName }));
        done();
      } catch (err) {
        new Notice(vt("Không tạo được nguồn: {v0}", { v0: err instanceof Error ? err.message : String(err) }));
      }
    }).open();
  }

  /** Số bản ghi cho mô tả dòng; đọc nguồn một lần mỗi lần mở modal. */
  private countOf(c: CollectionDef): Promise<number | undefined> {
    const ds = this.dataService;
    if (!ds) return Promise.resolve(undefined);
    let p = this.counts.get(c.id);
    if (!p) {
      // #81 — nguồn đếm rẻ được (NocoDB) thì không tải cả bảng chỉ để đếm.
      p = ds.rowCount(c.source).then((n) => n ?? ds.load(c.source, undefined, { view: "table" }).then((rows) => rows.length)).catch(() => undefined);
      this.counts.set(c.id, p);
    }
    return p;
  }

  /** #32 — Entity còn placeholder chưa thay: hiện cùng lời nhắn sửa tay mà widget dùng nó hiện. */
  private placeholderHint(collection: CollectionDef, el: HTMLElement): void {
    const placeholders = sourcePlaceholders(collection.source);
    if (!placeholders.length) return;
    el.createDiv({ cls: "pd-config-hint is-err", text: new UnresolvedPlaceholderError(placeholders).message });
    addPlaceholderFixButton(el, placeholders);
  }

  private async deleteEntity(id: string): Promise<void> {
    const result: { ok: boolean; reason?: string; cancelled?: boolean; notified?: boolean } = await this.onDeleteCollection(id);
    if (result.cancelled) return;
    if (!result.ok) new Notice(result.reason || vt("Không thể xoá entity"));
    else {
      if (!result.notified) new Notice(vt("Đã xoá entity"));
      this.close();
      this.onRefresh();
    }
  }

  private renderEntities(container: HTMLElement): void {
    const ctx = this.entityCtx();
    if (ctx) {
      renderDashEntityRows(container, ctx);
      return;
    }
    const collections = this.effectiveCollections();
    if (!collections.length) {
      container.createDiv({ cls: "pd-config-hint", text: vt("Chưa có entity nào.") });
      return;
    }
    for (const collection of collections) {
      let draft = collection.name;
      const setting = new Setting(container)
        .setName(collection.entityType || "Entity")
        .setDesc(collection.source.kind)
        .addText((t) => t.setValue(collection.name).onChange((v) => (draft = v)))
        .addButton((b) =>
          b.setButtonText(vt("Lưu")).onClick(async () => {
            const ok = await this.onRenameCollection(collection.id, draft);
            if (!ok) new Notice(vt("Tên entity không hợp lệ"));
            else {
              new Notice(vt("Đã lưu entity"));
              this.onRefresh();
            }
          })
        );
      this.placeholderHint(collection, setting.descEl);
      // AC1 — nút mở màn hình sửa schema, cạnh mỗi Entity đang liệt kê.
      if (this.dataService && this.onUpdateSchema) {
        const dataService = this.dataService;
        const onUpdateSchema = this.onUpdateSchema;
        const onUpdateSnapshot = this.onUpdateSnapshot;
        setting.addExtraButton((b) =>
          b.setIcon("sliders-horizontal").setTooltip(vt("Sửa schema")).onClick(() => {
            new EditEntitySchemaModal(this.app, collection, dataService, onUpdateSchema, onUpdateSnapshot).open();
          })
        );
      }
      setting.addExtraButton((b) =>
        b.setIcon("trash-2").setTooltip(vt("Xoá entity")).onClick(() => this.deleteEntity(collection.id))
      );
    }
  }

  private renderViews(container: HTMLElement): void {
    const views = this.effectiveViews();
    if (!views.length) {
      container.createDiv({ cls: "pd-config-hint", text: vt("Chưa có saved view nào.") });
      return;
    }
    for (const view of views) {
      let draft = view.name;
      const setting = new Setting(container)
        .setName(view.config.view)
        .setDesc(this.collections.find((collection) => collection.id === view.collectionId)?.name || "Entity")
        .addText((t) => t.setValue(view.name).onChange((v) => (draft = v)))
        .addButton((b) =>
          b.setButtonText(vt("Lưu")).onClick(async () => {
            const ok = await this.onRenameView(view.id, draft);
            if (!ok) new Notice(vt("Tên view không hợp lệ"));
            else {
              new Notice(vt("Đã lưu view"));
              this.onRefresh();
            }
          })
        );
      // AC1 — nút Sửa mở form cấu hình View điền sẵn, cạnh Lưu-tên/Xoá.
      if (this.onUpdateViewConfig) {
        const onUpdateViewConfig = this.onUpdateViewConfig;
        setting.addExtraButton((b) =>
          b.setIcon("pencil").setTooltip(vt("Sửa view")).onClick(() => {
            new EditViewModal(this.app, view, this.collections, async (viewId, patch) => {
              const ok = await onUpdateViewConfig(viewId, patch);
              if (ok) {
                // AC5 — cập nhật danh sách view CỤC BỘ của modal (merge giống store.updateViewConfig)
                // để dòng vừa sửa hiện đúng ngay, rồi gọi onRefresh() cho widget bên ngoài — giống
                // hệt nút Lưu-tên.
                this.views = this.views.map((v) =>
                  v.id === viewId
                    ? { ...v, config: { ...v.config, ...(patch.config || {}) }, query: "query" in patch ? patch.query : v.query }
                    : v
                );
                this.onRefresh();
                this.renderBody();
              }
              return ok;
            }).open();
          })
        );
      }
      setting.addExtraButton((b) =>
        b.setIcon("trash-2").setTooltip(vt("Xoá view")).onClick(async () => {
          const result = await this.onDeleteView(view.id);
          if (!result.ok) new Notice(result.reason || vt("Không thể xoá view"));
          else {
            new Notice(vt("Đã xoá view"));
            this.close();
            this.onRefresh();
          }
        })
      );
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
