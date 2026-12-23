import { Notice, setIcon } from "obsidian";
import { applyCardOverride } from "./widgets/card-override";
import { GridStack } from "gridstack";
import { renderSafely } from "./widgets/widget-error";
import { clausesFor } from "./data/cross-filter-scope";
import { WidgetInstance } from "./types";
import { DashboardStore } from "./store";
import { resolveWidgetShell } from "./registry";
import { bottomRow } from "./view-helpers";
import type { DashboardView } from "./view";
import { currentParams, dispatchFilter, openAppliedFilters, removeFilter, resetInteractions, setFilterGroup, setParam, setTempDrill, setTempMetrics, setTempSort, setTempZoom } from "./view-filters";
import { openConfig } from "./view-data-menu";
import { labelSlot } from "./view-appearance";
import { dashData, decorateTitle, paintCrossRowOf, paintRowsNote, patchWidgetConfig, rerenderWidget } from "./view-widget-data";
import { vt } from "./i18n";

export async function addWidget(dv: DashboardView, type: string): Promise<void> {
  const def = dv.registry.get(type);
  const active = dv.store.getActive();
  if (!def || !active) return;
  const inst: WidgetInstance = {
    id: DashboardStore.newId(),
    type,
    x: 0,
    y: bottomRow(active.widgets),
    w: def.defaultSize.w,
    h: def.defaultSize.h,
    config: {},
  };
  await dv.store.addWidget(active.id, inst);
  addWidgetEl(dv, inst);
  await saveLayout(dv);
  // Widget mới nằm cuối board → cuộn tới để thấy ngay.
  dv.gridEl?.querySelector(`[gs-id="${inst.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

export function addWidgetEl(dv: DashboardView, inst: WidgetInstance): void {
  if (!dv.grid || !dv.gridEl) return;
  dv.emptyEl?.remove();
  const item = dv.gridEl.createDiv({ cls: "grid-stack-item" });
  item.setAttribute("gs-id", inst.id);
  item.setAttribute("gs-x", String(inst.x));
  item.setAttribute("gs-y", String(inst.y));
  item.setAttribute("gs-w", String(inst.w));
  item.setAttribute("gs-h", String(inst.h));

  const def = dv.relationGuard(dv.registry.get(inst.type), inst);
  const content = item.createDiv({ cls: "grid-stack-item-content pd-widget" });
  // S8.2 — shell chuẩn (data-shell) + class cũ pd-bare/pd-flush song song để CSS cũ tiếp tục khớp.
  const shell = resolveWidgetShell(def, inst.config ?? {});
  content.setAttribute("data-shell", shell);
  if (shell === "bare") content.addClass("pd-bare");
  if (shell === "flush") content.addClass("pd-flush");
  if (inst.config.rail) content.addClass("pd-rail");
  if (inst.config.compact) content.addClass("pd-compact-widget");
  // Gọn: ẩn tag loại ("DONUT + LEGEND") và dòng mô tả của thẻ lifeCard — vỏ trang danh mục, thừa trên dashboard thật.
  if (inst.config.quiet === true || inst.config.quiet === "true") content.addClass("pd-quiet");
  applyCardOverride(content, inst.config);

  // S27 — 1 đường header duy nhất: body(=card) là firstElementChild trực tiếp; MỌI header do
  // chính widget tự render TRONG card (collection, academic-calendar, timetable…). gridstack
  // sizeToContent đo content.firstElementChild = body → đúng (body chứa cả header).
  // Nút edit/del tạo SAU (position:absolute) để không bị đo nhầm.
  const body: HTMLElement = content.createDiv({ cls: "pd-widget-body" });
  if (dv.editMode) {
    const edit = content.createDiv({ cls: "pd-widget-edit", attr: { "aria-label": vt("Sửa widget") } });
    setIcon(edit, "settings-2");
    edit.onclick = (e) => {
      e.stopPropagation();
      openConfig(dv, inst);
    };
    const del = content.createDiv({ cls: "pd-widget-del", attr: { "aria-label": vt("Xoá widget") } });
    setIcon(del, "x");
    del.onclick = async (e) => {
      e.stopPropagation();
      await deleteWidget(dv, inst.id, item);
    };
  }
  const renderCmp = dv.renderCmp;
  if (def && renderCmp) {
    const cleanup = renderSafely(inst.type, body, () => def.render(body, inst, {
      app: dv.app,
      editMode: dv.editMode,
      component: renderCmp,
      data: dashData(dv),
      store: dv.store,
      requestRerender: () => rerenderWidget(dv, inst.id),
      updateConfig: (patch) => patchWidgetConfig(dv, inst.id, patch),
      globalFilters: dv.filtersFor(inst.id),
      filtersForEntity: (id) => clausesFor(dv.filters.entries(), dv.entityOfWidget, id, dv.store.getRelations(), dv.relationFilters),
      labelSlot: (label) => labelSlot(dv, label),
      compareDefault: dv.tempCompare ?? dv.store.getActive()?.compare,
      copyStateLink: () => void dv.copyStateLink(),
      dispatchFilter: (clause) => dispatchFilter(dv, clause, inst.id),
      setFilterGroup: (ownerId, clauses) => setFilterGroup(dv, ownerId, clauses),
      params: currentParams(dv),
      setParam: (name, value) => setParam(dv, name, value),
      resetInteractions: () => resetInteractions(dv, inst.id),
      tempZoom: dv.tempZooms.get(inst.id),
      setTempZoom: (zoom) => setTempZoom(dv, inst.id, zoom),
      tempSort: dv.tempSorts.get(inst.id),
      setTempSort: (sort) => setTempSort(dv, inst.id, sort),
      tempDrill: dv.tempDrills.get(inst.id),
      setTempDrill: (level) => setTempDrill(dv, inst.id, level),
      tempMetrics: dv.tempMetrics.get(inst.id),
      setTempMetrics: (t) => setTempMetrics(dv, inst.id, t),
      openAppliedFilters: () => openAppliedFilters(dv, inst.id),
      removeFilter: (clause) => removeFilter(dv, clause),
      openConfig: () => openConfig(dv, inst),
      widgetId: inst.id,
      ownFilters: dv.filters.own(inst.id),
      shouldAutoApplyFilter: dv.filters.shouldAutoApply(inst.id),
    }));
    if (cleanup) dv.widgetCleanups.set(inst.id, cleanup);
    decorateTitle(dv, body, inst);
    paintCrossRowOf(dv, body, inst);
    paintRowsNote(dv, body, inst);
  } else {
    body.setText(`? widget "${inst.type}"`);
  }
  // E5e — widget "content-driven" (list/task-table/pomodoro/quote...) co cao theo nội dung thật
  // thay vì luôn full h×GRID_CELL_HEIGHT cứng. minH=2 chặn co rúm khi rỗng, trừ heading (default h=1
  // đã tối giản sẵn — ép minH=2 sẽ làm nó cao gấp đôi vô lý).
  // QUAN TRỌNG: gridstack makeWidget(el, options) — nếu options truyền vào là truthy, nó BỎ QUA hẳn
  // việc đọc gs-x/gs-y/gs-w/gs-h/gs-id đã set ở trên (node = node || dv._readAttr(el) trong
  // gridstack.js), rồi _writeAttr() còn XOÁ gs-id khỏi DOM vì node.id=undefined → widget "mất tích"
  // thành id="undefined" type="placeholder" ở saveLayout() lần kế. Phải tự mang đủ id/x/y/w/h vào
  // options để không bao giờ rơi vào nhánh đọc lại DOM.
  // `hug: false` → thẻ giãn kín ô như template (bố cục xếp hàng đều); mặc định theo Kiểu widget.
  const hugOff = inst.config?.hug === false || inst.config?.hug === "false";
  const hug = hugOff ? false : typeof def?.hugContent === "function" ? def.hugContent(inst.config ?? {}) : def?.hugContent;
  dv.grid.makeWidget(item, {
    id: inst.id,
    x: inst.x,
    y: inst.y,
    w: inst.w,
    h: inst.h,
    ...(hug ? { sizeToContent: true, minH: Math.min(2, def!.defaultSize.h) } : {}),
  });
  // gridstack chỉ đo sizeToContent lúc gắn widget; nội dung tải từ vault (bất đồng bộ) về sau
  // thì phải đo lại, không card bị chốt ở chiều cao lúc mới có tiêu đề.
  if (hug) {
    dv.hugObservers.get(inst.id)?.disconnect();
    let frame = 0;
    const ro = new ResizeObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (item.isConnected) GridStack.resizeToContentCB?.(item);
      });
    });
    ro.observe(body);
    dv.hugObservers.set(inst.id, ro);
  }
}

export async function deleteWidget(dv: DashboardView, widgetId: string, el: HTMLElement): Promise<void> {
  const active = dv.store.getActive();
  if (!active || !dv.grid) return;
  await flushLayoutSave(dv); // bố cục vừa kéo vào store trước, để bản chụp Undo của lần xoá đúng chỗ
  const c = dv.widgetCleanups.get(widgetId);
  if (c) {
    c();
    dv.widgetCleanups.delete(widgetId);
  }
  dv.hugObservers.get(widgetId)?.disconnect();
  dv.hugObservers.delete(widgetId);
  dv.grid.removeWidget(el, true);
  await dv.store.removeWidget(active.id, widgetId);
  dv.syncEmpty();
  showDeleteUndo(dv, active.id);
}

/** Báo đã xoá kèm nút Hoàn tác (máy không bàn phím không có Cmd/Ctrl+Z). Dùng chung ngăn xếp Undo của phiên Edit. */
function showDeleteUndo(dv: DashboardView, dashboardId: string): void {
  dv.hideUndoNotice();
  const mark = dv.store.editHistoryMark(dashboardId);
  if (!mark) return;
  const frag = createFragment((f) => {
    f.createSpan({ text: vt("Đã xoá widget ") });
    f.createEl("button", { text: vt("Hoàn tác") }).onclick = () => {
      dv.hideUndoNotice();
      void undoDelete(dv, dashboardId, mark);
    };
  });
  dv.undoNotice = new Notice(frag, 10000);
}

/** Chỉ lùi khi lần xoá vẫn là bước sửa gần nhất; đã sửa gì khác thì báo, không lùi nhầm bước đó. */
export async function undoDelete(dv: DashboardView, dashboardId: string, mark: object): Promise<void> {
  if (dv.store.getActive()?.id === dashboardId && dv.store.editHistoryMark(dashboardId) === mark) return runHistory(dv, "undo");
  new Notice(vt("Đã có thay đổi khác sau khi xoá — bấm Cmd/Ctrl+Z để lùi từng bước."));
}

/** #67 — ghi ngay bố cục đang chờ debounce (phần đồng bộ của saveLayout đã cập nhật store). */
export async function flushLayoutSave(dv: DashboardView): Promise<void> {
  if (dv.saveTimer === null) return;
  window.clearTimeout(dv.saveTimer);
  dv.saveTimer = null;
  await saveLayout(dv);
}

/** #67 — chụp bước Undo trước khi kéo/đổi cỡ; xả bản lưu lần kéo trước để hai lần kéo không gộp làm một. */
export function checkpointLayout(dv: DashboardView): void {
  const active = dv.store.getActive();
  if (!active) return;
  void flushLayoutSave(dv);
  dv.hideUndoNotice();
  dv.store.checkpointWidgets(active.id);
}

/** #67 — Undo/redo một bước sửa dashboard rồi vẽ lại. */
export async function runHistory(dv: DashboardView, action: "undo" | "redo"): Promise<void> {
  if (!dv.editMode) return;
  const active = dv.store.getActive();
  if (!active) return;
  try {
    // Lượt lưu bố cục còn chờ mà chạy SAU undo sẽ ghi lại vị trí cũ đè kết quả → xả trước.
    await flushLayoutSave(dv);
    const moved = action === "undo" ? await dv.store.undoWidgets(active.id) : await dv.store.redoWidgets(active.id);
    if (moved) dv.renderAll();
    else new Notice(action === "undo" ? vt("Không còn bước nào để hoàn tác") : vt("Không còn bước nào để làm lại"));
  } catch (err) {
    console.error(vt("[PieDashboard] hoàn tác/làm lại lỗi"), err);
    new Notice(vt("Không hoàn tác được, xem console"));
  }
}

/** Đọc layout hiện tại từ gridstack → merge config cũ theo id → lưu store. */
/** Debounce ghi layout — GridStack bắn 'change' liên tục khi kéo. */
export function scheduleSave(dv: DashboardView): void {
  if (dv.saveTimer !== null) window.clearTimeout(dv.saveTimer);
  dv.saveTimer = window.setTimeout(() => {
    dv.saveTimer = null;
    void saveLayout(dv);
  }, 400);
}

export async function saveLayout(dv: DashboardView): Promise<void> {
  const active = dv.store.getActive();
  if (!active || !dv.grid || dv.layoutMode !== "full") return;
  const nodes = dv.grid.save(false) as Array<{
    id?: string | number;
    x?: number;
    y?: number;
    w?: number;
    h?: number;
  }>;
  // Lưới đang vẽ dashboard khác dashboard active (đổi active mà chưa vẽ lại) → ghi bố cục của nó đè
  // lên dashboard kia, mọi widget thành placeholder rỗng. Không khớp trọn bộ id thì không ghi gì.
  if (active.id !== dv.lastDashboardId) return;
  const byId = new Map(active.widgets.map((w) => [w.id, w]));
  if (nodes.some((n) => !byId.has(String(n.id)))) return;
  // Gộp: chỉ đổi vị trí widget có ô trên lưới. Widget chưa có ô (vừa thêm qua store bởi agent/Gói,
  // view nhúng chưa vẽ) phải giữ nguyên — trước đây cả danh sách bị thay bằng ô lưới nên chúng mất.
  const pos = new Map(nodes.map((n) => [String(n.id), n]));
  const widgets: WidgetInstance[] = active.widgets.map((prev) => {
    const n = pos.get(prev.id);
    if (!n) return prev;
    return {
      ...prev,
      x: n.x ?? 0,
      y: n.y ?? 0,
      w: n.w ?? 1,
      h: n.h ?? 1,
      config: dv.unhugged.has(prev.id) ? { ...prev.config, hug: false } : prev.config,
    };
  });
  await dv.store.saveWidgets(active.id, widgets);
}
