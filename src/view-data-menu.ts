import { Notice, setIcon } from "obsidian";
import { AddEntityModal } from "./modals/add-entity-modal";
import { AddViewModal } from "./modals/add-view-modal";
import { AddWidgetModal } from "./modals/add-widget-modal";
import { DataManagerModal } from "./modals/data-manager-modal";
import { DashboardManagerModal } from "./modals/dashboard-manager-modal";
import { DashboardAppearanceModal } from "./modals/dashboard-appearance-modal";
import { ImportDashboardModal } from "./modals/import-dashboard-modal";
import { ImportTemplateModal } from "./modals/import-template-modal";
import { SaveTemplateModal } from "./modals/save-template-modal";
import { WidgetConfigModal } from "./modals/widget-config-modal";
import { removeEntityWithUndo } from "./modals/entity-delete-undo";
import { entityIdOf } from "./data/entity-identity";
import { viewIdsUsedByDashboard } from "./data/entity-usage";
import { dashboardEntityIds } from "./data/dashboard-entities";
import { SourceWizardModal } from "./source-wizard";
import { CollectionDef, WidgetInstance } from "./types";
import { DashboardStore } from "./store";
import { hasBinding } from "./registry";
import { bottomRow } from "./view-helpers";
import type { DashboardView } from "./view";
import { closeAllPopovers, positionPopoverNearAnchor } from "./view-switcher";
import { addWidget, addWidgetEl, deleteWidget, saveLayout } from "./view-layout";
import { rerenderWidget } from "./view-widget-data";
import { vt } from "./i18n";

/** Icon rail theo kind nguồn dữ liệu — khớp SOURCE_CARDS trong source-wizard.ts. */
const COLLECTION_KIND_ICON: Record<string, string> = {
  folder: "folder",
  tag: "tag",
  property: "hash",
  bases: "file",
  dataview: "code",
  task: "check-square",
};

/** Popover Dữ liệu (S1.6): action nhanh + danh sách collections hiện có. Neo cạnh nút rail. */
export function openDataMenu(dv: DashboardView, e: MouseEvent): void {
  if (dv.dataMenuEl) {
    closeDataMenu(dv);
    return;
  }
  closeAllPopovers(dv);
  const anchor = e.currentTarget as HTMLElement;
  const host = dv.bodyEl ?? dv.contentEl;
  const pop = host.createDiv({ cls: "pd-pop pd-data-pop" });
  positionPopoverNearAnchor(dv, pop, anchor);
  dv.dataMenuEl = pop;
  renderDataMenuContent(dv, pop);
}

export function closeDataMenu(dv: DashboardView): void {
  if (!dv.dataMenuEl) return;
  dv.dataMenuEl.remove();
  dv.dataMenuEl = null;
}

/** Nội dung popover Dữ liệu: 4 action nhanh + tối đa 8 dòng collection (icon kind + tên + số view dùng). */
export function renderDataMenuContent(dv: DashboardView, pop: HTMLElement): void {
  pop.empty();
  pop.createDiv({ cls: "pd-pop-head", text: vt("Dữ liệu") });

  const actions = pop.createDiv({ cls: "pd-dm-actions" });
  const action = (icon: string, label: string, onClick: () => void, desc?: string) => {
    if (!desc && actions.querySelector(".pd-dm-act") && !actions.querySelector(".pd-pop-sep")) actions.createDiv({ cls: "pd-pop-sep" });
    const row = actions.createDiv({ cls: "pd-pop-footitem" + (desc ? " pd-dm-act" : "") });
    setIcon(row.createSpan({ cls: desc ? "pd-dm-row-ico" : "" }), icon);
    const t = row.createSpan({ cls: "pd-dm-row-nm" });
    t.createEl("b", { text: label });
    if (desc) t.createSpan({ text: desc });
    row.onclick = () => {
      closeDataMenu(dv);
      onClick();
    };
  };
  action("plug", vt("Kết nối nguồn dữ liệu"), () => openSourceWizard(dv), vt("Thư mục, tag, task, CSV, NocoDB…"));
  action("database", vt("Thêm Entity"), () => openAddEntity(dv), vt("Một loại bản ghi dùng chung"));
  action("panel-top", vt("Thêm View"), () => openAddView(dv), vt("Cách xem đã lưu của Entity"));
  action("database-backup", vt("Quản lý dữ liệu…"), () => openDataManager(dv));
  action("layout-dashboard", vt("Dữ liệu của dashboard này…"), () => openDataManagerScoped(dv));

  const collections = dv.store.getCollections();
  if (!collections.length) {
    pop.createDiv({ cls: "pd-pop-empty", text: vt("Chưa có nguồn dữ liệu nào") });
    return;
  }
  const views = dv.store.getViews();
  const sec = pop.createDiv({ cls: "pd-ap-sec pd-dm-list" });
  sec.createDiv({ cls: "pd-ap-lbl", text: vt("Nguồn dữ liệu") });
  const MAX_ROWS = 8;
  collections.slice(0, MAX_ROWS).forEach((c) => {
    const count = views.filter((v) => v.collectionId === c.id).length;
    const row = sec.createDiv({ cls: "pd-dm-row" });
    const ico = row.createDiv({ cls: "pd-dm-row-ico" });
    setIcon(ico, COLLECTION_KIND_ICON[c.source.kind] || "database");
    const nm = row.createDiv({ cls: "pd-dm-row-nm" });
    nm.createEl("b", { text: c.name });
    nm.createSpan({ text: `${count} view` });
    row.onclick = () => {
      closeDataMenu(dv);
      openDataManager(dv);
    };
  });
  if (collections.length > MAX_ROWS) {
    sec.createDiv({ cls: "pd-dm-more", text: vt("…và {v0} nữa", { v0: collections.length - MAX_ROWS }) });
  }
}

/** Modal sẵn có để thêm widget collection/kpi từ 1 saved view — lối vào phụ trong palette. */
export function openSavedViewPicker(dv: DashboardView): void {
  new AddWidgetModal(
    dv.app,
    dv.registry,
    (type) => void addWidget(dv, type),
    (viewId) => void addCollectionWidgetFromSavedView(dv, viewId),
    (viewId) => void addKpiWidgetFromSavedView(dv, viewId),
    dv.store.getViews(),
    dv.store.getCollections()
  ).open();
}

export async function addCollectionWidgetFromSavedView(dv: DashboardView, viewId: string): Promise<void> {
  const active = dv.store.getActive();
  const view = dv.store.getView(viewId);
  if (!active || !view) return;
  const collection = dv.store.getCollection(view.collectionId);
  const inst: WidgetInstance = {
    id: DashboardStore.newId(),
    type: "collection",
    x: 0,
    y: bottomRow(active.widgets),
    w: 6,
    h: 5,
    config: {
      title: view.name,
      collectionId: view.collectionId,
      viewId: view.id,
      view: view.config.view,
    },
  };
  await dv.store.addWidget(active.id, inst);
  new Notice(vt("Đã thêm widget từ view: {v0} / {name}", { v0: collection?.name || "Entity", name: view.name }));
  addWidgetEl(dv, inst);
  await saveLayout(dv);
}

export async function addKpiWidgetFromSavedView(dv: DashboardView, viewId: string): Promise<void> {
  const active = dv.store.getActive();
  const view = dv.store.getView(viewId);
  if (!active || !view) return;
  const collection = dv.store.getCollection(view.collectionId);
  const inst: WidgetInstance = {
    id: DashboardStore.newId(),
    type: "kpi",
    x: 0,
    y: bottomRow(active.widgets),
    w: 3,
    h: 2,
    config: {
      label: view.name,
      dataMode: "count",
      collectionId: view.collectionId,
      viewId: view.id,
      accent: active.theme?.id === "operations" ? "green" : "blue",
    },
  };
  await dv.store.addWidget(active.id, inst);
  new Notice(vt("Đã thêm KPI từ view: {v0} / {name}", { v0: collection?.name || "Entity", name: view.name }));
  addWidgetEl(dv, inst);
  await saveLayout(dv);
}

/** Wizard 3 bước (S1.4) → tạo Collection từ nguồn đã chọn. */
export function openSourceWizard(dv: DashboardView): void {
  new SourceWizardModal(dv.app, dv.data, async (source, name) => {
    try {
      const def: CollectionDef = {
        // S16.1 (AD-12 R9) — id Entity PHẢI sinh qua entityIdOf() (tất định, dùng chung với
        // ensureCollection()/AddEntityModal), KHÔNG dùng DashboardStore.newId() (ngẫu nhiên,
        // sai tiền tố) — nguồn nào đã tồn tại thì addCollection() sẽ khử trùng, không đẩy thêm.
        id: entityIdOf(source),
        name,
        entityType: source.kind,
        source,
      };
      await dv.store.addCollection(def);
      new Notice(vt("Đã kết nối nguồn: {name}", { name }));
    } catch (err) {
      new Notice(vt("Không tạo được nguồn: {v0}", { v0: err instanceof Error ? err.message : String(err) }));
    }
  }).open();
}

export function openAddEntity(dv: DashboardView): void {
  new AddEntityModal(dv.app, async (def) => {
    await dv.store.addCollection(def);
    new Notice(vt("Đã tạo entity: {name}", { name: def.name }));
  }).open();
}

export function openAddView(dv: DashboardView): void {
  // S17.6 (AD-12 R4, AC7) — openAddView() luôn tạo widget "collection" (xem onSave dưới) → lọc
  // Entity theo đúng `families` widget "collection" khai (chưa khai gì thì hiện tất cả, AC8).
  new AddViewModal(dv.app, dv.store.getCollections(), async (def) => {
    const active = dv.store.getActive();
    if (!active) return;
    await dv.store.addView({ ...def, dashboardId: active.id });
    const collection = dv.store.getCollection(def.collectionId);
    const inst: WidgetInstance = {
      id: DashboardStore.newId(),
      type: "collection",
      x: 0,
      y: bottomRow(active.widgets),
      w: 6,
      h: 5,
      config: {
        title: def.name,
        collectionId: def.collectionId,
        viewId: def.id,
        view: def.config.view,
      },
    };
    await dv.store.addWidget(active.id, inst);
    new Notice(vt("Đã tạo view: {v0} / {name}", { v0: collection?.name || "Entity", name: def.name }));
    dv.renderAll();
  }, dv.registry.get("collection")?.data?.families).open();
}

export function openAppearance(dv: DashboardView): void {
  const active = dv.store.getActive();
  if (!active) return;
  new DashboardAppearanceModal(dv.app, active, active.theme, active.cover, async (patch) => {
    await dv.store.updateDashboardMeta(active.id, patch);
    if (patch.role === "viewer" && dv.editMode) dv.editMode = false;
    dv.renderAll();
  }).open();
}

export function openDashboardManager(dv: DashboardView): void {
  new DashboardManagerModal(
    dv.app,
    dv.store.getAll(),
    (id, name) => dv.store.renameDashboard(id, name),
    (id, name) => dv.store.duplicateDashboard(id, name),
    (id) => dv.store.removeDashboard(id),
    () => dv.renderAll()
  ).open();
}

export function openDataManager(dv: DashboardView): void {
  new DataManagerModal(
    dv.app,
    dv.store.getCollections(),
    dv.store.getViews(),
    (id, name) => dv.store.renameCollection(id, name),
    (id) => removeEntityWithUndo(dv.store, id, () => dv.renderAll()),
    (id, name) => dv.store.renameView(id, name),
    (id) => dv.store.removeView(id),
    () => dv.renderAll(),
    dv.data,
    (id, schema) => dv.store.updateCollectionSchema(id, schema),
    (id, snapshot) => dv.store.updatePublishedSnapshot(id, snapshot),
    (id, patch) => dv.store.updateViewConfig(id, patch)
  ).open();
}

/** S30b — "Dữ liệu của dashboard này…": GIỐNG HỆT openDataManager() nhưng truyền thêm `scope`
 * để modal TỰ lọc theo owned∪used∪shared (View) / usage (Entity) — mặc định chỉ dashboard này,
 * có toggle "Xem tất cả". Trước đây (S29) pre-filter cứng theo usage NGAY TẠI ĐÂY nên View mới
 * tạo cho dashboard nhưng chưa đặt widget (usage=0) bị ẩn oan; giờ truyền FULL list, lọc dời
 * vào trong modal (config-modal.ts DataManagerModal.effectiveCollections/effectiveViews). */
export function openDataManagerScoped(dv: DashboardView): void {
  const active = dv.store.getActive();
  if (!active) return;
  const allViews = dv.store.getViews();
  new DataManagerModal(
    dv.app,
    dv.store.getCollections(),
    allViews,
    (id, name) => dv.store.renameCollection(id, name),
    (id) => removeEntityWithUndo(dv.store, id, () => dv.renderAll()),
    (id, name) => dv.store.renameView(id, name),
    (id) => dv.store.removeView(id),
    () => dv.renderAll(),
    dv.data,
    (id, schema) => dv.store.updateCollectionSchema(id, schema),
    (id, snapshot) => dv.store.updatePublishedSnapshot(id, snapshot),
    (id, patch) => dv.store.updateViewConfig(id, patch),
    active.name,
    {
      dashboardId: active.id,
      usedViewIds: viewIdsUsedByDashboard(active),
      usedCollectionIds: dashboardEntityIds(active, dv.store.getRelations(), allViews),
      openWidget: (w) => openConfig(dv, w),
    }
  ).open();
}

export function openSaveTemplate(dv: DashboardView): void {
  const active = dv.store.getActive();
  if (!active) return;
  new SaveTemplateModal(dv.app, active.name, async (name, desc) => {
    const saved = await dv.store.saveActiveAsTemplate(name, desc);
    if (saved) new Notice(vt("Đã lưu template: {name}", { name: saved.name }));
  }).open();
}

export function openImportDashboard(dv: DashboardView): void {
  new ImportDashboardModal(dv.app, async (dashboard) => {
    const imported = await dv.store.importDashboard(dashboard);
    new Notice(vt("Đã import dashboard: {name}", { name: imported.name }));
    dv.renderAll();
  }).open();
}

export async function exportActiveDashboard(dv: DashboardView): Promise<void> {
  const exported = dv.store.exportActiveDashboard();
  if (!exported) return;
  const text = JSON.stringify(exported, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    new Notice(vt("Đã copy dashboard JSON vào clipboard"));
  } catch {
    const file = `Pie Dashboard - ${exported.name.replace(/[\\/:*?"<>|]/g, "-")}.json`;
    await dv.app.vault.adapter.write(file, text);
    new Notice(vt("Không copy được clipboard; đã lưu {file}", { file }));
  }
}

export function openImportTemplate(dv: DashboardView): void {
  new ImportTemplateModal(dv.app, async (template) => {
    await dv.store.importTemplate(template);
    new Notice(vt("Đã import template: {name}", { name: template.name }));
    dv.renderAll();
  }).open();
}

export async function exportActiveTemplate(dv: DashboardView): Promise<void> {
  const exported = dv.store.exportActiveDashboardBundle();
  if (!exported) return;
  const text = JSON.stringify(exported, null, 2);
  try {
    await navigator.clipboard.writeText(text);
    new Notice(vt("Đã copy template JSON vào clipboard"));
  } catch {
    const file = `Pie Dashboard Template - ${exported.name.replace(/[\\/:*?"<>|]/g, "-")}.json`;
    await dv.app.vault.adapter.write(file, text);
    new Notice(vt("Không copy được clipboard; đã lưu {file}", { file }));
  }
}

/** Config của widget KHÁC trên dashboard đang có nguồn — dùng làm nguồn gợi ý dự phòng. */
export function siblingSourceConfig(dv: DashboardView, selfId: string): Record<string, unknown> | undefined {
  const w = dv.store
    .getActive()
    ?.widgets.find((x) => x.id !== selfId && hasBinding(x.config));
  return w?.config;
}

export function openConfig(dv: DashboardView, inst: WidgetInstance): void {
  if (!inst) return; // gọi với widget không tồn tại → bỏ qua thay vì ném giữa chừng
  // Đọc TƯƠI từ store theo id. Nút Sửa giữ `inst` trong closure từ lúc render; mỗi lần lưu,
  // store tạo widget object MỚI (immutable) nên closure thành cũ. Dùng thẳng closure inst thì
  // mở lại luôn thấy config CŨ — title vừa lưu "biến mất", lưu bao nhiêu lần cũng vô nghĩa
  // (Nguyên gặp 2026-07-23). Luôn lấy bản hiện tại theo id.
  if (dv.store.getActive()?.role === "viewer") {
    new Notice(vt("Dashboard này đang ở chế độ read-only"));
    return;
  }
  const fresh = dv.store.getActive()?.widgets.find((w) => w.id === inst.id) ?? inst;
  const def = dv.registry.get(fresh.type);
  if (!def) return;
  new WidgetConfigModal(dv.app, def, fresh.config, async (cfg, type) => {
    const active = dv.store.getActive();
    if (!active) return;
    // S10.4: type đổi so với type hiện tại → cập nhật kèm; giữ nguyên nếu không đổi.
    await dv.store.updateWidgetConfig(active.id, fresh.id, cfg, type !== fresh.type ? type : undefined);
    rerenderWidget(dv, fresh.id);
    // Widget control chưa nối nguồn riêng → mượn nguồn của widget khác trên cùng dashboard
    // để ô chọn field gợi ý đúng cột (vd cột ngày của NocoDB), khỏi bắt nối nguồn lần nữa.
  }, dv.data, dv.registry, siblingSourceConfig(dv, fresh.id), dv.store, () => {
    const item = dv.gridEl?.querySelector<HTMLElement>(`.grid-stack-item[gs-id="${fresh.id}"]`);
    if (item) void deleteWidget(dv, fresh.id, item);
  }, widgetPixelSize(dv, fresh.id)).open(); // S16.3: store để wizard tạo-hoặc-tìm-lại Entity (AC1/AC3)
}

/** Cỡ px của thẻ đang hiện trên lưới (để xem trước trong cửa sổ cài đặt đúng tỷ lệ thật). */
export function widgetPixelSize(dv: DashboardView, id: string): { w: number; h: number } | undefined {
  const r = dv.gridEl?.querySelector<HTMLElement>(`.grid-stack-item[gs-id="${id}"] > .grid-stack-item-content`)?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { w: r.width, h: r.height } : undefined;
}
