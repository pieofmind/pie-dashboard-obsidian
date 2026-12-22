// Khối Nguồn của panel Sửa widget: tóm tắt Entity (S20.3), chọn View (S22.2), lối mở Quản lý dữ liệu.
// Tách khỏi WidgetConfigModal (nợ #2b): chỉ chạm app/cfg/store/dataService + vẽ lại panel.
import { App, Notice, setIcon } from "obsidian";
import type { DashboardStore } from "../store";
import type { CollectionViewType } from "../data/source-types";
import type { CollectionService } from "../data/collection-service";
import { filterViewsByCollection } from "../data/view-filter";
import { describeCollectionSource } from "../data/source-summary";
import { countWidgetsUsingCollection } from "../data/entity-usage";
import { AddViewModal } from "./add-view-modal";
import { SavedViewPickerModal } from "./saved-view-picker-modal";
import { DataManagerModal } from "./data-manager-modal";
import { removeEntityWithUndo } from "./entity-delete-undo";
import { vt } from "../i18n";

/** Phần panel Sửa widget mà khối Nguồn cần. `rerender` = vẽ lại panel. */
export interface SourceSectionCtx {
  app: App;
  cfg: Record<string, unknown>;
  store?: DashboardStore;
  dataService?: CollectionService;
  rerender(): void;
}

/** S20.3 — nhãn tiếng Việt cho kiểu View trong khối tóm tắt nguồn (AC1). */
const VIEW_TYPE_LABEL: Record<CollectionViewType, string> = {
  list: vt("Danh sách"),
  table: vt("Bảng"),
  gallery: "Gallery",
  calendar: vt("Lịch"),
  board: "Board",
  timeline: "Timeline",
};

/**
 * S20.3 (AC1/AC4) — khối tóm tắt nguồn: Entity nào, mô tả nguồn đọc được, View nếu có, lối đi
 * tới chỗ sửa thật (Data Manager). `collectionId` không phân giải được (Entity đã xoá/hỏng) →
 * AC4: nói rõ là HỎNG, không im lặng hiện ô trống — giữ nguyên đường "Kết nối nguồn dữ liệu…"
 * (renderConnectSourceButton, AC6) làm cách sửa.
 */
export function renderSourceSummary(container: HTMLElement, collectionId: string, ctx: SourceSectionCtx): void {
  const collection = ctx.store?.getCollection(collectionId);
  const box = container.createDiv({ cls: "pd-source-summary" });
  if (!collection) {
    box.addClass("pd-source-summary--broken");
    setIcon(box.createSpan({ cls: "pd-source-summary-ic" }), "alert-triangle");
    box.createSpan({ cls: "pd-source-summary-name", text: vt("Nguồn dữ liệu bị hỏng") });
    box.createDiv({
      cls: "pd-source-summary-desc",
      text: vt("Entity \"{collectionId}\" không tồn tại (đã bị xoá hoặc dữ liệu hỏng) — widget KHÔNG còn đọc được nguồn nào.", { collectionId }),
    });
    box.createDiv({
      cls: "pd-source-summary-hint",
      text: vt("Bấm \"Kết nối nguồn dữ liệu…\" bên dưới để chọn lại, hoặc mở Quản lý dữ liệu để kiểm tra."),
    });
    if (ctx.store) {
      const link = box.createEl("button", { cls: "pd-source-summary-link", text: vt("Mở Quản lý dữ liệu…") });
      link.onclick = () => openDataManager(ctx);
    }
    return;
  }

  // Icon + tên là ô lưới trực tiếp của thẻ (icon cột 1, tên cột 2 — CSS .pd-cfgx .pd-source-summary).
  setIcon(box.createSpan({ cls: "pd-source-summary-ic" }), "database");
  box.createSpan({ cls: "pd-source-summary-name", text: collection.name });
  box.createDiv({ cls: "pd-source-summary-desc", text: describeCollectionSource(collection) });

  // S21.3 (AC5) — cảnh báo DÙNG CHUNG: đếm trên TOÀN BỘ dashboard (store.getAll(), điểm dễ trượt
  // #3 — KHÔNG phải chỉ dashboard đang mở, đếm sai thì cảnh báo này sai theo). Ngưỡng > 1 (điểm
  // dễ trượt #4): đúng 1 widget dùng thì KHÔNG cảnh báo, nếu không người dùng học cách lờ đi.
  if (ctx.store) {
    const usageCount = countWidgetsUsingCollection(ctx.store.getAll(), collection.id);
    if (usageCount > 1) {
      box.createDiv({
        cls: "pd-source-summary-warn",
        text: vt("Entity này đang được {usageCount} widget dùng — sửa ở Quản lý dữ liệu sẽ ảnh hưởng CẢ {v1} widget.", { usageCount, v1: usageCount }),
      });
    }
  }

  const viewId = typeof ctx.cfg.viewId === "string" && ctx.cfg.viewId ? ctx.cfg.viewId : undefined;
  const savedView = viewId ? ctx.store?.getView(viewId) : undefined;
  if (savedView) {
    box.createDiv({
      cls: "pd-source-summary-view",
      text: vt("Xem: {name} · {kind}", { name: savedView.name, kind: VIEW_TYPE_LABEL[savedView.config.view] ?? savedView.config.view }),
    });
  }

  if (ctx.store) {
    const link = box.createEl("button", { cls: "pd-source-summary-link", text: vt("Sửa ở Quản lý dữ liệu…") });
    link.onclick = () => openDataManager(ctx);
  }
}

/**
 * S22.2 (AC1/AC2/AC3/AC5/AC6, AD-12 R8) — khối chọn View, đặt CẠNH renderSourceSummary. Widget
 * bind Entity xong nhưng trước đây KHÔNG có đường tới Saved View (dựng tay Student OS v2
 * 2026-07-24: "CÓ nút chọn View: false") — chuỗi "tạo Entity → tạo View → widget chọn View" nối
 * nốt nửa còn lại ở đây. renderBody() chỉ gọi method này khi đã bind Entity (AC4).
 */
export function renderViewPicker(container: HTMLElement, collectionId: string, ctx: SourceSectionCtx): void {
  const store = ctx.store;
  if (!store) return; // không có store thì không liệt kê/tạo được View — giữ hành vi cũ, an toàn.
  const collection = store.getCollection(collectionId);
  if (!collection) return; // Entity hỏng — renderSourceSummary() đã báo rõ, không có gì để gắn View vào.

  const viewId = typeof ctx.cfg.viewId === "string" && ctx.cfg.viewId ? ctx.cfg.viewId : undefined;
  const savedView = viewId ? store.getView(viewId) : undefined;

  const box = container.createDiv({ cls: "pd-view-picker" });
  const status = box.createDiv({ cls: "pd-view-picker-status" });
  if (viewId && !savedView) {
    // AC5 — viewId trỏ View đã bị xoá: nói rõ, KHÔNG im lặng hiện như thể chưa gắn View nào.
    setIcon(status.createSpan({ cls: "pd-view-picker-ic" }), "alert-triangle");
    status.createSpan({ cls: "pd-view-picker-broken", text: vt("View không còn — đã bị xoá, chọn lại View bên dưới.") });
  } else if (savedView) {
    setIcon(status.createSpan({ cls: "pd-view-picker-ic" }), "eye");
    status.createSpan({ text: vt("Đang dùng View: {name}", { name: savedView.name }) });
  } else {
    status.createSpan({ cls: "pd-view-picker-empty", text: vt("Chưa gắn View — dùng cấu hình trực tiếp.") });
  }

  const row = box.createDiv({ cls: "pd-view-picker-row" });

  const pickBtn = row.createEl("button", { cls: "pd-view-picker-btn pd-view-picker-pick", text: vt("Chọn View…") });
  pickBtn.onclick = () => {
    // AC3 (điểm dễ trượt #1) — CHỈ truyền View của Entity đang bind, lọc qua hàm thuần
    // filterViewsByCollection(). Không lọc → chọn nhầm View Entity khác, widget đọc nguồn A
    // hiển thị kiểu nguồn B, sai lặng lẽ.
    new SavedViewPickerModal(
      ctx.app,
      filterViewsByCollection(store.getViews(), collectionId),
      store.getCollections(),
      (id) => {
        // AC2 — CHỈ ghi cfg.viewId, KHÔNG gọi bindEntityToConfig() (hàm đó gắn lại Entity —
        // sai ngữ cảnh chọn View, không phải chọn nguồn: chỉ đổi View, không đổi Entity).
        ctx.cfg.viewId = id;
        ctx.rerender(); // AC6 — vẽ lại ngay để phản ánh View mới gắn.
      },
      vt("Chọn View")
    ).open();
  };

  const newBtn = row.createEl("button", { cls: "pd-view-picker-btn pd-view-picker-add", text: vt("Tạo View mới…") });
  newBtn.onclick = () => {
    // AC1 — điền sẵn ĐÚNG Entity đang bind: chỉ truyền [collection], không phải toàn bộ
    // store.getCollections() — AddViewModal chỉ có đúng 1 Entity để chọn, đã điền sẵn.
    new AddViewModal(ctx.app, [collection], async (def) => {
      await store.addView({ ...def, dashboardId: store.getActive()?.id });
      ctx.cfg.viewId = def.id; // AC1/AC2 — lưu xong gắn luôn vào widget, chỉ ghi viewId.
      new Notice(vt("Đã tạo view: {name}", { name: def.name }));
      ctx.rerender(); // AC6
    }).open();
  };
}

/** S20.3 (AC1) — lối đi tới chỗ sửa thật: mở DataManagerModal đã có sẵn (rename/xoá Entity/View,
 * sửa schema) — dùng lại y hệt cách view.ts openDataManager() dựng, chỉ khác nguồn gọi. */
export function openDataManager(ctx: SourceSectionCtx): void {
  const store = ctx.store;
  if (!store) return;
  new DataManagerModal(
    ctx.app,
    store.getCollections(),
    store.getViews(),
    (id, name) => store.renameCollection(id, name),
    (id) => removeEntityWithUndo(store, id, () => ctx.rerender()),
    (id, name) => store.renameView(id, name),
    (id) => store.removeView(id),
    () => ctx.rerender(),
    ctx.dataService,
    (id, schema) => store.updateCollectionSchema(id, schema),
    (id, snapshot) => store.updatePublishedSnapshot(id, snapshot),
    (id, patch) => store.updateViewConfig(id, patch)
  ).open();
}
