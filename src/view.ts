import type { SortSpec } from "./data/sort-rows";
import { type CompareSetting } from "./data/compare-period";
import type { Zoom } from "./data/zoom";
import { Component, ItemView, Menu, Notice, WorkspaceLeaf, setIcon } from "obsidian";
import { type LayoutMode, layoutModeFor, stackForNarrow, widenForMedium } from "./narrow-layout";
import { GridStack, type GridItemHTMLElement } from "gridstack";
import { renderWidgetError } from "./widgets/widget-error";
import { CollectionService } from "./data/collection-service";
import { FilterSession } from "./data/filter-session";
import { historyKeyAction } from "./edit-history";
import { captureLinkState, resolveLinkState, restoreLinkState, stateLinkUrl, type LinkState } from "./data/state-link";
import { type TempMetrics } from "./data/metric-options";
import { clausesFor, relationFailure, relationTasks, scopedEntries } from "./data/cross-filter-scope";
import { relationClause } from "./data/relations";
import { applyQuery } from "./data/query";
import type { CollectionItem } from "./data/source-types";
import { FilterClause } from "./data/source-types";
import { dashboardRemoteSources, mountFreshLine } from "./fresh-line";
import { DashboardDef, GRID_CELL_HEIGHT, GRID_COLUMNS, VIEW_TYPE_DASHBOARD, WidgetInstance } from "./types";
import { DashboardStore } from "./store";
import { WidgetDef, WidgetRegistry } from "./registry";
import { effectiveSchemasFor, sameSource } from "./data/effective-schema";
import { sidebarHidden } from "./view-helpers";
import { broadcastFilters, closeAppliedPanel, renderAppliedPanel, renderFilterBar } from "./view-filters";
import { closeSwitcher, openDashboardSwitcher, openOverflowMenu, toggleLock } from "./view-switcher";
import { closeDataMenu, openDataMenu } from "./view-data-menu";
import { closeAppearance, openAppearanceMenu } from "./view-appearance";
import { applyDashboardTheme, readGapPx, renderBackground, renderDashboardCover, renderSearchHero, renderSidebar } from "./view-chrome";
import { closePalette, openAddMenu, type PaletteCategory } from "./view-palette";
import { addWidgetEl, checkpointLayout, runHistory, saveLayout, scheduleSave } from "./view-layout";
import { dashData, listenLargeData, renderCrossPill, rerenderWidget } from "./view-widget-data";
import { vt } from "./i18n";

/* Thẻ tự co: hiển thị giãn kín ô (min-height:100%), nhưng gridstack phải đo chiều cao TỰ NHIÊN.
   Ô làm tròn lên bội số hàng → nếu thẻ giữ chiều cao tự nhiên thì dưới thẻ trống tới ~1 hàng.
   Đo trong lúc gắn .pd-measuring (min-height:0), rồi gỡ — cùng một task nên không nháy. */
GridStack.resizeToContentCB = (el) => {
  const grid = (el).gridstackNode?.grid;
  if (!grid) return;
  el.classList.add("pd-measuring");
  grid.resizeToContent(el);
  el.classList.remove("pd-measuring");
};

/**
 * DashboardView — custom tab hiển thị 1 dashboard bằng gridstack.
 * Edit mode: kéo-thả + resize + thêm/xoá widget. View mode: khoá tĩnh.
 * Mọi thay đổi layout tự lưu vào store (data.json).
 * Các nhóm việc lớn tách ra view-*.ts dạng hàm nhận view (dv) — state vẫn ở lớp này.
 */
export class DashboardView extends ItemView {
  grid: GridStack | null = null;
  gridEl: HTMLElement | null = null;
  /** Cột phải (.pd-body) — offset-parent cho FAB/popover/palette + neo toạ độ. */
  bodyEl: HTMLElement | null = null;
  editMode = false;
  /** Bố cục đang vẽ; khác "full" thì là bố cục tạm theo bề ngang, không được lưu. */
  layoutMode: LayoutMode = "full";
  private phonePreview = false;
  /** Cờ báo lần renderAll kế tiếp là do BẬT edit-mode → cho rail trượt vào (animate). */
  private animateRailIn = false;
  cleanups: Array<() => void> = [];
  widgetCleanups = new Map<string, () => void>();
  /** Widget co theo nội dung: theo dõi thân widget để đo lại khi nội dung tải bất đồng bộ xong. */
  hugObservers = new Map<string, ResizeObserver>();
  unhugged = new Set<string>();
  renderCmp: Component | null = null;
  saveTimer: number | null = null;
  /** Thông báo "Đã xoá widget · Hoàn tác" đang hiện. */
  undoNotice: Notice | null = null;
  /** Khối mời thêm widget / cài Gói khi dashboard chưa có widget. */
  emptyEl: HTMLElement | null = null;
  /** Popover Dashboard switcher đang mở (S1.2) — null nếu đóng. */
  switcherEl: HTMLElement | null = null;
  /** Panel Widget palette đang mở (S1.3) — null nếu đóng. */
  paletteEl: HTMLElement | null = null;
  /** Preview widget thật trong palette: vòng đời riêng, dọn khi đóng/đổi tab. */
  paletteCmp: Component | null = null;
  paletteIo: IntersectionObserver | null = null;
  paletteCat: PaletteCategory = "all";
  paletteQuery = "";
  /** Popover Giao diện đang mở (S1.5) — null nếu đóng. */
  appearanceEl: HTMLElement | null = null;
  /** #51 — bảng "Bộ lọc đang áp dụng" đang mở (Widget nào + phần tử DOM) — null nếu đóng. */
  appliedPanel: { widgetId: string; el: HTMLElement | null } | null = null;
  /** Popover Dữ liệu đang mở (S1.6) — null nếu đóng. */
  dataMenuEl: HTMLElement | null = null;
  /** Global cross-filter state (AD-2: IN-MEMORY, cấm persist vào data.json). Reset khi đổi dashboard. */
  /** Phiên lọc (AD-6) — logic thuần nằm ở data/filter-session, có test riêng. */
  filters = new FilterSession();
  /** #50 — sắp xếp tạm theo Widget (Trạng thái tạm: trong bộ nhớ, không ghi file). */
  tempSorts = new Map<string, SortSpec>();
  tempZooms = new Map<string, Zoom>();
  /** #52 — mức Xem chi tiết tạm theo Widget (Trạng thái tạm, không ghi file). */
  tempDrills = new Map<string, string>();
  /** #55 — Chỉ số tuỳ chọn / khoảng Thanh trượt của người xem, theo widget. */
  tempMetrics = new Map<string, TempMetrics>();
  /** #66 — So sánh mở từ link trạng thái (Trạng thái tạm, không ghi file); undefined = So sánh đã lưu của Dashboard. */
  tempCompare: CompareSetting | undefined;
  /** #62 — giá trị Parameter người xem đặt (Trạng thái tạm); mặc định nằm trong config Bộ lọc của Dashboard. */
  tempParams = new Map<string, number | string>();
  get globalFilters(): FilterClause[] {
    return this.filters.all();
  }
  /** #58 — bảng "Các bộ lọc đang áp dụng" cấp dashboard (Tác động lên) đang mở; chỉ mở khi bấm nút "Xem tác động". */
  crossPanelOpen = false;
  /** #58 — Entity (collectionId) Widget đọc; undefined = không Bind hoặc không còn trên dashboard. */
  entityOfWidget = (id: string | undefined): string | undefined => {
    const c = this.store.getActive()?.widgets.find((w) => w.id === id)?.config?.collectionId;
    return typeof c === "string" && c ? c : undefined;
  };
  /** #58 — chỉ clause thật sự tác động lên Widget này (cùng Entity với Widget phát). */
  entriesFor(id: string) {
    return scopedEntries(this.filters.entries(), this.entityOfWidget, this.entityOfWidget(id), this.store.getRelations());
  }
  /** #63 — clause phía một đã dịch sang khoá phía nhiều, theo relationKey; dựng lại trước mỗi lần broadcast. */
  relationFilters = new Map<string, FilterClause>();
  filtersFor(id: string): FilterClause[] {
    return clausesFor(this.filters.entries(), this.entityOfWidget, this.entityOfWidget(id), this.store.getRelations(), this.relationFilters);
  }
  /** Phân giải wikilink như Obsidian (đích file thật). */
  private resolveLink = (link: string): string | undefined => this.app.metadataCache.getFirstLinkpathDest(link, "")?.path;
  private async entityRows(id: string): Promise<CollectionItem[]> {
    const c = this.store.getCollection(id);
    // #80 — dịch lọc qua Quan hệ chỉ đọc khoá (cột phân nhóm của bảng tổng hợp) → đọc được bảng tổng hợp.
    return c ? dashData(this).load(c.source, undefined, { view: "list" }, { rollup: true }) : [];
  }
  /** Lỗi nạp phía kia khi dịch, theo relationKey — Widget nhận hiện khối lỗi thay vì 0 dòng. */
  relationFailures = new Map<string, string>();
  /** Chống kết quả dịch cũ về muộn ghi đè kết quả mới (bấm lọc nhanh liên tiếp). */
  relationGen = 0;
  /** #63 — dịch mọi clause cần lan qua Quan hệ (nạp hai phía) trước khi vẽ, để Widget phía nhiều không ra 0 dòng. Trả false khi đã có lượt mới hơn. */
  async prepareRelationFilters(): Promise<boolean> {
    const gen = ++this.relationGen;
    const next = new Map<string, FilterClause>();
    const failures = new Map<string, string>();
    const rows = new Map<string, Promise<CollectionItem[]>>();
    const load = (id: string) => rows.get(id) ?? rows.set(id, this.entityRows(id)).get(id)!;
    for (const t of relationTasks(this.filters.entries(), this.entityOfWidget, this.store.getRelations())) {
      try {
        const [one, many] = await Promise.all([load(t.rel.toEntity), load(t.rel.fromEntity)]);
        next.set(t.key, relationClause(t.clause, one, t.rel, many, this.resolveLink, (r, c) => applyQuery(r, { filter: { and: [c] } })));
      } catch (err) {
        const name = (id: string) => this.store.getCollection(id)?.name ?? id;
        failures.set(t.key, vt("Không lọc lan qua Quan hệ {v0} → {v1} được: {v2}", { v0: name(t.rel.fromEntity), v1: name(t.rel.toEntity), v2: err instanceof Error ? err.message : String(err) }));
      }
    }
    if (gen !== this.relationGen) return false;
    this.relationFilters = next;
    this.relationFailures = failures;
    return true;
  }
  /** Lọc lan tới Widget này hỏng (nạp phía kia lỗi) → vẽ khối lỗi rõ thay vì số sai (0 dòng im lặng). */
  relationGuard(def: WidgetDef | undefined, inst: WidgetInstance): WidgetDef | undefined {
    const msg = def && relationFailure(this.filters.entries(), this.entityOfWidget, this.entityOfWidget(inst.id), this.store.getRelations(), this.relationFailures);
    return def && msg ? { ...def, render: (body) => renderWidgetError(body, new Error(msg), inst.type) } : def;
  }
  /** Khoá bản dịch hiện có — để biết dữ liệu/Quan hệ đổi có làm bản dịch đổi không (tránh vẽ lại thừa). */
  private relationSnapshot(): string {
    return JSON.stringify([[...this.relationFilters], [...this.relationFailures]]);
  }
  /** Dữ liệu hay Quan hệ đổi khi đang có Cross-filter lan → dịch lại; chỉ vẽ lại khi bản dịch đổi. */
  private refreshRelationFilters(): void {
    if (!relationTasks(this.filters.entries(), this.entityOfWidget, this.store.getRelations()).length) return;
    const before = this.relationSnapshot();
    void this.prepareRelationFilters().then((fresh) => {
      if (fresh && this.relationSnapshot() !== before) this.renderAll();
    });
  }
  /** Dashboard vừa render — dùng để reset globalFilters khi active đổi (không reset khi re-render do filter). */
  lastDashboardId: string | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    readonly store: DashboardStore,
    readonly registry: WidgetRegistry,
    readonly data: CollectionService,
    /** Dashboard vừa vẽ xong → hẹn kiểm lại chính nó (note Kiểm dashboard khỏi bị cũ). */
    private onRendered?: () => void,
    private onInstallPack?: () => void
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_DASHBOARD;
  }
  getDisplayText(): string {
    const a = this.store.getActive();
    return a ? `Dashboard · ${a.name}` : "Dashboard";
  }
  getIcon(): string {
    return "layout-dashboard";
  }

  async onOpen(): Promise<void> {
    listenLargeData(this);
    // Chế độ "Theo theme" phải đổi NGAY khi người dùng bật/tắt dark mode của Obsidian —
    // chỉ cập nhật thuộc tính (CSS lo phần còn lại), không rebuild để khỏi mất trạng thái cuộn.
    this.registerEvent(
      this.app.workspace.on("css-change", () => applyDashboardTheme(this, this.contentEl, this.store.getActive()))
    );

    // Esc: đóng popover/palette đang mở trước, không thì thoát Edit mode.
    // Chỉ xử lý khi view đang active và không có modal/menu đang mở.
    this.registerDomEvent(window.document, "keydown", (evt: KeyboardEvent) => {
      if (evt.key !== "Escape") return;
      if (this.app.workspace.getActiveViewOfType(DashboardView) !== this) return;
      if (activeDocument.querySelector(".modal-container, .menu")) return;
      if (this.switcherEl) {
        evt.preventDefault();
        closeSwitcher(this);
        return;
      }
      if (this.paletteEl) {
        evt.preventDefault();
        closePalette(this);
        return;
      }
      if (this.appearanceEl) {
        evt.preventDefault();
        closeAppearance(this);
        return;
      }
      if (this.dataMenuEl) {
        evt.preventDefault();
        closeDataMenu(this);
        return;
      }
      if (this.appliedPanel) {
        evt.preventDefault();
        closeAppliedPanel(this);
        return;
      }
      if (!this.editMode) return;
      evt.preventDefault();
      this.exitEditMode();
    });
    // #67 — Cmd/Ctrl+Z hoàn tác, Cmd/Ctrl+Shift+Z làm lại; chỉ trong Edit mode, không khi modal/menu đang mở.
    this.registerDomEvent(window.document, "keydown", (evt: KeyboardEvent) => {
      if (!this.editMode || this.app.workspace.getActiveViewOfType(DashboardView) !== this) return;
      if (activeDocument.querySelector(".modal-container, .menu")) return;
      const action = historyKeyAction(evt);
      if (!action) return;
      evt.preventDefault();
      void runHistory(this, action);
    });
    // Click ngoài popover → đóng (palette chỉ đóng qua Esc/×, xem openAddMenu).
    this.registerDomEvent(window.document, "mousedown", (evt: MouseEvent) => {
      const target = evt.target as Node;
      // Bấm trong modal mở từ switcher (xác nhận xoá) không tính là bấm ra ngoài: switcher giữ mở để refresh danh sách.
      const inModal = target.instanceOf(Element) && target.closest(".modal-container") !== null;
      if (this.switcherEl && !inModal && !this.switcherEl.contains(target)) closeSwitcher(this);
      if (this.appearanceEl && !this.appearanceEl.contains(target)) closeAppearance(this);
      if (this.dataMenuEl && !this.dataMenuEl.contains(target)) closeDataMenu(this);
    });
    // ADR-0008 — file dashboard đổi/xoá trên đĩa (agent, relay, sửa tay) → vẽ lại.
    this.register(this.store.onChange(() => {
      this.renderAll();
      this.refreshRelationFilters(); // Quan hệ / Entity đổi → bản dịch cũ có thể sai
    }));
    this.register(this.data.subscribe(() => this.refreshRelationFilters()));
    // Schema hiệu lực của một nguồn vừa nạp xong / đổi → vẽ lại đúng các widget đọc Entity của nguồn đó
    // (lượt vẽ đầu chỉ có Schema khai tay + bản chụp kho; giờ mới có Field suy từ dữ liệu).
    this.register(effectiveSchemasFor(this.data).onChange((source) => {
      for (const w of this.store.getActive()?.widgets ?? []) {
        const c = this.store.getCollection(this.entityOfWidget(w.id));
        if (c && sameSource(c.source, source)) rerenderWidget(this, w.id);
      }
    }));
    this.renderAll();
  }

  /** Vẽ lại theo dashboard đang active — dùng khi lệnh ngoài view đổi dashboard (mở file dạng dashboard). */
  /** Bật/tắt xem thử dashboard ở bề ngang điện thoại. */
  togglePhonePreview(): void {
    this.phonePreview = !this.phonePreview;
    this.renderAll();
  }

  onResize(): void {
    // Qua ngưỡng hẹp/rộng thì vẽ lại bố cục; trong ngưỡng gridstack tự co.
    if (this.editMode || this.phonePreview || !this.grid) return;
    const px = this.contentEl.clientWidth;
    if (px > 0 && layoutModeFor(px) !== this.layoutMode) this.renderAll();
  }

  refreshFromCommand(): void {
    this.renderAll();
  }

  /** #66 — chép link `obsidian://pie-dashboard?…` giữ Cross-filter, Bộ lọc (gồm Phạm vi ngày) và So sánh đang xem. */
  async copyStateLink(): Promise<void> {
    const active = this.store.getActive();
    if (!active) return;
    const url = stateLinkUrl(captureLinkState(active.id, this.filters.entries(), this.tempCompare ?? active.compare, Object.fromEntries(this.tempParams)));
    try {
      await navigator.clipboard.writeText(url);
      new Notice(vt("Đã sao chép link trạng thái — dán vào note dạng [tên](link) hoặc gửi đi để mở lại đúng bộ lọc."));
    } catch (err) {
      console.error("[PieDashboard] copy state link failed", err);
      new Notice(vt("Không sao chép được vào clipboard."));
    }
  }

  /** #66 — mở trạng thái từ link (main đã chọn Dashboard): đối chiếu Widget/Field còn không, áp rồi vẽ lại. */
  openLinkState(state: LinkState, parsedDropped: number): void {
    const r = resolveLinkState(state, this.store.getAll().find((d) => d.id === state.dashboardId), (id) => this.store.getCollection(id), parsedDropped);
    if (!r.ok) {
      new Notice(r.error);
      return;
    }
    const active = this.store.getActive();
    if (!active || active.id !== state.dashboardId) return;
    // Chỉ thay phiên lọc + So sánh tạm; không đụng widget nên ngăn Undo/redo của Dashboard giữ nguyên.
    this.syncSession(active);
    restoreLinkState(this.filters, r.entries, active.widgets.map((w) => w.id));
    this.tempCompare = r.compare;
    this.tempParams = new Map(Object.entries(r.params ?? {}));
    if (r.message) new Notice(r.message);
    broadcastFilters(this);
  }

  private forwardedDoc: Document | null = null;
  /** gridstack nghe mousemove/mouseup trên `document` của cửa sổ CHÍNH → trong cửa sổ tách riêng
   *  kéo/đổi cỡ widget không ăn. Chuyển tiếp sự kiện của cửa sổ đó sang document chính. */
  private forwardPopoutPointer(): void {
    const doc = this.containerEl.ownerDocument;
    if (doc === window.document || doc === this.forwardedDoc) return;
    this.forwardedDoc = doc;
    for (const type of ["mousemove", "mouseup"] as const) {
      this.registerDomEvent(doc, type, (e: MouseEvent) => window.document.dispatchEvent(new MouseEvent(type, e)), { capture: true });
    }
  }

  async onClose(): Promise<void> {
    this.destroyGrid();
  }

  private destroyGrid(): void {
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    this.widgetCleanups.forEach((fn) => fn());
    this.widgetCleanups.clear();
    this.hugObservers.forEach((o) => o.disconnect());
    this.hugObservers.clear();
    if (this.renderCmp) {
      this.removeChild(this.renderCmp);
      this.renderCmp = null;
    }
    // Flush layout đang chờ trước khi huỷ grid (đọc grid xong mới destroy).
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
      if (this.grid) void saveLayout(this);
    }
    if (this.grid) {
      this.grid.destroy(false);
      this.grid = null;
    }
  }

  /**
   * Reset cross-filter khi ĐỔI dashboard (AD-2: transient, không mang filter sang dashboard khác).
   * Re-render do dispatch/gỡ filter giữ nguyên active.id → không reset.
   */
  private syncSession(active: DashboardDef | null): void {
    if ((active?.id ?? null) === this.lastDashboardId) return;
    this.filters.reset();
    this.tempCompare = undefined;
    this.tempParams = new Map();
    if (this.lastDashboardId) this.store.setEditHistory(this.lastDashboardId, false);
    this.lastDashboardId = active?.id ?? null;
  }

  /** Dựng lại toàn bộ view (toolbar + grid) từ store. */
  renderAll(): void {
    this.destroyGrid();
    this.hideUndoNotice();
    // root.empty() bên dưới xoá luôn popover/palette đang mount rời (nếu có) → reset ref.
    this.switcherEl = null;
    this.paletteEl = null;
    this.appearanceEl = null;
    this.dataMenuEl = null;
    const root = this.contentEl;
    root.empty();
    root.addClass("pd-root");
    const active = this.store.getActive();
    this.syncSession(active);
    // #67 — ngăn xếp Undo/redo sống đúng trong một phiên Edit; ra chế độ xem thì xoá.
    if (active) this.store.setEditHistory(active.id, this.editMode);
    applyDashboardTheme(this, root, active);

    // ── Tầng ngoài cùng: rail (flex sibling trái) | sidebar | body (cột phải) ──
    // Rail & body KHÔNG nằm trong vùng cuộn → không bị content đè, không trôi khi cuộn.
    const rail = root.createDiv({ cls: "pd-edit-rail" });
    this.renderRail(rail, active);

    // Sidebar là trang trí (logo/đồng hồ/nav tĩnh) — ẩn được per-dashboard (S14.2).
    if (active && !sidebarHidden(active)) renderSidebar(this, root);

    const body = root.createDiv({ cls: "pd-body" });
    this.bodyEl = body;

    // View mode = 0-chrome tuyệt đối: không có dải tiêu đề, chỉ FAB.
    // Vùng cuộn: chỉ chứa cover + grid widget.
    renderBackground(this, body, active);
    const scroll = body.createDiv({ cls: "pd-scroll" });
    // Filter bar (S4.3): chip mảnh trong flow content, CHỈ render khi có filter (triết lý 0-chrome).
    renderFilterBar(this, scroll);
    // Cover full-bleed: render vào .pd-scroll (không padding) → tràn sát mép trái/phải/trên.
    this.renderCmp = new Component();
    this.addChild(this.renderCmp);
    // Bố cục "Tập trung tìm kiếm": khối tiêu đề + thanh tìm giữa trang thay cho ảnh bìa.
    if (active?.layout === "search") renderSearchHero(this, scroll, active);
    else renderDashboardCover(this, scroll, active);
    const main = scroll.createDiv({ cls: "pd-main" });
    // #78 — MỘT dòng "Dữ liệu cập nhật lúc …" ở đầu dashboard (chỉ khi dashboard có Entity nguồn ngoài vault).
    if (active) this.cleanups.push(mountFreshLine(main.createDiv(), this.data, dashboardRemoteSources(active, this.store, this.data)));

    // Màn hẹp: xếp một cột chỉ lúc vẽ; vào Sửa thì luôn bố cục 12 cột thật.
    this.layoutMode = this.editMode ? "full" : this.phonePreview ? "narrow" : layoutModeFor(root.clientWidth);
    main.toggleClass("pd-phone-preview", this.phonePreview && !this.editMode);
    this.gridEl = main.createDiv({ cls: "grid-stack pd-grid" });
    this.forwardPopoutPointer();
    this.grid = GridStack.init(
      {
        column: this.layoutMode === "narrow" ? 1 : GRID_COLUMNS,
        cellHeight: GRID_CELL_HEIGHT,
        margin: readGapPx(this, this.gridEl),
        float: false,
        staticGrid: !this.editMode,
        // Kéo đổi kích thước từ cả 4 cạnh và 4 góc (như Hearth).
        resizable: { handles: "n,ne,e,se,s,sw,w,nw" },
      },
      this.gridEl
    );
    this.grid.on("change", () => scheduleSave(this));
    // #67 — một lần kéo = một bước Undo: chụp lúc BẮT ĐẦU kéo/đổi cỡ (lưu bố cục không tự thành bước).
    this.grid.on("dragstart", () => checkpointLayout(this));
    // Thẻ tự co (sizeToContent) bị gridstack ép chiều cao theo nội dung → tay kéo cao/thấp không ăn.
    // Người dùng tự kéo thì tay thắng: tắt tự co cho thẻ đó và lưu hug:false.
    this.grid.on("resizestart", (_e, el) => {
      checkpointLayout(this);
      const node = (el).gridstackNode;
      if (!node?.sizeToContent) return;
      node.sizeToContent = false;
      // dd-resizable chụp cờ này lúc bắt đầu kéo và chặn kéo dọc (offsetY=0) — tắt luôn ở đó.
      const rz = (el as GridItemHTMLElement & { ddElement?: { ddResizable?: { sizeToContent?: boolean } } }).ddElement?.ddResizable;
      if (rz) rz.sizeToContent = false;
      const id = String(node.id);
      this.hugObservers.get(id)?.disconnect();
      this.hugObservers.delete(id);
      this.unhugged.add(id);
    });

    const ws = active?.widgets ?? [];
    const shown = this.layoutMode === "narrow" ? stackForNarrow(ws) : this.layoutMode === "medium" ? widenForMedium(ws) : ws;
    shown.forEach((w) => addWidgetEl(this, w));
    this.syncEmpty();

    // FAB nổi góc dưới-phải của body (mọi mode) — không cuộn.
    this.renderFab(body);
    renderCrossPill(this, body);
    if (this.editMode) {
      if (this.animateRailIn) {
        // Vào Edit lần này → rail bắt đầu ở trạng thái ẩn rồi trượt vào ở frame kế.
        window.requestAnimationFrame(() => root.addClass("is-edit"));
      } else {
        // Re-render trong lúc đã ở Edit (thêm widget, đổi theme…) → hiện rail ngay, không animate.
        root.addClass("is-edit");
      }
    } else {
      // Thoát Edit: root (contentEl) không bị tạo lại nên phải gỡ class, không thì rail kẹt hiện mãi.
      root.removeClass("is-edit");
    }
    this.animateRailIn = false;
    renderAppliedPanel(this);
    this.onRendered?.();
  }

  hideUndoNotice(): void {
    this.undoNotice?.hide();
    this.undoNotice = null;
  }

  /** Dashboard chưa có widget → mời thêm widget / cài Gói; có rồi, hoặc chỉ được xem, thì không hiện. */
  syncEmpty(): void {
    this.emptyEl?.remove();
    this.emptyEl = null;
    const active = this.store.getActive();
    if (!this.gridEl || !active || active.widgets.length || active.role === "viewer") return;
    const box = createDiv({ cls: "pd-dash-empty" });
    box.createDiv({ cls: "pd-dash-empty-title", text: vt("Dashboard này chưa có widget") });
    box.createDiv({ cls: "pd-hint", text: vt("Thêm từng widget, hoặc cài một Gói để có sẵn dashboard cùng thư mục dữ liệu.") });
    const row = box.createDiv({ cls: "pd-dash-empty-row" });
    row.createEl("button", { cls: "mod-cta", text: vt("Thêm widget") }).onclick = (e) => this.startAddWidget(e);
    if (this.onInstallPack) row.createEl("button", { text: vt("Cài Gói") }).onclick = () => this.onInstallPack?.();
    this.gridEl.before(box);
    this.emptyEl = box;
  }

  /** Thêm widget là sửa board → vào Sửa trước (khoá/read-only tự chặn ở đó). */
  private startAddWidget(e: MouseEvent): void {
    if (!this.editMode) this.enterEditMode(e);
    if (this.editMode) openAddMenu(this);
  }

  /** Bật Edit mode. Nếu dashboard bị khoá (latch, không phải viewer) → menu mở khoá tại FAB. */
  private enterEditMode(e?: MouseEvent): void {
    const current = this.store.getActive();
    if (!current) return;
    // Quyền thật sự read-only: không cho vào Edit.
    if (current.role === "viewer") {
      new Notice(vt("Dashboard này đang ở chế độ read-only"));
      return;
    }
    // Khoá layout là latch có thể mở — nút mở khoá lại nằm trên rail (chỉ hiện ở Edit),
    // nên chào một menu tại FAB để tránh deadlock UX.
    if (current.locked) {
      const menu = new Menu();
      menu.addItem((it) =>
        it
          .setTitle(vt("Mở khoá & chỉnh sửa"))
          .setIcon("unlock")
          .onClick(async () => {
            await this.store.setDashboardLocked(current.id, false);
            this.editMode = true;
            this.animateRailIn = true;
            this.renderAll();
          })
      );
      menu.addItem((it) => it.setTitle(vt("Để nguyên")).setIcon("x").onClick(() => {}));
      if (e) menu.showAtMouseEvent(e);
      else menu.showAtPosition({ x: 0, y: 0 });
      return;
    }
    this.editMode = true;
    this.animateRailIn = true;
    this.renderAll();
  }

  private exitEditMode(): void {
    if (!this.editMode) return;
    this.editMode = false;
    this.renderAll();
  }

  /** Bật/tắt Edit mode từ Command Palette (lệnh "toggle-edit") — tái dùng enterEditMode/exitEditMode. */
  public toggleEditFromCommand(): void {
    if (this.editMode) this.exitEditMode();
    else this.enterEditMode();
  }

  /**
   * Mở Dashboard switcher từ Command Palette (lệnh "switch-dashboard"). Switcher dùng được cả ở
   * View mode nên không cần vào Edit trước. Neo vào nút rail "Đổi dashboard" nếu đang Edit,
   * không thì neo vào FAB; không có cả hai thì neo góc trên-trái .pd-body.
   */
  public openSwitcherFromCommand(): void {
    const railBtn = this.editMode ? this.contentEl.querySelector<HTMLElement>(".pd-ri-dash") : null;
    const fabBtn = this.bodyEl?.querySelector<HTMLElement>(".pd-fab") ?? null;
    const anchor = railBtn ?? fabBtn ?? this.bodyEl ?? this.contentEl;
    openDashboardSwitcher(this, { currentTarget: anchor } as unknown as MouseEvent);
  }

  /**
   * Rail dọc trái (chỉ hữu dụng ở Edit): 6 mục gom toàn bộ chức năng builder.
   * Rail là flex-sibling của body, thu/mở bằng width (xem CSS) → không đè content.
   */
  private renderRail(rail: HTMLElement, active: DashboardDef | null): void {
    const top = rail.createDiv({ cls: "pd-ri-grp" });
    // 1 · Chọn dashboard
    this.railItem(top, "layout-dashboard", vt("Đổi dashboard"), "pd-ri-dash", (e) =>
      openDashboardSwitcher(this, e)
    );
    top.createDiv({ cls: "pd-ri-sep" });
    // 2 · Thêm widget (CTA nổi bật)
    this.railItem(top, "plus", vt("Thêm widget"), "pd-ri-primary", (e) => this.startAddWidget(e));
    // 3 · Dữ liệu (Entity / View / Data)
    this.railItem(top, "database", vt("Dữ liệu"), "pd-ri-data", (e) => openDataMenu(this, e));
    // 4 · Giao diện (Style / Template)
    this.railItem(top, "palette", vt("Giao diện"), "pd-ri-look", (e) => openAppearanceMenu(this, e));

    const bottom = rail.createDiv({ cls: "pd-ri-grp" });
    // 5 · Khoá / mở khoá layout
    this.railItem(
      bottom,
      active?.locked ? "lock" : "unlock",
      active?.locked ? vt("Mở khoá layout") : vt("Khoá layout"),
      active?.locked ? "pd-ri-on" : "",
      () => void toggleLock(this)
    );
    // 6 · Thêm (import / export / upload / download / thêm / xoá dashboard)
    this.railItem(bottom, "more-horizontal", vt("Thêm…"), "", (e) => openOverflowMenu(this, e));
  }

  /** FAB góc dưới-phải của body: "Sửa" (view) ↔ "Xong" (edit); khoá → "Đang khoá". */
  private renderFab(body: HTMLElement): void {
    const locked = !this.editMode && !!this.store.getActive()?.locked;
    const label = this.editMode ? vt("Xong") : locked ? vt("Đang khoá") : vt("Sửa");
    const fab = body.createEl("button", {
      cls: "pd-fab" + (this.editMode ? " is-done" : "") + (locked ? " is-locked" : ""),
      attr: {
        "aria-label": this.editMode
          ? vt("Xong — thoát chỉnh sửa")
          : locked
            ? vt("Dashboard đang khoá — bấm để mở khoá & chỉnh sửa")
            : vt("Sửa dashboard"),
      },
    });
    setIcon(fab, this.editMode ? "check" : locked ? "lock" : "pencil");
    fab.createSpan({ cls: "pd-fab-lbl", text: label });
    fab.onclick = (e) => (this.editMode ? this.exitEditMode() : this.enterEditMode(e));
  }

  /** Tạo 1 item trên rail — tooltip qua aria-label + title (bản tạm; S1.2+ thay bằng tooltip đẹp). */
  private railItem(
    parent: HTMLElement,
    icon: string,
    label: string,
    extraCls: string,
    onClick: (e: MouseEvent) => void
  ): HTMLElement {
    const item = parent.createDiv({
      cls: "pd-ri" + (extraCls ? " " + extraCls : ""),
      attr: { "aria-label": label, title: label, role: "button", tabindex: "0" },
    });
    setIcon(item, icon);
    item.onclick = (e) => onClick(e);
    return item;
  }

  /** #77 — service cho widget của Dashboard này: remote chỉ tải các cột Dashboard dùng (tính lại mỗi lần nạp, config đổi là cột đổi). */
  dashDataCache?: CollectionService;

}
