import type { SortSpec } from "./data/sort-rows";
import { COMPARE_MODES, COMPARE_MODE_LABEL, COMPARE_PERIODS, COMPARE_PERIOD_LABEL, type CompareMode, type ComparePeriod, type CompareSetting } from "./data/compare-period";
import type { Zoom } from "./data/zoom";
import { HERO_ICON } from "./settings/settings-search";
import { Component, ItemView, Menu, Notice, TFile, WorkspaceLeaf, setIcon } from "obsidian"; import { openNote, animPaused } from "./prefs";
import { type LayoutMode, layoutModeFor, stackForNarrow, widenForMedium } from "./narrow-layout";
import { applyCardOverride } from "./widgets/card-override";
import { decorateWidgetTitle } from "./views/title-edit";
import { bgStyle } from "./data/dashboard-bg";
import { guardUrl } from "./data/net-gate";
import { renderBgControls } from "./bg-controls";
import { labelColorRows } from "./data/label-colors";
import { roleVar } from "./widgets/chart-models";
import { GridStack, type GridItemHTMLElement } from "gridstack";
import { renderSafely, renderWidgetError } from "./widgets/widget-error";
import { openSetupWizard } from "./setup-wizard-run";
import { WIDGET_GROUPS, widgetGroup, needsSource, type WidgetGroup } from "./widgets/widget-groups";
import { deferUntilBlur, isTypingIn } from "./widgets/typing-guard";
import { integrationBadges, pluginState } from "./widgets/plugin-status";

/** Preview palette: widget cần mục người dùng tự nhập thì cho mục mẫu (CHỈ trong preview, không ghi đâu). */
const PREVIEW_CONFIG: Record<string, Record<string, unknown>> = {
  kpi: { label: "Doanh thu tháng", value: "1.24B", trend: "▲ 18%", accent: "blue" },
  "link-list": {
    title: "Lối tắt",
    items: [
      { label: "Việc hôm nay", icon: "check-square" },
      { label: "Ghi chú mới", icon: "pencil" },
      { label: "Dự án", icon: "folder" },
    ],
  },
};
/** Widget chỉ có nghĩa khi gắn nguồn/không có số mẫu → giữ hình gợi ý thay vì khung trống. */
const PREVIEW_MINI_ONLY = new Set(["collection", "task-table", "list", "timetable"]);

/** Hàng trống ngay dưới widget thấp nhất — widget mới vào cuối board, không đẩy board xuống. */
export function bottomRow(widgets: Array<{ y: number; h: number }>): number {
  return widgets.reduce((m, w) => Math.max(m, w.y + w.h), 0);
}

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
import { AddEntityModal } from "./modals/add-entity-modal";
import { AddViewModal } from "./modals/add-view-modal";
import { AddWidgetModal } from "./modals/add-widget-modal";
import { DataManagerModal } from "./modals/data-manager-modal";
import { DashboardManagerModal } from "./modals/dashboard-manager-modal";
import { DashboardAppearanceModal } from "./modals/dashboard-appearance-modal";
import { ImportDashboardModal } from "./modals/import-dashboard-modal";
import { ImportTemplateModal } from "./modals/import-template-modal";
import { RenameDashboardModal } from "./modals/rename-dashboard-modal";
import { SaveTemplateModal } from "./modals/save-template-modal";
import { SidebarNavModal } from "./modals/sidebar-nav-modal";
import { TemplatePickerModal } from "./modals/template-picker-modal";
import { WidgetConfigModal } from "./modals/widget-config-modal";
import { confirmModal } from "./modals/confirm-modal";
import { normalizeDashboardName } from "./dashboard-name";
import { CollectionService } from "./data/collection-service";
import { dashboardColumnRefs, type ColumnRefs } from "./data/used-columns";
import { FilterSession } from "./data/filter-session";
import { appliedFilterRows } from "./data/applied-filters";
import { historyKeyAction } from "./edit-history";
import { captureLinkState, resolveLinkState, restoreLinkState, stateLinkUrl, type LinkState } from "./data/state-link";
import { dashboardParams, paramValues } from "./data/parameters";
import { effectiveDateInfo, readDateScope } from "./data/date-scope";
import { dateFieldOf } from "./data/aggregate";
import { drillState } from "./data/drill";
import { drawnIndices, measureName, optionalOn, sliderOn, type TempMetrics } from "./data/metric-options";
import { optionLabel } from "./option-labels";
import { chartSpecOf, type ChartDef } from "./widgets/chart-contract";
import { renderAppliedFiltersPanel, renderCrossImpactPanel } from "./widgets/applied-filters-panel";
import { clausesFor, crossImpact, relationFailure, relationTasks, scopedEntries } from "./data/cross-filter-scope";
import { relationClause, splitRelRef } from "./data/relations";
import { applyQuery } from "./data/query";
import type { CollectionItem, DataSourceDef } from "./data/source-types";
import { removeEntityWithUndo } from "./modals/entity-delete-undo";
import { paintCrossRow } from "./widgets/cross-filter-row";
import { renderRowsNote } from "./widgets/rows-note";
import { renderRollupNote } from "./widgets/rollup-note";
import { dashboardRollupPlan } from "./data/rollup-plan";
import type { RollupPlan } from "./data/rollup";
import type { WidgetColumnKind } from "./data/used-columns";
import type { PartialEntitySchema } from "./data/entity-schema";
import { CHANGE_ENTITY_EVENT, LARGE_DATA_HELP_EVENT } from "./data/large-data";
import { LargeDataHelpModal } from "./modals/large-data-help-modal";
import { periodProgress, sidebarNavModel } from "./widgets/sidebar-nav";
import { FilterClause } from "./data/source-types";
import { entityIdOf } from "./data/entity-identity";
import { viewIdsUsedByDashboard } from "./data/entity-usage";
import { dashboardEntityIds } from "./data/dashboard-entities";
import { dashboardRemoteSources, mountFreshLine } from "./fresh-line";
import { SourceWizardModal } from "./source-wizard";
import {
  CollectionDef,
  DashboardDef,
  DashboardThemeConfig,
  GRID_CELL_HEIGHT,
  GRID_COLUMNS,
  VIEW_TYPE_DASHBOARD,
  WidgetInstance,
} from "./types";
import { DashboardStore } from "./store";
import { WidgetDef, WidgetRegistry, hasBinding, resolveWidgetShell, hasActiveField } from "./registry";
import { CONTENT_WIDTH, contentMaxWidth } from "./data/content-width";
import { bgPatternSvg } from "./data/bg-patterns";
import { BUILTIN_THEMES, defaultVariant, findTheme, getUserThemes, normalizeLegacyTheme, resolveThemeRoles, withBuiltinTheme } from "./theme-roles";
import { DEFAULT_TARGET, ThemeManagerModal } from "./modals/theme-manager-modal";
import { DRAFT_ID, userThemes } from "./theme-store";
import { applyThemeSurface, FONT_CHOICES, getThemePreset, safeFontName } from "./themes";
import { effectiveFields, effectiveSchemasFor, sameSource } from "./data/effective-schema";

/** Icon rail theo kind nguồn dữ liệu — khớp SOURCE_CARDS trong source-wizard.ts. */
const COLLECTION_KIND_ICON: Record<string, string> = {
  folder: "folder",
  tag: "tag",
  property: "hash",
  bases: "file",
  dataview: "code",
  task: "check-square",
};

/** Nhóm phân loại widget trong palette (S1.3) — khớp WidgetDef.category. */
type PaletteCategory = WidgetGroup | "all";

/** Kiểu mini-preview mộc cho từng loại widget trong palette (không render widget thật). */
type PalettePreviewKind = "num" | "spark" | "donut" | "cal" | "lines" | "block";

/** Map widget type → kiểu mini-preview mộc hiển thị trong palette. */
const PALETTE_PREVIEW_KIND: Record<string, PalettePreviewKind> = {
  banner: "block",
  heading: "lines",
  kpi: "num",
  image: "block",
  collage: "block",
  sticker: "block",
  "decor-column": "block",
  "link-list": "lines",
  quote: "lines",
  clock: "donut",
  "cover-card": "block",
  radar: "donut",
  list: "lines",
  "task-table": "lines",
  markdown: "lines",
  "note-embed": "lines",
  pomodoro: "donut",
  timetable: "cal",
  calendar: "cal",
  collection: "lines",
  placeholder: "block",
};

/* ============================================================
   S8.2 — Widget Shell contract (keystone AD-8)
   Vỏ .grid-stack-item-content trong suốt, chứa .pd-widget-body(=card). Header (nếu có) do chính
   widget tự render TRONG card (S27 — bỏ section-shell, gộp 1 đường duy nhất).
   ============================================================ */
/**
 * DashboardView — custom tab hiển thị 1 dashboard bằng gridstack.
 * Edit mode: kéo-thả + resize + thêm/xoá widget. View mode: khoá tĩnh.
 * Mọi thay đổi layout tự lưu vào store (data.json).
 */
/** Sidebar mặc định ẨN: chỉ hiện khi dashboard đặt rõ hideSidebar=false (bấm "Hiện"). */
export function sidebarHidden(d: { hideSidebar?: boolean }): boolean {
  return d.hideSidebar !== false;
}

export class DashboardView extends ItemView {
  private grid: GridStack | null = null;
  private gridEl: HTMLElement | null = null;
  /** Cột phải (.pd-body) — offset-parent cho FAB/popover/palette + neo toạ độ. */
  private bodyEl: HTMLElement | null = null;
  private editMode = false;
  /** Bố cục đang vẽ; khác "full" thì là bố cục tạm theo bề ngang, không được lưu. */
  private layoutMode: LayoutMode = "full";
  private phonePreview = false;
  /** Cờ báo lần renderAll kế tiếp là do BẬT edit-mode → cho rail trượt vào (animate). */
  private animateRailIn = false;
  private cleanups: Array<() => void> = [];
  private widgetCleanups = new Map<string, () => void>();
  /** Widget co theo nội dung: theo dõi thân widget để đo lại khi nội dung tải bất đồng bộ xong. */
  private hugObservers = new Map<string, ResizeObserver>();
  private unhugged = new Set<string>();
  private renderCmp: Component | null = null;
  private saveTimer: number | null = null;
  /** Popover Dashboard switcher đang mở (S1.2) — null nếu đóng. */
  private switcherEl: HTMLElement | null = null;
  /** Panel Widget palette đang mở (S1.3) — null nếu đóng. */
  private paletteEl: HTMLElement | null = null;
  /** Preview widget thật trong palette: vòng đời riêng, dọn khi đóng/đổi tab. */
  private paletteCmp: Component | null = null;
  private paletteIo: IntersectionObserver | null = null;
  private paletteCat: PaletteCategory = "all";
  private paletteQuery = "";
  /** Popover Giao diện đang mở (S1.5) — null nếu đóng. */
  private appearanceEl: HTMLElement | null = null;
  /** #51 — bảng "Bộ lọc đang áp dụng" đang mở (Widget nào + phần tử DOM) — null nếu đóng. */
  private appliedPanel: { widgetId: string; el: HTMLElement | null } | null = null;
  /** Popover Dữ liệu đang mở (S1.6) — null nếu đóng. */
  private dataMenuEl: HTMLElement | null = null;
  /** Global cross-filter state (AD-2: IN-MEMORY, cấm persist vào data.json). Reset khi đổi dashboard. */
  /** Phiên lọc (AD-6) — logic thuần nằm ở data/filter-session, có test riêng. */
  private filters = new FilterSession();
  /** #50 — sắp xếp tạm theo Widget (Trạng thái tạm: trong bộ nhớ, không ghi file). */
  private tempSorts = new Map<string, SortSpec>();
  private tempZooms = new Map<string, Zoom>();
  /** #52 — mức Xem chi tiết tạm theo Widget (Trạng thái tạm, không ghi file). */
  private tempDrills = new Map<string, string>();
  /** #55 — Chỉ số tuỳ chọn / khoảng Thanh trượt của người xem, theo widget. */
  private tempMetrics = new Map<string, TempMetrics>();
  /** #66 — So sánh mở từ link trạng thái (Trạng thái tạm, không ghi file); undefined = So sánh đã lưu của Dashboard. */
  private tempCompare: CompareSetting | undefined;
  /** #62 — giá trị Parameter người xem đặt (Trạng thái tạm); mặc định nằm trong config Bộ lọc của Dashboard. */
  private tempParams = new Map<string, number | string>();
  private get globalFilters(): FilterClause[] {
    return this.filters.all();
  }
  /** #58 — bảng "Các bộ lọc đang áp dụng" cấp dashboard (Tác động lên) đang mở; chỉ mở khi bấm nút "Xem tác động". */
  private crossPanelOpen = false;
  /** #58 — Entity (collectionId) Widget đọc; undefined = không Bind hoặc không còn trên dashboard. */
  private entityOfWidget = (id: string | undefined): string | undefined => {
    const c = this.store.getActive()?.widgets.find((w) => w.id === id)?.config?.collectionId;
    return typeof c === "string" && c ? c : undefined;
  };
  /** #58 — chỉ clause thật sự tác động lên Widget này (cùng Entity với Widget phát). */
  private entriesFor(id: string) {
    return scopedEntries(this.filters.entries(), this.entityOfWidget, this.entityOfWidget(id), this.store.getRelations());
  }
  /** #63 — clause phía một đã dịch sang khoá phía nhiều, theo relationKey; dựng lại trước mỗi lần broadcast. */
  private relationFilters = new Map<string, FilterClause>();
  private filtersFor(id: string): FilterClause[] {
    return clausesFor(this.filters.entries(), this.entityOfWidget, this.entityOfWidget(id), this.store.getRelations(), this.relationFilters);
  }
  /** Phân giải wikilink như Obsidian (đích file thật). */
  private resolveLink = (link: string): string | undefined => this.app.metadataCache.getFirstLinkpathDest(link, "")?.path;
  private async entityRows(id: string): Promise<CollectionItem[]> {
    const c = this.store.getCollection(id);
    // #80 — dịch lọc qua Quan hệ chỉ đọc khoá (cột phân nhóm của bảng tổng hợp) → đọc được bảng tổng hợp.
    return c ? this.dashData.load(c.source, undefined, { view: "list" }, { rollup: true }) : [];
  }
  /** Lỗi nạp phía kia khi dịch, theo relationKey — Widget nhận hiện khối lỗi thay vì 0 dòng. */
  private relationFailures = new Map<string, string>();
  /** Chống kết quả dịch cũ về muộn ghi đè kết quả mới (bấm lọc nhanh liên tiếp). */
  private relationGen = 0;
  /** #63 — dịch mọi clause cần lan qua Quan hệ (nạp hai phía) trước khi vẽ, để Widget phía nhiều không ra 0 dòng. Trả false khi đã có lượt mới hơn. */
  private async prepareRelationFilters(): Promise<boolean> {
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
        failures.set(t.key, `Không lọc lan qua Quan hệ ${name(t.rel.fromEntity)} → ${name(t.rel.toEntity)} được: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (gen !== this.relationGen) return false;
    this.relationFilters = next;
    this.relationFailures = failures;
    return true;
  }
  /** Lọc lan tới Widget này hỏng (nạp phía kia lỗi) → vẽ khối lỗi rõ thay vì số sai (0 dòng im lặng). */
  private relationGuard(def: WidgetDef | undefined, inst: WidgetInstance): WidgetDef | undefined {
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
  private lastDashboardId: string | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private store: DashboardStore,
    private registry: WidgetRegistry,
    private data: CollectionService,
    /** Dashboard vừa vẽ xong → hẹn kiểm lại chính nó (note Kiểm dashboard khỏi bị cũ). */
    private onRendered?: () => void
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
    this.listenLargeData();
    // Chế độ "Theo theme" phải đổi NGAY khi người dùng bật/tắt dark mode của Obsidian —
    // chỉ cập nhật thuộc tính (CSS lo phần còn lại), không rebuild để khỏi mất trạng thái cuộn.
    this.registerEvent(
      this.app.workspace.on("css-change", () => this.applyDashboardTheme(this.contentEl, this.store.getActive()))
    );

    // Esc: đóng popover/palette đang mở trước, không thì thoát Edit mode.
    // Chỉ xử lý khi view đang active và không có modal/menu đang mở.
    this.registerDomEvent(window.document, "keydown", (evt: KeyboardEvent) => {
      if (evt.key !== "Escape") return;
      if (this.app.workspace.getActiveViewOfType(DashboardView) !== this) return;
      if (activeDocument.querySelector(".modal-container, .menu")) return;
      if (this.switcherEl) {
        evt.preventDefault();
        this.closeSwitcher();
        return;
      }
      if (this.paletteEl) {
        evt.preventDefault();
        this.closePalette();
        return;
      }
      if (this.appearanceEl) {
        evt.preventDefault();
        this.closeAppearance();
        return;
      }
      if (this.dataMenuEl) {
        evt.preventDefault();
        this.closeDataMenu();
        return;
      }
      if (this.appliedPanel) {
        evt.preventDefault();
        this.closeAppliedPanel();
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
      void this.runHistory(action);
    });
    // Click ngoài popover → đóng (palette chỉ đóng qua Esc/×, xem openAddMenu).
    this.registerDomEvent(window.document, "mousedown", (evt: MouseEvent) => {
      const target = evt.target as Node;
      // Bấm trong modal mở từ switcher (xác nhận xoá) không tính là bấm ra ngoài: switcher giữ mở để refresh danh sách.
      const inModal = target.instanceOf(Element) && target.closest(".modal-container") !== null;
      if (this.switcherEl && !inModal && !this.switcherEl.contains(target)) this.closeSwitcher();
      if (this.appearanceEl && !this.appearanceEl.contains(target)) this.closeAppearance();
      if (this.dataMenuEl && !this.dataMenuEl.contains(target)) this.closeDataMenu();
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
        if (c && sameSource(c.source, source)) this.rerenderWidget(w.id);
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
      new Notice("Đã sao chép link trạng thái — dán vào note dạng [tên](link) hoặc gửi đi để mở lại đúng bộ lọc.");
    } catch (err) {
      console.error("[PieDashboard] copy state link failed", err);
      new Notice("Không sao chép được vào clipboard.");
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
    this.broadcastFilters();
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
      if (this.grid) void this.saveLayout();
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
  private renderAll(): void {
    this.destroyGrid();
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
    this.applyDashboardTheme(root, active);

    // ── Tầng ngoài cùng: rail (flex sibling trái) | sidebar | body (cột phải) ──
    // Rail & body KHÔNG nằm trong vùng cuộn → không bị content đè, không trôi khi cuộn.
    const rail = root.createDiv({ cls: "pd-edit-rail" });
    this.renderRail(rail, active);

    // Sidebar là trang trí (logo/đồng hồ/nav tĩnh) — ẩn được per-dashboard (S14.2).
    if (active && !sidebarHidden(active)) this.renderSidebar(root);

    const body = root.createDiv({ cls: "pd-body" });
    this.bodyEl = body;

    // View mode = 0-chrome tuyệt đối: không có dải tiêu đề, chỉ FAB.
    // Vùng cuộn: chỉ chứa cover + grid widget.
    this.renderBackground(body, active);
    const scroll = body.createDiv({ cls: "pd-scroll" });
    // Filter bar (S4.3): chip mảnh trong flow content, CHỈ render khi có filter (triết lý 0-chrome).
    this.renderFilterBar(scroll);
    // Cover full-bleed: render vào .pd-scroll (không padding) → tràn sát mép trái/phải/trên.
    this.renderCmp = new Component();
    this.addChild(this.renderCmp);
    // Bố cục "Tập trung tìm kiếm": khối tiêu đề + thanh tìm giữa trang thay cho ảnh bìa.
    if (active?.layout === "search") this.renderSearchHero(scroll, active);
    else this.renderDashboardCover(scroll, active);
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
        margin: this.readGapPx(this.gridEl),
        float: false,
        staticGrid: !this.editMode,
        // Kéo đổi kích thước từ cả 4 cạnh và 4 góc (như Hearth).
        resizable: { handles: "n,ne,e,se,s,sw,w,nw" },
      },
      this.gridEl
    );
    this.grid.on("change", () => this.scheduleSave());
    // #67 — một lần kéo = một bước Undo: chụp lúc BẮT ĐẦU kéo/đổi cỡ (lưu bố cục không tự thành bước).
    this.grid.on("dragstart", () => this.checkpointLayout());
    // Thẻ tự co (sizeToContent) bị gridstack ép chiều cao theo nội dung → tay kéo cao/thấp không ăn.
    // Người dùng tự kéo thì tay thắng: tắt tự co cho thẻ đó và lưu hug:false.
    this.grid.on("resizestart", (_e, el) => {
      this.checkpointLayout();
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
    shown.forEach((w) => this.addWidgetEl(w));

    // FAB nổi góc dưới-phải của body (mọi mode) — không cuộn.
    this.renderFab(body);
    this.renderCrossPill(body);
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
    this.renderAppliedPanel();
    this.onRendered?.();
  }

  /** Bật Edit mode. Nếu dashboard bị khoá (latch, không phải viewer) → menu mở khoá tại FAB. */
  private enterEditMode(e?: MouseEvent): void {
    const current = this.store.getActive();
    if (!current) return;
    // Quyền thật sự read-only: không cho vào Edit.
    if (current.role === "viewer") {
      new Notice("Dashboard này đang ở chế độ read-only");
      return;
    }
    // Khoá layout là latch có thể mở — nút mở khoá lại nằm trên rail (chỉ hiện ở Edit),
    // nên chào một menu tại FAB để tránh deadlock UX.
    if (current.locked) {
      const menu = new Menu();
      menu.addItem((it) =>
        it
          .setTitle("Mở khoá & chỉnh sửa")
          .setIcon("unlock")
          .onClick(async () => {
            await this.store.setDashboardLocked(current.id, false);
            this.editMode = true;
            this.animateRailIn = true;
            this.renderAll();
          })
      );
      menu.addItem((it) => it.setTitle("Để nguyên").setIcon("x").onClick(() => {}));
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
    this.openDashboardSwitcher({ currentTarget: anchor } as unknown as MouseEvent);
  }

  /* ============================================================
     E4 — Dashboard Context (cross-filter, AD-1/AD-2/AD-6)
     ============================================================ */

  /**
   * Nhận 1 filter từ widget (chỉ từ tương tác người dùng — AD-6). Trùng property+value → toggle bỏ;
   * khác → thêm (AND). Sau đó broadcast top-down. State sống IN-MEMORY (AD-2), không persist.
   */
  private dispatchFilter(clause: FilterClause, ownerId?: string): void {
    this.filters.toggleCross(clause, ownerId);
    this.broadcastFilters();
  }

  /** #49 — Đặt lại thao tác: gỡ Cross-filter do Widget này phát (Trạng thái tạm, không ghi file). */
  private resetInteractions(widgetId: string): void {
    this.filters.clearCrossFrom(widgetId);
    this.tempSorts.delete(widgetId);
    this.tempZooms.delete(widgetId);
    this.tempDrills.delete(widgetId);
    this.tempMetrics.delete(widgetId);
    this.broadcastFilters();
  }

  /** #50 — đặt/bỏ sắp xếp tạm của một Widget rồi vẽ lại. */
  private setTempSort(widgetId: string, sort: SortSpec | undefined): void {
    if (sort) this.tempSorts.set(widgetId, sort);
    else this.tempSorts.delete(widgetId);
    this.rerenderWidget(widgetId);
  }

  /** #56 — đặt/bỏ đoạn Thu phóng tạm của một Widget rồi vẽ lại. */
  private setTempZoom(widgetId: string, zoom: Zoom | undefined): void {
    if (zoom) this.tempZooms.set(widgetId, zoom);
    else this.tempZooms.delete(widgetId);
    this.rerenderWidget(widgetId);
  }

  /** #52 — đặt/bỏ mức Xem chi tiết tạm của một Widget rồi vẽ lại (cả bảng Bộ lọc đang áp dụng nếu đang mở). */
  private setTempDrill(widgetId: string, level: string | undefined): void {
    if (level) this.tempDrills.set(widgetId, level);
    else this.tempDrills.delete(widgetId);
    this.rerenderWidget(widgetId);
    this.renderAppliedPanel();
  }

  /** #55 — đặt/bỏ Chỉ số tuỳ chọn + khoảng Thanh trượt tạm rồi vẽ lại (cả bảng Bộ lọc đang áp dụng nếu đang mở). */
  private setTempMetrics(widgetId: string, t: TempMetrics | undefined): void {
    if (t) this.tempMetrics.set(widgetId, t);
    else this.tempMetrics.delete(widgetId);
    this.rerenderWidget(widgetId);
    this.renderAppliedPanel();
  }

  /** Control đặt trọn nhóm clause của nó (S11.2). Mảng rỗng = gỡ nhóm. */
  private setFilterGroup(ownerId: string, clauses: FilterClause[]): void {
    this.filters.setGroup(ownerId, clauses);
    this.broadcastFilters();
  }

  /** #62 — giá trị Parameter cho `[@tên]`: giá trị tạm còn hợp lệ, không thì mặc định đã lưu. */
  private currentParams(): ReturnType<typeof paramValues> {
    return paramValues(dashboardParams(this.store.getActive()?.widgets ?? []), this.tempParams);
  }

  /** #62 — control Parameter đặt giá trị tạm (đã kiểm ở control); mọi biểu đồ dùng `[@tên]` vẽ lại. */
  private setParam(name: string, value: number | string | undefined): void {
    if (value === undefined) this.tempParams.delete(name);
    else this.tempParams.set(name, value);
    this.renderAll();
  }

  /** Gỡ 1 chip filter riêng (nút × trên chip). */
  private removeFilter(clause: FilterClause): void {
    this.filters.remove(clause);
    this.broadcastFilters();
  }

  /** Broadcast filter state XUỐNG toàn bộ widget: dựng lại top-down (renderAll sẵn có). */
  private broadcastFilters(): void {
    if (!relationTasks(this.filters.entries(), this.entityOfWidget, this.store.getRelations()).length) {
      this.relationGen++;
      this.relationFilters = new Map();
      this.relationFailures = new Map();
      this.renderAll();
      return;
    }
    void this.prepareRelationFilters().then((fresh) => fresh && this.renderAll());
  }

  /** #51 — mở (hoặc chuyển sang) bảng "Bộ lọc đang áp dụng" của một Widget. */
  private openAppliedFilters(widgetId: string): void {
    this.appliedPanel = { widgetId, el: this.appliedPanel?.el ?? null };
    this.renderAppliedPanel();
  }

  private closeAppliedPanel(): void {
    this.appliedPanel?.el?.remove();
    this.appliedPanel = null;
  }

  /** Vẽ lại bảng theo trạng thái hiện tại (renderAll dựng lại cả cây nên bảng cũ đã mất khỏi DOM). */
  private renderAppliedPanel(): void {
    const st = this.appliedPanel;
    if (!st) return;
    st.el?.remove();
    const inst = this.store.getActive()?.widgets.find((w) => w.id === st.widgetId);
    const host = this.bodyEl;
    if (!inst || !host) return this.closeAppliedPanel();
    const cfg = inst.config;
    const fields = effectiveFields(this.data, typeof cfg.collectionId === "string" ? this.store.getCollection(cfg.collectionId) : undefined);
    const label = (k: string) => fields.find((f) => f.key === k)?.label || k;
    const title = (typeof cfg.title === "string" && cfg.title.trim()) || this.registry.get(inst.type)?.title || inst.type;
    const drill = drillState(chartSpecOf(cfg), cfg, this.tempDrills.get(inst.id));
    const drillRow = drill && { text: drill.isDate ? optionLabel(drill.current) : label(drill.current), removable: !drill.isDefault };
    const temp = this.tempMetrics.get(inst.id);
    const saved = chartSpecOf(cfg);
    const metricRows: Array<{ key: "pick" | "range"; text: string }> = [
      ...(temp?.pick && optionalOn(cfg) ? [{ key: "pick" as const, text: drawnIndices(saved, cfg, temp).map((i) => measureName(saved.measures[i], label)).join(", ") }] : []),
      ...(temp?.range && sliderOn(cfg) ? [{ key: "range" as const, text: temp.range.map((n) => String(Math.round(n * 100) / 100)).join(" – ") }] : []),
    ];
    st.el = renderAppliedFiltersPanel(host, {
      title,
      rows: appliedFilterRows(cfg.filtersJson, this.entriesFor(inst.id), label, drillRow, effectiveDateInfo(this.filtersFor(inst.id), readDateScope(cfg), new Date(), dateFieldOf(typeof cfg.dateProp === "string" ? cfg.dateProp : undefined, fields)), metricRows),
      onRemove: (clause) => this.removeFilter(clause),
      onResetDrill: () => this.setTempDrill(inst.id, undefined),
      onResetMetric: (key) => {
        const cur: TempMetrics = this.tempMetrics.get(inst.id) ?? {};
        const rest: TempMetrics = key === "pick" ? { range: cur.range } : { pick: cur.pick };
        this.setTempMetrics(inst.id, rest.pick || rest.range ? rest : undefined);
      },
      onClose: () => this.closeAppliedPanel(),
    });
  }

  /** Thanh chip filter (S4.3): render trong flow content, CHỈ khi có filter — không chiếm chỗ khi rỗng. */
  private renderFilterBar(scroll: HTMLElement): void {
    if (!this.globalFilters.length) return;
    const bar = scroll.createDiv({ cls: "pd-filterbar" });
    this.globalFilters.forEach((clause) => {
      const chip = bar.createDiv({ cls: "pd-filter-chip" });
      chip.createSpan({
        cls: "pd-filter-chip-key",
        text: `${this.fieldLabel(undefined)(clause.property)}: ${(clause.value ?? "") as string}`,
      });
      const x = chip.createSpan({
        cls: "pd-filter-chip-x",
        attr: { "aria-label": `Gỡ lọc ${clause.property}`, role: "button" },
      });
      setIcon(x, "x");
      x.onclick = () => this.removeFilter(clause);
    });
    const clear = bar.createDiv({ cls: "pd-filter-clear", attr: { role: "button" } });
    clear.setText("Xoá hết");
    clear.onclick = () => {
      this.filters.clearAll();
      this.broadcastFilters();
    };
  }

  /**
   * Rail dọc trái (chỉ hữu dụng ở Edit): 6 mục gom toàn bộ chức năng builder.
   * Rail là flex-sibling của body, thu/mở bằng width (xem CSS) → không đè content.
   */
  private renderRail(rail: HTMLElement, active: DashboardDef | null): void {
    const top = rail.createDiv({ cls: "pd-ri-grp" });
    // 1 · Chọn dashboard
    this.railItem(top, "layout-dashboard", "Đổi dashboard", "pd-ri-dash", (e) =>
      this.openDashboardSwitcher(e)
    );
    top.createDiv({ cls: "pd-ri-sep" });
    // 2 · Thêm widget (CTA nổi bật)
    this.railItem(top, "plus", "Thêm widget", "pd-ri-primary", (e) => {
      // Rail luôn hiện; thêm widget là sửa board → vào Sửa trước (khoá/read-only tự chặn ở đó).
      if (!this.editMode) this.enterEditMode(e);
      if (this.editMode) this.openAddMenu();
    });
    // 3 · Dữ liệu (Entity / View / Data)
    this.railItem(top, "database", "Dữ liệu", "", (e) => this.openDataMenu(e));
    // 4 · Giao diện (Style / Template)
    this.railItem(top, "palette", "Giao diện", "", (e) => this.openAppearanceMenu(e));

    const bottom = rail.createDiv({ cls: "pd-ri-grp" });
    // 5 · Khoá / mở khoá layout
    this.railItem(
      bottom,
      active?.locked ? "lock" : "unlock",
      active?.locked ? "Mở khoá layout" : "Khoá layout",
      active?.locked ? "pd-ri-on" : "",
      () => void this.toggleLock()
    );
    // 6 · Thêm (import / export / upload / download / thêm / xoá dashboard)
    this.railItem(bottom, "more-horizontal", "Thêm…", "", (e) => this.openOverflowMenu(e));
  }

  /** FAB góc dưới-phải của body: "Sửa" (view) ↔ "Xong" (edit); khoá → "Đang khoá". */
  private renderFab(body: HTMLElement): void {
    const locked = !this.editMode && !!this.store.getActive()?.locked;
    const label = this.editMode ? "Xong" : locked ? "Đang khoá" : "Sửa";
    const fab = body.createEl("button", {
      cls: "pd-fab" + (this.editMode ? " is-done" : "") + (locked ? " is-locked" : ""),
      attr: {
        "aria-label": this.editMode
          ? "Xong — thoát chỉnh sửa"
          : locked
            ? "Dashboard đang khoá — bấm để mở khoá & chỉnh sửa"
            : "Sửa dashboard",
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

  /** Popover chuyển dashboard (S1.2): tìm kiếm + khu Ghim + toàn bộ + tạo mới. Neo cạnh nút rail. */
  private openDashboardSwitcher(e: MouseEvent): void {
    if (this.switcherEl) {
      this.closeSwitcher();
      return;
    }
    this.closeAllPopovers();
    const anchor = e.currentTarget as HTMLElement;
    const host = this.bodyEl ?? this.contentEl;
    const pop = host.createDiv({ cls: "pd-pop pd-dash-switcher" });
    this.positionPopoverNearAnchor(pop, anchor);
    this.switcherEl = pop;
    this.renderSwitcherContent(pop, "");
    window.requestAnimationFrame(() => {
      pop.querySelector<HTMLInputElement>(".pd-pop-search input")?.focus();
    });
  }

  /** Neo popover trong `.pd-body`, bung ra phải rail (rail là sibling trái của body). */
  private positionPopoverNearAnchor(pop: HTMLElement, anchor: HTMLElement): void {
    const host = this.bodyEl ?? this.contentEl;
    const hostRect = host.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    pop.style.top = `${Math.max(8, a.top - hostRect.top)}px`;
    pop.addClass("pd-pop-anchored");
  }

  private closeSwitcher(): void {
    if (!this.switcherEl) return;
    this.switcherEl.remove();
    this.switcherEl = null;
  }

  /** Chỉ 1 popover/palette mở tại 1 thời điểm — gọi trước khi mở popover mới. */
  private closeAllPopovers(): void {
    this.closeSwitcher();
    this.closePalette();
    this.closeAppearance();
    this.closeDataMenu();
  }

  /** Render nội dung popover switcher: ô tìm kiếm + khu Ghim + Tất cả + footer. */
  private renderSwitcherContent(pop: HTMLElement, query: string): void {
    pop.empty();
    pop.createDiv({ cls: "pd-pop-head", text: "Dashboard" });
    const activeId = this.store.getActiveId();
    const all = this.store.getAll();
    const q = query.trim().toLowerCase();
    const filtered = q ? all.filter((d) => d.name.toLowerCase().includes(q)) : all;
    const pinned = filtered.filter((d) => d.pinned);
    const rest = filtered.filter((d) => !d.pinned);

    const search = pop.createDiv({ cls: "pd-pop-search" });
    setIcon(search.createSpan({ cls: "pd-pop-search-ic" }), "search");
    const input = search.createEl("input", {
      attr: { type: "text", placeholder: "Tìm dashboard…", spellcheck: "false" },
    });
    input.value = query;
    input.oninput = () => this.renderSwitcherContent(pop, input.value);

    const list = pop.createDiv({ cls: "pd-pop-list" });
    if (pinned.length) {
      list.createDiv({ cls: "pd-pop-grouplabel", text: "Đã ghim" });
      pinned.forEach((d) => this.renderDashRow(list, d, activeId));
    }
    if (rest.length || !pinned.length) {
      list.createDiv({ cls: "pd-pop-grouplabel", text: "Tất cả dashboard" });
      rest.forEach((d) => this.renderDashRow(list, d, activeId));
    }
    if (!filtered.length) {
      list.createDiv({ cls: "pd-pop-empty", text: "Không tìm thấy dashboard" });
    }

    const foot = pop.createDiv({ cls: "pd-pop-foot" });
    const addItem = foot.createDiv({ cls: "pd-pop-footitem" });
    setIcon(addItem.createSpan(), "plus");
    addItem.createSpan({ text: "Dashboard mới" });
    addItem.onclick = () => {
      this.closeSwitcher();
      openSetupWizard(this.app, this.store, this.registry.list(), () => this.renderAll());
    };
    const tplItem = foot.createDiv({ cls: "pd-pop-footitem" });
    setIcon(tplItem.createSpan(), "layout-template");
    tplItem.createSpan({ text: "Từ template…" });
    tplItem.onclick = () => {
      this.closeSwitcher();
      this.openAddDashboard();
    };
  }

  /**
   * 1 dòng dashboard trong switcher: icon + tên + số widget + cụm nút (đổi tên / xoá / ghim).
   * S14.22 — bỏ nhãn phân loại CÁ NHÂN/KINH DOANH: nó chỉ suy ra từ theme id chứ không phải
   * thuộc tính thật của dashboard, mà lại chiếm chỗ làm tên và "n widget" bị bóp (Nguyên).
   */
  private renderDashRow(container: HTMLElement, d: DashboardDef, activeId: string | null): void {
    const row = container.createDiv({ cls: "pd-dash-row" + (d.id === activeId ? " is-active" : "") });
    const ico = row.createDiv({ cls: "pd-dash-row-ico" });
    setIcon(ico, "layout-dashboard");
    const nm = row.createDiv({ cls: "pd-dash-row-nm" });
    nm.createEl("b", { text: d.name });
    nm.createSpan({ text: `${d.widgets.length} widget` });
    // Gom 3 nút vào một cụm để chúng dính sát nhau, không giãn theo gap của cả dòng.
    const tools = row.createDiv({ cls: "pd-dash-row-tools" });
    const ren = tools.createDiv({
      cls: "pd-dash-row-ren",
      attr: { "aria-label": "Đổi tên dashboard", role: "button" },
    });
    setIcon(ren, "pencil");
    ren.onclick = (e) => {
      // Không chặn thì click nổi lên row.onclick và nhảy luôn sang dashboard đó.
      e.stopPropagation();
      this.openRenameDashboard(d);
    };
    const del = tools.createDiv({
      cls: "pd-dash-row-del",
      attr: { "aria-label": "Xoá dashboard", role: "button" },
    });
    setIcon(del, "trash-2");
    del.onclick = (e) => {
      e.stopPropagation();
      void this.deleteDashboardFromSwitcher(d);
    };
    const pin = tools.createDiv({
      cls: "pd-dash-row-pin" + (d.pinned ? " is-pinned" : ""),
      attr: { "aria-label": d.pinned ? "Bỏ ghim dashboard" : "Ghim dashboard" },
    });
    setIcon(pin, "pin");
    pin.onclick = (e) => {
      e.stopPropagation();
      void this.toggleDashboardPinned(d.id);
    };
    if (d.id === activeId) setIcon(row.createSpan({ cls: "pd-dash-row-chk" }), "check");
    row.onclick = () => {
      this.closeSwitcher();
      void this.store.setActive(d.id).then(() => this.renderAll());
    };
  }

  /** S14.22 — đổi tên dashboard tại chỗ trong switcher. Ghi qua store, không tự đụng data.json. */
  private openRenameDashboard(d: DashboardDef): void {
    this.closeSwitcher();
    new RenameDashboardModal(this.app, d.name, async (raw) => {
      const name = normalizeDashboardName(raw);
      if (!name) {
        new Notice("Tên dashboard không được để trống");
        return;
      }
      if (name === d.name) return;
      await this.store.updateDashboardMeta(d.id, { name });
      this.renderAll();
    }).open();
  }

  /** Xoá 1 dashboard từ switcher (có xác nhận, chặn xoá dashboard cuối cùng). */
  private async deleteDashboardFromSwitcher(d: DashboardDef): Promise<void> {
    if (this.store.getAll().length <= 1) {
      new Notice("Phải giữ lại ít nhất 1 dashboard");
      return;
    }
    const ok = await confirmModal(this.app, `Xoá dashboard "${d.name}"?`);
    if (!ok) return;
    const wasActive = this.store.getActiveId() === d.id;
    const removed = await this.store.removeDashboard(d.id);
    if (!removed) {
      new Notice("Không thể xoá dashboard này");
      return;
    }
    new Notice(`Đã xoá dashboard: ${d.name}`);
    if (wasActive) {
      // Active đã đổi trong store → dựng lại toàn bộ (switcher đóng theo).
      this.renderAll();
    } else if (this.switcherEl) {
      // Giữ switcher mở, chỉ refresh danh sách.
      const input = this.switcherEl.querySelector<HTMLInputElement>(".pd-pop-search input");
      this.renderSwitcherContent(this.switcherEl, input?.value || "");
    }
  }

  private async toggleDashboardPinned(id: string): Promise<void> {
    const d = this.store.getAll().find((x) => x.id === id);
    if (!d) return;
    await this.store.setDashboardPinned(id, !d.pinned);
    if (this.switcherEl) {
      const input = this.switcherEl.querySelector<HTMLInputElement>(".pd-pop-search input");
      this.renderSwitcherContent(this.switcherEl, input?.value || "");
    }
  }

  /** Popover Dữ liệu (S1.6): action nhanh + danh sách collections hiện có. Neo cạnh nút rail. */
  private openDataMenu(e: MouseEvent): void {
    if (this.dataMenuEl) {
      this.closeDataMenu();
      return;
    }
    this.closeAllPopovers();
    const anchor = e.currentTarget as HTMLElement;
    const host = this.bodyEl ?? this.contentEl;
    const pop = host.createDiv({ cls: "pd-pop pd-data-pop" });
    this.positionPopoverNearAnchor(pop, anchor);
    this.dataMenuEl = pop;
    this.renderDataMenuContent(pop);
  }

  private closeDataMenu(): void {
    if (!this.dataMenuEl) return;
    this.dataMenuEl.remove();
    this.dataMenuEl = null;
  }

  /** Nội dung popover Dữ liệu: 4 action nhanh + tối đa 8 dòng collection (icon kind + tên + số view dùng). */
  private renderDataMenuContent(pop: HTMLElement): void {
    pop.empty();
    pop.createDiv({ cls: "pd-pop-head", text: "Dữ liệu" });

    const actions = pop.createDiv({ cls: "pd-dm-actions" });
    const action = (icon: string, label: string, onClick: () => void, desc?: string) => {
      if (!desc && actions.querySelector(".pd-dm-act") && !actions.querySelector(".pd-pop-sep")) actions.createDiv({ cls: "pd-pop-sep" });
      const row = actions.createDiv({ cls: "pd-pop-footitem" + (desc ? " pd-dm-act" : "") });
      setIcon(row.createSpan({ cls: desc ? "pd-dm-row-ico" : "" }), icon);
      const t = row.createSpan({ cls: "pd-dm-row-nm" });
      t.createEl("b", { text: label });
      if (desc) t.createSpan({ text: desc });
      row.onclick = () => {
        this.closeDataMenu();
        onClick();
      };
    };
    action("plug", "Kết nối nguồn dữ liệu", () => this.openSourceWizard(), "Thư mục, tag, task, CSV, NocoDB…");
    action("database", "Thêm Entity", () => this.openAddEntity(), "Một loại bản ghi dùng chung");
    action("panel-top", "Thêm View", () => this.openAddView(), "Cách xem đã lưu của Entity");
    action("database-backup", "Quản lý dữ liệu…", () => this.openDataManager());
    action("layout-dashboard", "Dữ liệu của dashboard này…", () => this.openDataManagerScoped());

    const collections = this.store.getCollections();
    if (!collections.length) {
      pop.createDiv({ cls: "pd-pop-empty", text: "Chưa có nguồn dữ liệu nào" });
      return;
    }
    const views = this.store.getViews();
    const sec = pop.createDiv({ cls: "pd-ap-sec pd-dm-list" });
    sec.createDiv({ cls: "pd-ap-lbl", text: "Nguồn dữ liệu" });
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
        this.closeDataMenu();
        this.openDataManager();
      };
    });
    if (collections.length > MAX_ROWS) {
      sec.createDiv({ cls: "pd-dm-more", text: `…và ${collections.length - MAX_ROWS} nữa` });
    }
  }

  /** Popover Giao diện (S1.5): theme preset + accent + card style + mật độ + bo góc. Neo cạnh nút rail. */
  private openAppearanceMenu(e: MouseEvent): void {
    if (this.appearanceEl) {
      this.closeAppearance();
      return;
    }
    this.closeAllPopovers();
    const anchor = e.currentTarget as HTMLElement;
    const host = this.bodyEl ?? this.contentEl;
    const pop = host.createDiv({ cls: "pd-pop pd-ap-pop" });
    this.positionPopoverNearAnchor(pop, anchor);
    this.appearanceEl = pop;
    this.renderAppearanceContent(pop);
  }

  private closeAppearance(): void {
    if (!this.appearanceEl) return;
    this.appearanceEl.remove();
    this.appearanceEl = null;
  }

  /** Nội dung popover Giao diện — đọc dashboard.theme hiện tại (đã fallback theo applyDashboardTheme). */
  private renderAppearanceContent(pop: HTMLElement): void {
    pop.empty();
    const active = this.store.getActive();
    if (!active) {
      pop.createDiv({ cls: "pd-pop-empty", text: "Không có dashboard đang mở" });
      return;
    }
    const theme = active.theme || getThemePreset(undefined);

    pop.createDiv({ cls: "pd-pop-head", text: "Giao diện" });
    const body = pop.createDiv({ cls: "pd-ap-body" });

    // THEME (ADR-0011) — chọn Theme + Chế độ ngay đầu popover.
    this.renderThemeGroup(body, active, theme, pop);
    // Màu tuỳ chỉnh kiểu cũ (nhấn + nền) còn dùng được cho dashboard đang ở "Tuỳ chỉnh", tới khi có bảng sửa Vai trò.
    if (theme.id === "custom") {
      const colorGrp = this.apGroup(body, "Màu tuỳ chỉnh");
      const row = colorGrp.createDiv({ cls: "pd-ap-row pd-ap-colors" });
      const picker = (label: string, value: string, key: "accent" | "surface") => {
        const lbl = row.createEl("label", { cls: "pd-ap-color" });
        const sw = lbl.createSpan({ cls: "pd-ap-color-sw" });
        sw.style.background = value;
        lbl.createSpan({ text: label });
        const input = lbl.createEl("input", { type: "color" });
        input.value = /^#[0-9a-f]{6}$/i.test(value) ? value : "#808080";
        input.onchange = () => void this.applyThemePatch(active.id, { ...theme, [key]: input.value }, pop);
      };
      picker("Màu nhấn", theme.accent, "accent");
      picker("Màu nền", theme.surface, "surface");
    }

    // FONT — tiêu đề và nội dung tách riêng; chọn sẵn hoặc gõ tên font đã cài trên máy.
    const fontSec = this.apGroup(body, "Chữ");
    const legacyBody = theme.font === "serif" ? "serif" : theme.font === "mono" ? "mono" : "obsidian";
    this.renderFontRow(fontSec, "Tiêu đề", theme.headFont || "obsidian", (v) => void this.applyThemePatch(active.id, { ...theme, headFont: v }, pop));
    this.renderThemeSeg(
      fontSec,
      "Kiểu chữ tiêu đề",
      [
        ["", "Mặc định"],
        ["normal", "Aa"],
        ["upper", "AA"],
      ],
      theme.headCase ?? "",
      (v) => void this.applyThemePatch(active.id, { ...theme, headCase: (v || undefined) as DashboardThemeConfig["headCase"] }, pop),
    );
    this.renderFontRow(fontSec, "Nội dung", theme.bodyFont || legacyBody, (v) => void this.applyThemePatch(active.id, { ...theme, bodyFont: v }, pop));

    const cardGrp = this.apGroup(body, "Thẻ");

    // KIỂU CARD / MẬT ĐỘ / BO GÓC — enum sẵn có trong DashboardThemeConfig.
    this.renderThemeSeg(
      cardGrp,
      "Kiểu thẻ",
      [
        ["solid", "Solid"],
        ["outlined", "Viền"],
        ["glass", "Kính"],
        ["flat", "Phẳng"],
      ],
      theme.cardStyle,
      (v) => void this.applyThemePatch(active.id, { ...theme, cardStyle: v as DashboardThemeConfig["cardStyle"] }, pop)
    );
    this.renderThemeSeg(
      cardGrp,
      "Mật độ",
      [
        ["compact", "Gọn"],
        ["cozy", "Vừa"],
        ["spacious", "Thoáng"],
      ],
      theme.density,
      (v) => void this.applyThemePatch(active.id, { ...theme, density: v as DashboardThemeConfig["density"] }, pop)
    );
    // "Bo góc" mockup vẽ slider 0-20px, nhưng DashboardThemeConfig.radius là enum (soft/sharp/round),
    // không phải số — dùng segmented 3 nấc thay slider liên tục để tránh thêm field schema mới.
    this.renderThemeSeg(
      cardGrp,
      "Bo góc",
      [
        ["sharp", "Sắc"],
        ["soft", "Mềm"],
        ["round", "Tròn"],
      ],
      theme.radius,
      (v) => void this.applyThemePatch(active.id, { ...theme, radius: v as DashboardThemeConfig["radius"] }, pop)
    );

    // Bố cục đầu trang: Dữ liệu (ảnh bìa + lưới) · Tìm kiếm (tiêu đề + thanh tìm giữa trang).
    const pageGrp = this.apGroup(body, "Trang");
    this.renderThemeSeg(
      pageGrp,
      "Bố cục",
      [
        ["data", "Dữ liệu"],
        ["search", "Tìm kiếm"],
      ],
      active.layout === "search" ? "search" : "data",
      async (v) => {
        await this.store.updateDashboardMeta(active.id, { layout: v === "search" ? "search" : "data" });
        this.closeAppearance();
        this.renderAll();
      }
    );

    // S14.2 — ẩn/hiện sidebar (thanh trang trí trái). Segment cho khớp các mục khác trong popover.
    this.renderThemeSeg(
      pageGrp,
      "Sidebar",
      [
        ["show", "Hiện"],
        ["hide", "Ẩn"],
      ],
      sidebarHidden(active) ? "hide" : "show",
      async (v) => {
        await this.store.updateDashboardMeta(active.id, { hideSidebar: v === "hide" });
        this.closeAppearance();
        this.renderAll();
      }
    );

    // Độ rộng nội dung: Toàn màn (mặc định) hoặc Giới hạn = mức trần px, màn hẹp hơn vẫn co lại.
    const maxW = contentMaxWidth(theme.contentWidth);
    this.renderThemeSeg(
      pageGrp,
      "Độ rộng",
      [
        ["full", "Toàn màn"],
        ["max", "Giới hạn"],
      ],
      maxW ? "max" : "full",
      (v) => void this.applyThemePatch(active.id, { ...theme, contentWidth: v === "max" ? CONTENT_WIDTH.dflt : undefined }, pop)
    );
    if (maxW) {
      const line = pageGrp.createDiv({ cls: "pd-ap-row pd-ap-width" });
      const head = line.createDiv({ cls: "pd-bgc-head" });
      head.createSpan({ text: "Rộng tối đa" });
      const out = head.createSpan({ cls: "pd-bgc-val", text: `${maxW}px` });
      const { min, max, step } = CONTENT_WIDTH;
      const input = line.createEl("input", { cls: "pd-bgc-range", type: "range", attr: { min, max, step, "aria-label": "Rộng tối đa" } });
      input.value = String(maxW);
      const paint = () => { input.style.setProperty("--p", `${((Number(input.value) - min) / (max - min)) * 100}%`); out.setText(`${input.value}px`); };
      paint();
      input.oninput = paint;
      input.onchange = () => void this.applyThemePatch(active.id, { ...theme, contentWidth: Number(input.value) }, pop);
    }

    renderBgControls(this.app, body, theme.background, (src) => this.resolveVaultImage(src), (background) =>
      void this.applyThemePatch(active.id, { ...theme, background }, pop)
    );

    this.renderLabelColors(body, active);
    this.renderCompareDefault(body, active);

    const foot = pop.createDiv({ cls: "pd-pop-foot" });
    // S14.6 — trình sửa menu sidebar (trước chỉ sửa được bằng cách vá data.json tay).
    const navItem = foot.createDiv({ cls: "pd-pop-footitem" });
    setIcon(navItem.createSpan(), "list-tree");
    navItem.createSpan({ text: "Sửa menu sidebar…" });
    navItem.onclick = () => {
      this.closeAppearance();
      new SidebarNavModal(
        this.app,
        active.sidebarNav,
        this.store.getAll().map((d) => ({ id: d.id, name: d.name })),
        async (cfg) => {
          await this.store.updateDashboardMeta(active.id, { sidebarNav: cfg });
          this.renderAll();
        }
      ).open();
    };
    const advItem = foot.createDiv({ cls: "pd-pop-footitem" });
    setIcon(advItem.createSpan(), "sliders-horizontal");
    advItem.createSpan({ text: "Cover & quyền truy cập…" });
    advItem.onclick = () => {
      this.closeAppearance();
      this.openAppearance();
    };
    const saveItem = foot.createDiv({ cls: "pd-pop-footitem" });
    setIcon(saveItem.createSpan(), "save");
    saveItem.createSpan({ text: "Lưu làm template…" });
    saveItem.onclick = () => {
      this.closeAppearance();
      this.openSaveTemplate();
    };
  }

  /** #59 — So sánh mặc định cho mọi widget của dashboard (widget ghi đè trong cài đặt widget). */
  private renderCompareDefault(body: HTMLElement, active: DashboardDef): void {
    const cur = this.tempCompare ?? active.compare ?? { mode: "off" as const, period: "month" as const };
    const grp = this.apGroup(body, "So sánh");
    const save = async (compare: CompareSetting) => {
      await this.store.updateDashboardMeta(active.id, { compare });
      this.tempCompare = undefined;
      this.closeAppearance();
      this.renderAll();
    };
    this.renderThemeSeg(grp, "So sánh", COMPARE_MODES.map((m) => [m, COMPARE_MODE_LABEL[m]] as [string, string]), cur.mode, (v) => void save({ ...cur, mode: v as CompareMode }));
    if (cur.mode !== "off")
      this.renderThemeSeg(grp, "Kỳ", COMPARE_PERIODS.map((p) => [p, COMPARE_PERIOD_LABEL[p]] as [string, string]), cur.period, (v) => void save({ ...cur, period: v as ComparePeriod }));
  }

  /** #45 — ô Phân loại của nhãn trên dashboard đang xem (ghi im lặng khi nhãn mới). */
  private labelSlot(label: string): string | undefined {
    const id = this.store.getActive()?.id;
    return id ? this.store.labelSlot(id, label) : undefined;
  }

  /** #45 — mục "Màu theo nhãn" của popover Giao diện (chỉ xem): nhãn đang dùng + ô Phân loại; hết ô ghi "Khác". */
  private renderLabelColors(body: HTMLElement, active: DashboardDef): void {
    const rows = labelColorRows(active.labelColors);
    const grp = this.apGroup(body, "Màu theo nhãn");
    if (!rows.length) {
      grp.createDiv({ cls: "pd-ap-hint pd-ap-lc-empty", text: "Chưa có nhãn nào được tô màu" });
      return;
    }
    for (const r of rows) {
      const row = grp.createDiv({ cls: "pd-ap-row pd-ap-lc-row", attr: { "data-slot": r.slot } });
      row.createSpan({ cls: "pd-ap-lc-dot" }).style.background = roleVar(r.slot);
      row.createSpan({ cls: "pd-ap-rowlbl pd-ap-lc-label", text: r.label });
      row.createSpan({ cls: "pd-ap-hint pd-ap-lc-slot", text: r.name });
    }
  }

  /** Nhóm THEME của popover Giao diện: Theme đang dùng, ô chọn 7 Theme có sẵn, Chế độ (khoá khi Theme chỉ có một bản). */
  private renderThemeGroup(body: HTMLElement, active: DashboardDef, theme: DashboardThemeConfig, pop: HTMLElement): void {
    const shown = normalizeLegacyTheme(theme) ?? theme;
    const r = resolveThemeRoles(shown.id, shown.mode, this.obsidianIsDark());
    const grp = this.apGroup(body, "Theme");
    const cur = grp.createDiv({ cls: "pd-ap-themecur" });
    const dots = cur.createSpan({ cls: "pd-ap-themedots" });
    if (r) [r.roles.bg, r.roles.accent, r.roles.t3, r.roles.ok, r.roles.bad].forEach((c) => (dots.createSpan().style.background = c));
    cur.createSpan({ cls: "pd-ap-themename", text: findTheme(shown.id)?.label ?? (shown.label || shown.id) });
    cur.createSpan({ cls: "pd-ap-hint pd-ap-thememode", text: !r ? "màu tuỳ chỉnh" : r.mode === "dark" ? "tối" : "sáng" });
    grp.createDiv({ cls: "pd-ap-sublbl", text: "Có sẵn" });
    const tiles = grp.createDiv({ cls: "pd-ap-themes" });
    const want = r?.mode ?? (this.obsidianIsDark() ? "dark" : "light");
    const pending = userThemes?.draftFor(active.id);
    if (pending) {
      const d = grp.createDiv({ cls: "pd-ap-draft" });
      d.createSpan({ text: `Đang xem bản nháp chưa lưu: ${pending.data.name}` });
      const again = d.createEl("button", { cls: "pd-ap-draftbtn", text: "Sửa tiếp / Lưu" });
      again.onclick = () => { this.closeAppearance(); this.openThemeManager(active.id, true); };
      const drop = d.createEl("button", { cls: "pd-ap-draftbtn", text: "Bỏ" });
      drop.onclick = () => { userThemes.setDraft(null); this.applyDashboardTheme(this.contentEl, this.store.getActive()); this.renderAppearanceContent(pop); };
    }
    [...BUILTIN_THEMES, ...getUserThemes().filter((t) => t.id !== DRAFT_ID)].forEach((def) => {
      // Ô màu theo Mode đang xem (Theme chỉ một bản thì lấy bản đó).
      const v = def.variants[want] ?? def.variants.auto ?? defaultVariant(def.id)!;
      const tile = tiles.createEl("button", { cls: "pd-ap-th" + (def.id === shown.id ? " is-on" : ""), attr: { title: def.label, "aria-label": def.label } });
      tile.createSpan({ cls: "pd-ap-th-sw" }).style.background = `linear-gradient(135deg, ${v.card} 50%, ${v.accent} 50%)`;
      tile.createSpan({ cls: "pd-ap-th-nm", text: def.label });
      tile.onclick = () => {
        if (userThemes?.draftFor(active.id)) userThemes.setDraft(null); // chọn Theme khác = bỏ bản nháp
        void this.applyThemePatch(active.id, withBuiltinTheme(theme, def.id), pop);
      };
    });
    if (r) {
      this.renderThemeSeg(
        grp,
        "Chế độ",
        [["light", "Sáng"], ["dark", "Tối"], ["auto", "Theo Obsidian"]],
        r.locked || shown.mode === "light" || shown.mode === "dark" ? r.mode : "auto",
        (v) => void this.applyThemePatch(active.id, { ...theme, mode: v as DashboardThemeConfig["mode"] }, pop),
        r.locked
      );
      if (r.locked) grp.createDiv({ cls: "pd-ap-hint", text: `${findTheme(shown.id)?.label} chỉ có Mode ${r.mode === "dark" ? "tối" : "sáng"} — Chế độ khoá theo Theme.` });
    }
    const acts = grp.createDiv({ cls: "pd-ap-themeacts" });
    const custom = acts.createEl("button", { cls: "pd-ap-custom", text: "Tuỳ chỉnh màu" });
    custom.onclick = () => {
      this.closeAppearance();
      this.openThemeManager(active.id, true);
    };
    const manage = acts.createEl("button", { cls: "pd-ap-manage mod-cta", text: "Quản lý Theme…" });
    manage.onclick = () => {
      this.closeAppearance();
      this.openThemeManager(active.id);
    };
  }

  /** Hộp thoại Quản lý Theme (#17): áp Theme có sẵn cho một dashboard hoặc làm Theme mặc định cho dashboard mới. */
  private openThemeManager(initialId: string, editNow = false): void {
    const defaultBase = () => this.store.getSettings().defaultTheme ?? getThemePreset("obsidian");
    new ThemeManagerModal(this.app, {
      targets: () => [
        ...this.store.getAll().map((d) => ({ key: d.id, label: d.name })),
        { key: DEFAULT_TARGET, label: "Dashboard mới (mặc định)" },
      ],
      initialTarget: initialId,
      editNow,
      themeOf: (key) =>
        normalizeLegacyTheme(key === DEFAULT_TARGET ? defaultBase() : this.store.getAll().find((d) => d.id === key)?.theme) ?? getThemePreset("obsidian"),
      apply: async (key, themeId) => {
        if (key === DEFAULT_TARGET) {
          await this.store.updateSettings({ defaultTheme: withBuiltinTheme(normalizeLegacyTheme(defaultBase())!, themeId) });
          return;
        }
        const base = normalizeLegacyTheme(this.store.getAll().find((d) => d.id === key)?.theme) ?? getThemePreset("obsidian");
        await this.store.updateDashboardMeta(key, { theme: withBuiltinTheme(base, themeId) });
        if (this.store.getActive()?.id === key) {
          this.applyDashboardTheme(this.contentEl, this.store.getActive());
          if (this.bodyEl) {
            this.bodyEl.querySelector(":scope > .pd-bg")?.remove();
            this.renderBackground(this.bodyEl, this.store.getActive());
          }
        }
      },
      preview: (key, themeId, mode) => {
        const active = this.store.getActive();
        if (!active || active.id !== key) return; // chỉ xem trước trên dashboard đang mở
        if (!themeId) return this.applyDashboardTheme(this.contentEl, active);
        const base = normalizeLegacyTheme(active.theme) ?? getThemePreset("obsidian");
        // accent rỗng: Nhấn của bản nháp, không phải Nhấn cũ của dashboard (không thành "ghi đè").
        applyThemeSurface(this.contentEl, { ...base, id: themeId as DashboardThemeConfig["id"], accent: "", ...(mode ? { mode } : {}) }, this.obsidianIsDark());
      },
      onDeleted: async (themeId) => {
        const s = this.store.getSettings();
        const fb = s.defaultTheme && s.defaultTheme.id !== themeId && findTheme(s.defaultTheme.id) ? s.defaultTheme.id : "pie";
        for (const d of this.store.getAll()) {
          if (d.theme?.id === themeId) await this.store.updateDashboardMeta(d.id, { theme: withBuiltinTheme(d.theme, fb) });
        }
        if (s.defaultTheme?.id === themeId) await this.store.updateSettings({ defaultTheme: withBuiltinTheme(s.defaultTheme, "pie") });
        this.applyDashboardTheme(this.contentEl, this.store.getActive());
      },
      obsidianIsDark: () => this.obsidianIsDark(),
    }).open();
  }

  /** Segmented control tái dùng cho Kiểu card / Mật độ / Bo góc. */
  /** Một hàng chọn font: danh sách sẵn + "Font khác…" (gõ tên font đã cài; tên lạ bị lọc). */
  private renderFontRow(parent: HTMLElement, label: string, value: string, onSave: (v: string) => void): void {
    const row = parent.createDiv({ cls: "pd-ap-row pd-ap-fontrow" });
    row.createSpan({ cls: "pd-ap-rowlbl", text: label });
    const known = FONT_CHOICES.some(([v]) => v === value);
    const sel = row.createEl("select", { cls: "dropdown" });
    FONT_CHOICES.forEach(([v, l]) => sel.createEl("option", { value: v, text: l }));
    sel.createEl("option", { value: "__other", text: "Font khác…" });
    sel.value = known ? value : "__other";
    const input = parent.createEl("input", { type: "text", cls: "pd-ap-fontname", attr: { placeholder: "Tên font đã cài, vd Be Vietnam Pro" } });
    input.value = known ? "" : value;
    input.toggle(!known);
    sel.onchange = () => {
      if (sel.value === "__other") {
        input.toggle(true);
        input.focus();
      } else onSave(sel.value);
    };
    input.onchange = () => {
      const name = safeFontName(input.value);
      if (name) onSave(name);
      else new Notice("Tên font chỉ gồm chữ, số, khoảng trắng hoặc gạch nối");
    };
  }

  /** Một nhóm trong popover Giao diện: nhãn nhóm + khối chứa các hàng (nhãn trái, ô chỉnh phải). */
  private apGroup(body: HTMLElement, title: string): HTMLElement {
    body.createDiv({ cls: "pd-ap-lbl", text: title });
    return body.createDiv({ cls: "pd-ap-grp" });
  }

  private renderThemeSeg(
    parent: HTMLElement,
    label: string,
    options: Array<[string, string]>,
    value: string,
    onChange: (v: string) => void | Promise<void>,
    disabled = false
  ): void {
    const row = parent.createDiv({ cls: "pd-ap-row" });
    row.createSpan({ cls: "pd-ap-rowlbl", text: label });
    const seg = row.createDiv({ cls: "pd-ap-seg" });
    options.forEach(([v, lbl]) => {
      const btn = seg.createEl("button", { cls: "pd-ap-seg-btn", text: lbl });
      if (v === value) btn.addClass("on");
      if (disabled) btn.disabled = true;
      btn.onclick = () => onChange(v);
    });
  }

  /** Lưu patch theme cho 1 dashboard + áp ngay lên root (không renderAll để giữ popover mở). */
  private async applyThemePatch(dashboardId: string, theme: DashboardThemeConfig, pop: HTMLElement): Promise<void> {
    await this.store.updateDashboardMeta(dashboardId, { theme });
    this.applyDashboardTheme(this.contentEl, this.store.getActive());
    if (this.bodyEl) {
      this.bodyEl.querySelector(":scope > .pd-bg")?.remove();
      this.renderBackground(this.bodyEl, this.store.getActive());
    }
    if (this.appearanceEl === pop) this.renderAppearanceContent(pop);
  }

  /** Menu "⋯": Dashboard mới, import/export dashboard, import/export template, xoá dashboard này. */
  private openOverflowMenu(e: MouseEvent): void {
    this.closeAllPopovers();
    const menu = new Menu();
    menu.addItem((it) => it.setTitle("Dashboard mới").setIcon("plus").onClick(() => openSetupWizard(this.app, this.store, this.registry.list(), () => this.renderAll())));
    menu.addSeparator();
    menu.addItem((it) =>
      it.setTitle("Import dashboard…").setIcon("file-input").onClick(() => this.openImportDashboard())
    );
    menu.addItem((it) =>
      it.setTitle("Export dashboard").setIcon("file-output").onClick(() => void this.exportActiveDashboard())
    );
    menu.addSeparator();
    menu.addItem((it) =>
      it.setTitle("Import template…").setIcon("upload").onClick(() => this.openImportTemplate())
    );
    menu.addItem((it) =>
      it.setTitle("Export template").setIcon("download").onClick(() => void this.exportActiveTemplate())
    );
    menu.addItem((it) => it.setTitle("Sao chép link trạng thái").setIcon("link").onClick(() => void this.copyStateLink()));
    menu.addSeparator();
    menu.addItem((it) =>
      it.setTitle("Xoá dashboard này").setIcon("trash-2").onClick(() => void this.deleteActiveDashboard())
    );
    menu.showAtMouseEvent(e);
  }

  /** Thêm dashboard mới (từ template hoặc rỗng) — tách từ toolbar cũ. */
  private openAddDashboard(): void {
    new TemplatePickerModal(this.app, this.store.getCustomTemplates(), async (tpl) => {
      const n = this.store.getAll().length + 1;
      const name = tpl ? tpl.name : `Dashboard ${n}`;
      if (tpl) await this.store.addDashboardFromTemplate(name, "bundle" in tpl ? tpl.bundle : tpl.build());
      else await this.store.addDashboard(name, []);
      this.renderAll();
    }).open();
  }

  /** Xoá dashboard đang hoạt động — tách từ toolbar cũ. */
  private async deleteActiveDashboard(): Promise<void> {
    const active = this.store.getActive();
    if (!active) return;
    if (this.store.getAll().length <= 1) {
      new Notice("Phải giữ lại ít nhất 1 dashboard");
      return;
    }
    const ok = await confirmModal(this.app, `Xoá dashboard "${active.name}"?`);
    if (!ok) return;
    const removed = await this.store.removeDashboard(active.id);
    if (!removed) {
      new Notice("Không thể xoá dashboard này");
      return;
    }
    this.renderAll();
  }

  /** Khoá/mở khoá layout — tách từ toolbar cũ. */
  private async toggleLock(): Promise<void> {
    const current = this.store.getActive();
    if (!current) return;
    const nextLocked = !current.locked;
    await this.store.setDashboardLocked(current.id, nextLocked);
    if (nextLocked && this.editMode) this.editMode = false;
    this.renderAll();
  }

  /** Obsidian đang ở theme tối? (class do chính Obsidian gắn lên body). */
  private obsidianIsDark(): boolean {
    return activeDocument.body.classList.contains("theme-dark");
  }

  private applyDashboardTheme(root: HTMLElement, dashboard: DashboardDef | null): void {
    // Root-cause fix (S1.5): dùng thẳng dashboard.theme (đã full field) thay vì re-derive từ
    // getThemePreset(id) — cách cũ luôn nạp lại preset gốc, xoá mất mọi override accent/card/
    // density/radius mà popover Giao diện lưu qua updateDashboardMeta().
    // Theme cũ (cozy, academia…) đọc ra thành Theme mới gần nhất, Kiểu dáng giữ nguyên; dữ liệu không bị ghi đè.
    let theme = normalizeLegacyTheme(dashboard?.theme) ?? normalizeLegacyTheme(getThemePreset(undefined))!;
    // Theme của bạn đã bị xoá/mất file: hiện Pie (chỉ hiển thị, không ghi đè dữ liệu).
    if (theme.id.startsWith("user-") && !findTheme(theme.id)) theme = withBuiltinTheme(theme, "pie");
    // Bản nháp Tuỳ chỉnh màu chưa lưu của dashboard này: vẫn hiện để xem (không ghi vào dữ liệu).
    if (dashboard && userThemes?.draftFor(dashboard.id)) theme = { ...theme, id: DRAFT_ID };
    // Bề mặt theme (attr + biến inline) bơm qua MỘT spec chung với PdModal — xem themes.ts.
    applyThemeSurface(root, theme, this.obsidianIsDark());
    // Độ rộng nội dung: gắn ở root để đổi từ popover (không vẽ lại .pd-main) vẫn ăn ngay.
    const maxW = contentMaxWidth(theme.contentWidth);
    if (maxW) root.style.setProperty("--pd-content-max", `${maxW}px`);
    else root.style.removeProperty("--pd-content-max");
    // E5e — đổi density (data-density ở trên) đổi luôn --pd-gap; grid đã tồn tại (vd đổi từ popover
    // Giao diện, không renderAll) thì bơm margin mới ngay để khe GIỮA widget đổi theo, không cần reload.
    if (this.grid && this.gridEl) {
      this.grid.margin(this.readGapPx(this.gridEl));
    }
  }

  /** Đọc token --pd-gap (đổi theo density qua CSS) để dùng làm margin gridstack (E5e).
   *  el phải đã attach DOM (data-density/data-theme đã set) để computed style đúng; fallback contentEl rồi 8px. */
  private readGapPx(el: HTMLElement): number {
    const fromEl = parseInt(getComputedStyle(el).getPropertyValue("--pd-gap"), 10);
    if (!Number.isNaN(fromEl)) return fromEl;
    const fromRoot = parseInt(getComputedStyle(this.contentEl).getPropertyValue("--pd-gap"), 10);
    return Number.isNaN(fromRoot) ? 8 : fromRoot;
  }

  /** Khối đầu trang của bố cục tìm kiếm: icon + tên dashboard + widget Thanh tìm kiếm (có nút Note mới, hàng lọc loại file). */
  private renderSearchHero(root: HTMLElement, dashboard: DashboardDef): void {
    const hero = root.createDiv({ cls: "pd-hero" });
    const title = hero.createDiv({ cls: "pd-hero-title" });
    setIcon(title.createDiv({ cls: "pd-hero-ic" }), `${(this.store.getSettings().searchBar?.heroIcon || HERO_ICON) as string}`);
    title.createEl("h1", { text: dashboard.name });
    const def = this.registry.get("search-bar");
    if (!def || !this.renderCmp) return;
    const host = hero.createDiv({ cls: "pd-hero-search" });
    const inst = { id: `pd-hero-${dashboard.id}`, type: "search-bar", x: 0, y: 0, w: 8, h: 3, config: { ...(this.store.getSettings().searchBar ?? {}) } };
    const cleanup = renderSafely("search-bar", host, () => def.render(host, inst, { app: this.app, editMode: false, component: this.renderCmp!, data: this.data }));
    if (typeof cleanup === "function") this.renderCmp.register(cleanup);
  }

  private renderDashboardCover(root: HTMLElement, dashboard: DashboardDef | null): void {
    const cover = dashboard?.cover;
    if (!cover || cover.kind === "none") return;
    const el = root.createDiv({ cls: "pd-dashboard-cover" });
    el.style.height = `${cover.height || 150}px`;
    const hasImg = (cover.kind === "image" || cover.kind === "url") && !!cover.src;
    if (hasImg) {
      const img = el.createEl("img");
      img.onerror = () => img.remove(); // ảnh hỏng → lộ nền cover, không hiện biểu tượng ảnh vỡ
      img.src = this.resolveVaultImage(cover.src!);
      img.style.objectPosition = cover.position || "center";
    }
    // Title block: avatar 44px + H1 đè lên đáy cover (khớp mockup pd-titlewrap).
    const first = dashboard?.widgets?.[0];
    if (dashboard && first?.type !== "banner") {
      const copy = root.createDiv({ cls: "pd-dashboard-cover-copy" });
      const avatar = copy.createDiv({ cls: "pd-dashboard-cover-avatar" });
      if (cover.avatar || hasImg) {
        const aimg = avatar.createEl("img");
        aimg.onerror = () => aimg.remove();
        aimg.src = this.resolveVaultImage(cover.avatar || cover.src!);
      }
      copy.createEl("h1", { cls: "pd-dashboard-cover-title", text: dashboard.name });
    }
  }

  /** Ảnh nền nằm sau vùng cuộn (không trôi khi cuộn); thẻ trong suốt nhờ data-bg + --pd-card-alpha. */
  private renderBackground(body: HTMLElement, dashboard: DashboardDef | null): void {
    const bg = bgStyle(dashboard?.theme?.background);
    if (!bg) return;
    const el = createDiv({ cls: "pd-bg" + (bg.placement === "banner" ? " is-banner" : "") });
    if (bg.pattern) {
      // Nền SVG tự vẽ (chuỗi tĩnh trong data/bg-patterns.ts, không lấy từ người dùng) → parse thành nút SVG.
      const svg = new DOMParser().parseFromString(bgPatternSvg(bg.pattern), "image/svg+xml").documentElement;
      el.addClass("is-pattern");
      el.appendChild(activeDocument.importNode(svg, true));
    } else {
      const url = guardUrl(this.resolveVaultImage(bg.src));
      if (!url) return;
      el.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
    }
    body.prepend(el);
    el.style.opacity = String(bg.opacity);
    if (bg.blur) el.style.filter = `blur(${bg.blur}px)`;
  }

  private resolveVaultImage(src: string): string {
    if (/^https?:\/\//.test(src)) return src;
    const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
    const linked = this.app.metadataCache.getFirstLinkpathDest(clean, "");
    if (linked) return this.app.vault.getResourcePath(linked);
    const byPath = this.app.vault.getAbstractFileByPath(clean);
    if (byPath instanceof TFile) return this.app.vault.getResourcePath(byPath);
    return src;
  }

  private renderSidebar(root: HTMLElement): void {
    const sb = root.createDiv({ cls: "pd-sidebar" });

    // Khối "Bàn chỉ huy": giờ + ngày + 3 vòng tiến độ Năm/Quý/Tuần (số thật, tính lại mỗi lần cập nhật).
    const hero = sb.createDiv({ cls: "pd-sb-hero" });
    const time = hero.createDiv({ cls: "pd-sb-time" });
    const date = hero.createDiv({ cls: "pd-sb-date" });
    const svg = hero.createSvg("svg", { cls: "pd-sb-rings", attr: { viewBox: "0 0 88 88", width: "62", height: "62" } });
    const legend = hero.createDiv({ cls: "pd-sb-legend" });
    const RINGS: Array<[string, number]> = [["Năm", 38], ["Quý", 27], ["Tuần", 16]];
    const arcs = RINGS.map(([, r], i) => {
      svg.createSvg("circle", { cls: "pd-sb-ring-track", attr: { r: String(r), cx: "44", cy: "44" } });
      return svg.createSvg("circle", { cls: ["pd-sb-ring-arc", `pd-sb-ring-${i}`], attr: { r: String(r), cx: "44", cy: "44", transform: "rotate(-90 44 44)" } });
    });
    const legendEls = RINGS.map((_ring, i) => {
      const li = legend.createSpan();
      li.createEl("i", { cls: `pd-sb-ring-${i}` });
      return li.createSpan();
    });
    const upd = () => {
      const d = new Date();
      time.setText(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"));
      date.setText(d.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" }));
      periodProgress(d).forEach((pct, i) => {
        const C = 2 * Math.PI * RINGS[i][1];
        arcs[i].setAttr("stroke-dasharray", `${(C * pct) / 100} ${C}`);
        legendEls[i].setText(`${RINGS[i][0]} ${pct}%`);
      });
    };
    upd();
    const iv = window.setInterval(() => animPaused(sb) || upd(), 15000);
    this.cleanups.push(() => window.clearInterval(iv));

    // Ô tìm = mở bảng chọn dashboard có sẵn (không dựng tìm kiếm thứ hai).
    const find = sb.createDiv({ cls: "pd-sb-find", attr: { role: "button" } });
    setIcon(find.createSpan({ cls: "pd-sb-find-ic" }), "search");
    find.createSpan({ text: "Tìm dashboard…" });
    find.onclick = (e) => this.openDashboardSwitcher(e);

    // S14.4 — nav HOẠT ĐỘNG: mặc định liệt kê dashboard (bấm = chuyển); cấu hình được qua
    // active.sidebarNav (nhóm + mục note/command/url/dashboard). Logic thuần ở widgets/sidebar-nav.
    const active = this.store.getActive();
    const dashRefs = this.store.getAll().map((d) => ({ id: d.id, name: d.name }));
    const model = sidebarNavModel(active?.sidebarNav, dashRefs, active?.id ?? "");
    const byId = new Map(this.store.getAll().map((d) => [d.id, d]));
    model.forEach((g) => {
      const grp = sb.createDiv({ cls: "pd-sb-group" });
      if (g.label) grp.createDiv({ cls: "pd-sb-eyebrow", text: g.label });
      g.items.forEach((it) => {
        const clickable = it.action.kind !== "none";
        const nav = grp.createDiv({
          cls: "pd-sb-nav" + (it.active ? " active" : "") + (clickable ? " is-clickable" : ""),
          attr: clickable ? { role: "button" } : {},
        });
        const dash = it.action.kind === "dashboard" ? byId.get(it.action.value) : undefined;
        const sq = nav.createSpan({ cls: "pd-sb-navic" });
        if (dash?.theme?.accent) sq.style.setProperty("--pd-sb-sq", dash.theme.accent);
        setIcon(sq, it.icon ?? (dash ? "layout-grid" : "circle"));
        nav.createSpan({ cls: "pd-sb-navlabel", text: it.label });
        if (dash) nav.createSpan({ cls: "pd-sb-navcount", text: String(dash.widgets.length) });
        if (clickable) nav.onclick = () => this.runNavAction(it.action);
      });
    });
  }

  /** Thực thi hành động nav — chuyển dashboard / mở note / lệnh / URL. Nơi DUY NHẤT chạm API. */
  private runNavAction(action: import("./widgets/sidebar-nav").NavAction): void {
    if (action.kind === "dashboard") {
      void this.store.setActive(action.value).then(() => this.renderAll());
    } else if (action.kind === "note") {
      openNote(this.app, action.value);
    } else if (action.kind === "command") {
      (this.app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById(action.value);
    } else if (action.kind === "url") {
      window.open(action.value, "_blank");
    }
  }

  /** Panel Widget palette (S1.3): trượt từ mép phải, tìm kiếm + tab phân loại + lưới thẻ. */
  private openAddMenu(): void {
    if (this.paletteEl) {
      this.closePalette();
      return;
    }
    this.closeAllPopovers();
    const host = this.bodyEl ?? this.contentEl;
    const panel = host.createDiv({ cls: "pd-widget-palette" });
    this.paletteEl = panel;
    this.paletteCat = "all";
    this.paletteQuery = "";
    this.renderPaletteContent(panel);
    window.requestAnimationFrame(() => panel.addClass("is-open"));
  }

  private resetPalettePreviews(): void {
    this.paletteIo?.disconnect();
    this.paletteIo = null;
    this.paletteCmp?.unload();
    this.paletteCmp = null;
  }

  private closePalette(): void {
    this.resetPalettePreviews();
    if (!this.paletteEl) return;
    this.paletteEl.remove();
    this.paletteEl = null;
  }

  /** Bảng Thêm widget (prototype/picker-popover-v1.html): cửa sổ giữa màn, ô tìm, cột 6 nhóm chức năng,
   *  lưới 2 cột; rê chuột vào widget → khung nổi vẽ widget thật bằng cấu hình mặc định. */
  private renderPaletteContent(panel: HTMLElement): void {
    panel.empty();
    panel.onclick = (e) => { if (e.target === panel) this.closePalette(); };
    const win = panel.createDiv({ cls: "pd-wp-win" });
    const head = win.createDiv({ cls: "pd-wp-head" });
    head.createEl("b", { text: "Thêm widget" });
    const close = head.createEl("button", { cls: "pd-wp-close", attr: { "aria-label": "Đóng" } });
    setIcon(close, "x");
    close.onclick = () => this.closePalette();

    const search = win.createDiv({ cls: "pd-wp-search" });
    setIcon(search.createSpan({ cls: "pd-wp-search-ic" }), "search");
    const input = search.createEl("input", { attr: { type: "text", placeholder: "Tìm widget… (vd: lịch, KPI, ảnh)", spellcheck: "false" } });
    input.value = this.paletteQuery;

    const bodyEl = win.createDiv({ cls: "pd-wp-body" });
    const rail = bodyEl.createDiv({ cls: "pd-wp-rail" });
    const grid = bodyEl.createDiv({ cls: "pd-wp-list" });
    const pv = panel.createDiv({ cls: "pd-wp-pv" });
    const paint = () => { this.renderPaletteRail(rail, grid, pv); this.renderPaletteGrid(grid, pv); };
    paint();
    input.oninput = () => { this.paletteQuery = input.value; paint(); };
    input.onkeydown = (e) => { if (e.key === "Escape") this.closePalette(); };
    grid.addEventListener("scroll", () => pv.removeClass("is-on"));

    const foot = rail.createDiv({ cls: "pd-wp-foot" });
    const packLink = foot.createEl("button", { cls: "pd-wp-footlink" });
    setIcon(packLink.createSpan(), "package");
    packLink.createSpan({ text: "Gói dựng sẵn…" });
    packLink.onclick = () => {
      this.closePalette();
      (this.app as unknown as { commands: { executeCommandById(id: string): boolean } }).commands.executeCommandById("pie-dashboard:install-pack");
    };
    const savedViewLink = foot.createEl("button", { cls: "pd-wp-footlink" });
    setIcon(savedViewLink.createSpan(), "database");
    savedViewLink.createSpan({ text: "Từ view đã lưu…" });
    savedViewLink.onclick = () => {
      this.closePalette();
      this.openSavedViewPicker();
    };

    window.requestAnimationFrame(() => input.focus());
  }

  private paletteHits(): WidgetDef[] {
    const q = this.paletteQuery.trim().toLowerCase();
    return this.registry.list().filter((d) => !q || d.title.toLowerCase().includes(q) || (d.desc || "").toLowerCase().includes(q));
  }

  /** Cột nhóm: Tất cả + 6 nhóm, kèm số widget khớp ô tìm. */
  private renderPaletteRail(rail: HTMLElement, grid: HTMLElement, pv: HTMLElement): void {
    rail.querySelectorAll(":scope > .pd-wp-cat").forEach((el) => el.remove());
    const hits = this.paletteHits();
    const groups: ReadonlyArray<readonly [PaletteCategory, string, string]> = [["all", "Tất cả", "layout-grid"], ...WIDGET_GROUPS];
    groups.slice().reverse().forEach(([k, label, icon]) => {
      const b = createEl("button", { cls: "pd-wp-cat" + (this.paletteCat === k ? " is-on" : "") });
      setIcon(b.createSpan({ cls: "pd-wp-cat-ic" }), icon);
      b.createSpan({ text: label });
      b.createSpan({ cls: "pd-wp-cat-n", text: String(k === "all" ? hits.length : hits.filter((d) => widgetGroup(d) === k).length) });
      b.onclick = () => { this.paletteCat = k; this.renderPaletteRail(rail, grid, pv); this.renderPaletteGrid(grid, pv); grid.scrollTop = 0; };
      rail.prepend(b);
    });
  }

  /** Lưới widget theo nhóm đang chọn (Tất cả = chia mục theo nhóm), lọc theo ô tìm. */
  private renderPaletteGrid(grid: HTMLElement, pv: HTMLElement): void {
    this.resetPalettePreviews();
    grid.empty();
    const hits = this.paletteHits();
    let any = false;
    for (const [k, label, icon] of WIDGET_GROUPS) {
      if (this.paletteCat !== "all" && this.paletteCat !== k) continue;
      const defs = hits.filter((d) => widgetGroup(d) === k);
      if (!defs.length) continue;
      any = true;
      const h = grid.createDiv({ cls: "pd-wp-sec" });
      setIcon(h.createSpan(), icon);
      h.createSpan({ text: label });
      const rows = grid.createDiv({ cls: "pd-wp-grid" });
      defs.forEach((def) => this.renderPaletteCard(rows, def, pv));
    }
    if (!any) grid.createDiv({ cls: "pd-wp-empty", text: `Không có widget nào khớp “${this.paletteQuery}”.` });
  }

  private renderPaletteCard(grid: HTMLElement, def: WidgetDef, pv: HTMLElement): void {
    const card = grid.createEl("button", { cls: "pd-wp-card" });
    setIcon(card.createSpan({ cls: "pd-wp-ic" }), def.icon);
    const t = card.createSpan({ cls: "pd-wp-t" });
    t.createSpan({ cls: "pd-wp-nm", text: def.title });
    if (def.desc) t.createSpan({ cls: "pd-wp-desc", text: def.desc });
    const badges = integrationBadges(def.integrates, (id) => pluginState(this.app, id));
    if (needsSource(def) || badges.length) {
      const row = t.createSpan({ cls: "pd-wp-badges" });
      if (needsSource(def)) {
        const b = row.createSpan({ cls: "pd-wp-badge" });
        setIcon(b.createSpan(), "plug");
        b.appendText("Cần nguồn dữ liệu");
      }
      badges.forEach((b) => row.createSpan({ cls: "pd-wp-badge" + (b.warn ? " is-warn" : ""), text: b.text }));
    }
    card.onclick = () => void this.addWidget(def.type);
    let timer = 0;
    card.onmouseenter = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => this.showPalettePreview(card, def, pv), 180);
    };
    card.onmouseleave = () => { window.clearTimeout(timer); pv.removeClass("is-on"); };
  }

  /** Khung nổi cạnh widget đang rê: vẽ widget thật thu nhỏ + cỡ mặc định. */
  private showPalettePreview(card: HTMLElement, def: WidgetDef, pv: HTMLElement): void {
    this.resetPalettePreviews();
    pv.empty();
    const cap = pv.createDiv({ cls: "pd-wp-pv-cap" });
    cap.createSpan({ text: "Xem trước · dữ liệu mẫu" });
    cap.createSpan({ text: `cỡ mặc định ${def.defaultSize.w} × ${def.defaultSize.h}` });
    const prev = pv.createDiv({ cls: "pd-wp-prev" });
    const r = card.getBoundingClientRect();
    const host = pv.parentElement!.getBoundingClientRect();
    const w = 320;
    const right = r.right + 12 + w < host.right;
    pv.style.left = `${(right ? r.right + 12 : r.left - w - 12) - host.left}px`;
    pv.style.top = `${Math.max(12, Math.min(host.height - 260, r.top - host.top - 20))}px`;
    pv.addClass("is-on");
    this.queuePaletteLivePreview(prev, def);
  }

  /** Vẽ widget THẬT (cấu hình mặc định) thu nhỏ khi thẻ cuộn tới. Không store/data/filter →
   *  preview không ghi được gì; widget dữ liệu hiện trạng thái trống. Lỗi → hình gợi ý cũ. */
  private queuePaletteLivePreview(prev: HTMLElement, def: WidgetDef): void {
    if (!this.paletteCmp) {
      this.paletteCmp = new Component();
      this.paletteCmp.load();
    }
    if (PREVIEW_MINI_ONLY.has(def.type)) {
      this.renderPaletteMiniPreview(prev, def.type);
      return;
    }
    const cmp = this.paletteCmp;
    const draw = () => {
      prev.addClass("is-live");
      const fw = Math.min(def.defaultSize.w * 90, 400); // widget ngang 12 cột vẽ ở 400px cho rõ, widget tự co
      const fh = def.defaultSize.h * GRID_CELL_HEIGHT;
      const scale = Math.min(prev.clientWidth / fw, prev.clientHeight / fh);
      const frame = prev.createDiv({ cls: "pd-wp-live pd-widget" });
      frame.style.width = `${fw}px`;
      frame.style.height = `${fh}px`;
      frame.style.transform = `scale(${scale})`;
      const body = frame.createDiv({ cls: "pd-widget-body" });
      try {
        const inst: WidgetInstance = { id: `preview-${def.type}`, type: def.type, x: 0, y: 0, w: def.defaultSize.w, h: def.defaultSize.h, config: { ...(PREVIEW_CONFIG[def.type] ?? {}) } };
        const cleanup = def.render(body, inst, { app: this.app, editMode: false, component: cmp });
        if (cleanup) cmp.register(cleanup);
      } catch {
        frame.remove();
        prev.removeClass("is-live");
        this.renderPaletteMiniPreview(prev, def.type);
      }
    };
    if (!this.paletteIo) {
      this.paletteIo = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          this.paletteIo?.unobserve(e.target);
          (e.target as HTMLElement & { pdDraw?: () => void }).pdDraw?.();
        }
      });
    }
    (prev as HTMLElement & { pdDraw?: () => void }).pdDraw = draw;
    this.paletteIo.observe(prev);
  }

  /** Mini-preview mộc — vài div/span tĩnh gợi hình widget, KHÔNG render widget thật (nặng). */
  private renderPaletteMiniPreview(el: HTMLElement, type: string): void {
    const kind = PALETTE_PREVIEW_KIND[type] || "block";
    if (kind === "num") {
      el.createDiv({ cls: "pd-wp-prev-num", text: "123" });
    } else if (kind === "spark") {
      const s = el.createDiv({ cls: "pd-wp-prev-spark" });
      [40, 60, 50, 75, 65, 90].forEach((h) => s.createEl("i", { attr: { style: `height:${h}%` } }));
    } else if (kind === "donut") {
      el.createDiv({ cls: "pd-wp-prev-donut" });
    } else if (kind === "cal") {
      const g = el.createDiv({ cls: "pd-wp-prev-cal" });
      for (let i = 0; i < 14; i++) g.createSpan({ cls: "pd-wp-prev-caldot" + (i % 4 === 0 ? " on" : "") });
    } else if (kind === "lines") {
      const w = el.createDiv({ cls: "pd-wp-prev-lines" });
      for (let i = 0; i < 3; i++) w.createDiv({ cls: "pd-wp-prev-line" });
    } else {
      el.createDiv({ cls: "pd-wp-prev-block" });
    }
  }

  /** Modal sẵn có để thêm widget collection/kpi từ 1 saved view — lối vào phụ trong palette. */
  private openSavedViewPicker(): void {
    new AddWidgetModal(
      this.app,
      this.registry,
      (type) => void this.addWidget(type),
      (viewId) => void this.addCollectionWidgetFromSavedView(viewId),
      (viewId) => void this.addKpiWidgetFromSavedView(viewId),
      this.store.getViews(),
      this.store.getCollections()
    ).open();
  }

  private async addCollectionWidgetFromSavedView(viewId: string): Promise<void> {
    const active = this.store.getActive();
    const view = this.store.getView(viewId);
    if (!active || !view) return;
    const collection = this.store.getCollection(view.collectionId);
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
    await this.store.addWidget(active.id, inst);
    new Notice(`Đã thêm widget từ view: ${collection?.name || "Entity"} / ${view.name}`);
    this.addWidgetEl(inst);
    await this.saveLayout();
  }

  private async addKpiWidgetFromSavedView(viewId: string): Promise<void> {
    const active = this.store.getActive();
    const view = this.store.getView(viewId);
    if (!active || !view) return;
    const collection = this.store.getCollection(view.collectionId);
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
    await this.store.addWidget(active.id, inst);
    new Notice(`Đã thêm KPI từ view: ${collection?.name || "Entity"} / ${view.name}`);
    this.addWidgetEl(inst);
    await this.saveLayout();
  }

  /** Wizard 3 bước (S1.4) → tạo Collection từ nguồn đã chọn. */
  private openSourceWizard(): void {
    new SourceWizardModal(this.app, this.data, async (source, name) => {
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
        await this.store.addCollection(def);
        new Notice(`Đã kết nối nguồn: ${name}`);
      } catch (err) {
        new Notice(`Không tạo được nguồn: ${err instanceof Error ? err.message : String(err)}`);
      }
    }).open();
  }

  private openAddEntity(): void {
    new AddEntityModal(this.app, async (def) => {
      await this.store.addCollection(def);
      new Notice(`Đã tạo entity: ${def.name}`);
    }).open();
  }

  private openAddView(): void {
    // S17.6 (AD-12 R4, AC7) — openAddView() luôn tạo widget "collection" (xem onSave dưới) → lọc
    // Entity theo đúng `families` widget "collection" khai (chưa khai gì thì hiện tất cả, AC8).
    new AddViewModal(this.app, this.store.getCollections(), async (def) => {
      const active = this.store.getActive();
      if (!active) return;
      await this.store.addView({ ...def, dashboardId: active.id });
      const collection = this.store.getCollection(def.collectionId);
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
      await this.store.addWidget(active.id, inst);
      new Notice(`Đã tạo view: ${collection?.name || "Entity"} / ${def.name}`);
      this.renderAll();
    }, this.registry.get("collection")?.data?.families).open();
  }

  private openAppearance(): void {
    const active = this.store.getActive();
    if (!active) return;
    new DashboardAppearanceModal(this.app, active, active.theme, active.cover, async (patch) => {
      await this.store.updateDashboardMeta(active.id, patch);
      if (patch.role === "viewer" && this.editMode) this.editMode = false;
      this.renderAll();
    }).open();
  }

  private openDashboardManager(): void {
    new DashboardManagerModal(
      this.app,
      this.store.getAll(),
      (id, name) => this.store.renameDashboard(id, name),
      (id, name) => this.store.duplicateDashboard(id, name),
      (id) => this.store.removeDashboard(id),
      () => this.renderAll()
    ).open();
  }

  private openDataManager(): void {
    new DataManagerModal(
      this.app,
      this.store.getCollections(),
      this.store.getViews(),
      (id, name) => this.store.renameCollection(id, name),
      (id) => removeEntityWithUndo(this.store, id, () => this.renderAll()),
      (id, name) => this.store.renameView(id, name),
      (id) => this.store.removeView(id),
      () => this.renderAll(),
      this.data,
      (id, schema) => this.store.updateCollectionSchema(id, schema),
      (id, snapshot) => this.store.updatePublishedSnapshot(id, snapshot),
      (id, patch) => this.store.updateViewConfig(id, patch)
    ).open();
  }

  /** S30b — "Dữ liệu của dashboard này…": GIỐNG HỆT openDataManager() nhưng truyền thêm `scope`
   * để modal TỰ lọc theo owned∪used∪shared (View) / usage (Entity) — mặc định chỉ dashboard này,
   * có toggle "Xem tất cả". Trước đây (S29) pre-filter cứng theo usage NGAY TẠI ĐÂY nên View mới
   * tạo cho dashboard nhưng chưa đặt widget (usage=0) bị ẩn oan; giờ truyền FULL list, lọc dời
   * vào trong modal (config-modal.ts DataManagerModal.effectiveCollections/effectiveViews). */
  private openDataManagerScoped(): void {
    const active = this.store.getActive();
    if (!active) return;
    const allViews = this.store.getViews();
    new DataManagerModal(
      this.app,
      this.store.getCollections(),
      allViews,
      (id, name) => this.store.renameCollection(id, name),
      (id) => removeEntityWithUndo(this.store, id, () => this.renderAll()),
      (id, name) => this.store.renameView(id, name),
      (id) => this.store.removeView(id),
      () => this.renderAll(),
      this.data,
      (id, schema) => this.store.updateCollectionSchema(id, schema),
      (id, snapshot) => this.store.updatePublishedSnapshot(id, snapshot),
      (id, patch) => this.store.updateViewConfig(id, patch),
      active.name,
      {
        dashboardId: active.id,
        usedViewIds: viewIdsUsedByDashboard(active),
        usedCollectionIds: dashboardEntityIds(active, this.store.getRelations(), allViews),
        openWidget: (w) => this.openConfig(w),
      }
    ).open();
  }

  private openSaveTemplate(): void {
    const active = this.store.getActive();
    if (!active) return;
    new SaveTemplateModal(this.app, active.name, async (name, desc) => {
      const saved = await this.store.saveActiveAsTemplate(name, desc);
      if (saved) new Notice(`Đã lưu template: ${saved.name}`);
    }).open();
  }

  private openImportDashboard(): void {
    new ImportDashboardModal(this.app, async (dashboard) => {
      const imported = await this.store.importDashboard(dashboard);
      new Notice(`Đã import dashboard: ${imported.name}`);
      this.renderAll();
    }).open();
  }

  private async exportActiveDashboard(): Promise<void> {
    const exported = this.store.exportActiveDashboard();
    if (!exported) return;
    const text = JSON.stringify(exported, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      new Notice("Đã copy dashboard JSON vào clipboard");
    } catch {
      const file = `Pie Dashboard - ${exported.name.replace(/[\\/:*?"<>|]/g, "-")}.json`;
      await this.app.vault.adapter.write(file, text);
      new Notice(`Không copy được clipboard; đã lưu ${file}`);
    }
  }

  private openImportTemplate(): void {
    new ImportTemplateModal(this.app, async (template) => {
      await this.store.importTemplate(template);
      new Notice(`Đã import template: ${template.name}`);
      this.renderAll();
    }).open();
  }

  private async exportActiveTemplate(): Promise<void> {
    const exported = this.store.exportActiveDashboardBundle();
    if (!exported) return;
    const text = JSON.stringify(exported, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      new Notice("Đã copy template JSON vào clipboard");
    } catch {
      const file = `Pie Dashboard Template - ${exported.name.replace(/[\\/:*?"<>|]/g, "-")}.json`;
      await this.app.vault.adapter.write(file, text);
      new Notice(`Không copy được clipboard; đã lưu ${file}`);
    }
  }

  /** Config của widget KHÁC trên dashboard đang có nguồn — dùng làm nguồn gợi ý dự phòng. */
  private siblingSourceConfig(selfId: string): Record<string, unknown> | undefined {
    const w = this.store
      .getActive()
      ?.widgets.find((x) => x.id !== selfId && hasBinding(x.config));
    return w?.config;
  }

  private openConfig(inst: WidgetInstance): void {
    if (!inst) return; // gọi với widget không tồn tại → bỏ qua thay vì ném giữa chừng
    // Đọc TƯƠI từ store theo id. Nút Sửa giữ `inst` trong closure từ lúc render; mỗi lần lưu,
    // store tạo widget object MỚI (immutable) nên closure thành cũ. Dùng thẳng closure inst thì
    // mở lại luôn thấy config CŨ — title vừa lưu "biến mất", lưu bao nhiêu lần cũng vô nghĩa
    // (Nguyên gặp 2026-07-23). Luôn lấy bản hiện tại theo id.
    const fresh = this.store.getActive()?.widgets.find((w) => w.id === inst.id) ?? inst;
    const def = this.registry.get(fresh.type);
    if (!def) return;
    new WidgetConfigModal(this.app, def, fresh.config, async (cfg, type) => {
      const active = this.store.getActive();
      if (!active) return;
      // S10.4: type đổi so với type hiện tại → cập nhật kèm; giữ nguyên nếu không đổi.
      await this.store.updateWidgetConfig(active.id, fresh.id, cfg, type !== fresh.type ? type : undefined);
      this.rerenderWidget(fresh.id);
      // Widget control chưa nối nguồn riêng → mượn nguồn của widget khác trên cùng dashboard
      // để ô chọn field gợi ý đúng cột (vd cột ngày của NocoDB), khỏi bắt nối nguồn lần nữa.
    }, this.data, this.registry, this.siblingSourceConfig(fresh.id), this.store, () => {
      const item = this.gridEl?.querySelector<HTMLElement>(`.grid-stack-item[gs-id="${fresh.id}"]`);
      if (item) void this.deleteWidget(fresh.id, item);
    }, this.widgetPixelSize(fresh.id)).open(); // S16.3: store để wizard tạo-hoặc-tìm-lại Entity (AC1/AC3)
  }

  /** Cỡ px của thẻ đang hiện trên lưới (để xem trước trong cửa sổ cài đặt đúng tỷ lệ thật). */
  private widgetPixelSize(id: string): { w: number; h: number } | undefined {
    const r = this.gridEl?.querySelector<HTMLElement>(`.grid-stack-item[gs-id="${id}"] > .grid-stack-item-content`)?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? { w: r.width, h: r.height } : undefined;
  }

  private async addWidget(type: string): Promise<void> {
    const def = this.registry.get(type);
    const active = this.store.getActive();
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
    await this.store.addWidget(active.id, inst);
    this.addWidgetEl(inst);
    await this.saveLayout();
    // Widget mới nằm cuối board → cuộn tới để thấy ngay.
    this.gridEl?.querySelector(`[gs-id="${inst.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  private addWidgetEl(inst: WidgetInstance): void {
    if (!this.grid || !this.gridEl) return;
    const item = this.gridEl.createDiv({ cls: "grid-stack-item" });
    item.setAttribute("gs-id", inst.id);
    item.setAttribute("gs-x", String(inst.x));
    item.setAttribute("gs-y", String(inst.y));
    item.setAttribute("gs-w", String(inst.w));
    item.setAttribute("gs-h", String(inst.h));

    const def = this.relationGuard(this.registry.get(inst.type), inst);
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
    if (this.editMode) {
      const edit = content.createDiv({ cls: "pd-widget-edit", attr: { "aria-label": "Sửa widget" } });
      setIcon(edit, "settings-2");
      edit.onclick = (e) => {
        e.stopPropagation();
        this.openConfig(inst);
      };
      const del = content.createDiv({ cls: "pd-widget-del", attr: { "aria-label": "Xoá widget" } });
      setIcon(del, "x");
      del.onclick = async (e) => {
        e.stopPropagation();
        await this.deleteWidget(inst.id, item);
      };
    }
    const renderCmp = this.renderCmp;
    if (def && renderCmp) {
      const cleanup = renderSafely(inst.type, body, () => def.render(body, inst, {
        app: this.app,
        editMode: this.editMode,
        component: renderCmp,
        data: this.dashData,
        store: this.store,
        requestRerender: () => this.rerenderWidget(inst.id),
        updateConfig: (patch) => this.patchWidgetConfig(inst.id, patch),
        globalFilters: this.filtersFor(inst.id),
        filtersForEntity: (id) => clausesFor(this.filters.entries(), this.entityOfWidget, id, this.store.getRelations(), this.relationFilters),
        labelSlot: (label) => this.labelSlot(label),
        compareDefault: this.tempCompare ?? this.store.getActive()?.compare,
        copyStateLink: () => void this.copyStateLink(),
        dispatchFilter: (clause) => this.dispatchFilter(clause, inst.id),
        setFilterGroup: (ownerId, clauses) => this.setFilterGroup(ownerId, clauses),
        params: this.currentParams(),
        setParam: (name, value) => this.setParam(name, value),
        resetInteractions: () => this.resetInteractions(inst.id),
        tempZoom: this.tempZooms.get(inst.id),
        setTempZoom: (zoom) => this.setTempZoom(inst.id, zoom),
        tempSort: this.tempSorts.get(inst.id),
        setTempSort: (sort) => this.setTempSort(inst.id, sort),
        tempDrill: this.tempDrills.get(inst.id),
        setTempDrill: (level) => this.setTempDrill(inst.id, level),
        tempMetrics: this.tempMetrics.get(inst.id),
        setTempMetrics: (t) => this.setTempMetrics(inst.id, t),
        openAppliedFilters: () => this.openAppliedFilters(inst.id),
        removeFilter: (clause) => this.removeFilter(clause),
        openConfig: () => this.openConfig(inst),
        widgetId: inst.id,
        ownFilters: this.filters.own(inst.id),
        shouldAutoApplyFilter: this.filters.shouldAutoApply(inst.id),
      }));
      if (cleanup) this.widgetCleanups.set(inst.id, cleanup);
      this.decorateTitle(body, inst);
      this.paintCrossRow(body, inst);
      this.paintRowsNote(body, inst);
    } else {
      body.setText(`? widget "${inst.type}"`);
    }
    // E5e — widget "content-driven" (list/task-table/pomodoro/quote...) co cao theo nội dung thật
    // thay vì luôn full h×GRID_CELL_HEIGHT cứng. minH=2 chặn co rúm khi rỗng, trừ heading (default h=1
    // đã tối giản sẵn — ép minH=2 sẽ làm nó cao gấp đôi vô lý).
    // QUAN TRỌNG: gridstack makeWidget(el, options) — nếu options truyền vào là truthy, nó BỎ QUA hẳn
    // việc đọc gs-x/gs-y/gs-w/gs-h/gs-id đã set ở trên (node = node || this._readAttr(el) trong
    // gridstack.js), rồi _writeAttr() còn XOÁ gs-id khỏi DOM vì node.id=undefined → widget "mất tích"
    // thành id="undefined" type="placeholder" ở saveLayout() lần kế. Phải tự mang đủ id/x/y/w/h vào
    // options để không bao giờ rơi vào nhánh đọc lại DOM.
    // `hug: false` → thẻ giãn kín ô như template (bố cục xếp hàng đều); mặc định theo Kiểu widget.
    const hugOff = inst.config?.hug === false || inst.config?.hug === "false";
    const hug = hugOff ? false : typeof def?.hugContent === "function" ? def.hugContent(inst.config ?? {}) : def?.hugContent;
    this.grid.makeWidget(item, {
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
      this.hugObservers.get(inst.id)?.disconnect();
      let frame = 0;
      const ro = new ResizeObserver(() => {
        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(() => {
          if (item.isConnected) GridStack.resizeToContentCB?.(item);
        });
      });
      ro.observe(body);
      this.hugObservers.set(inst.id, ro);
    }
  }

  private async deleteWidget(widgetId: string, el: HTMLElement): Promise<void> {
    const active = this.store.getActive();
    if (!active || !this.grid) return;
    await this.flushLayoutSave(); // bố cục vừa kéo vào store trước, để bản chụp Undo của lần xoá đúng chỗ
    const c = this.widgetCleanups.get(widgetId);
    if (c) {
      c();
      this.widgetCleanups.delete(widgetId);
    }
    this.hugObservers.get(widgetId)?.disconnect();
    this.hugObservers.delete(widgetId);
    this.grid.removeWidget(el, true);
    await this.store.removeWidget(active.id, widgetId);
  }

  /** #67 — ghi ngay bố cục đang chờ debounce (phần đồng bộ của saveLayout đã cập nhật store). */
  private async flushLayoutSave(): Promise<void> {
    if (this.saveTimer === null) return;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    await this.saveLayout();
  }

  /** #67 — chụp bước Undo trước khi kéo/đổi cỡ; xả bản lưu lần kéo trước để hai lần kéo không gộp làm một. */
  private checkpointLayout(): void {
    const active = this.store.getActive();
    if (!active) return;
    void this.flushLayoutSave();
    this.store.checkpointWidgets(active.id);
  }

  /** #67 — Undo/redo một bước sửa dashboard rồi vẽ lại. */
  private async runHistory(action: "undo" | "redo"): Promise<void> {
    if (!this.editMode) return;
    const active = this.store.getActive();
    if (!active) return;
    try {
      // Lượt lưu bố cục còn chờ mà chạy SAU undo sẽ ghi lại vị trí cũ đè kết quả → xả trước.
      await this.flushLayoutSave();
      const moved = action === "undo" ? await this.store.undoWidgets(active.id) : await this.store.redoWidgets(active.id);
      if (moved) this.renderAll();
      else new Notice(action === "undo" ? "Không còn bước nào để hoàn tác" : "Không còn bước nào để làm lại");
    } catch (err) {
      console.error("[PieDashboard] hoàn tác/làm lại lỗi", err);
      new Notice("Không hoàn tác được, xem console");
    }
  }

  /** Đọc layout hiện tại từ gridstack → merge config cũ theo id → lưu store. */
  /** Debounce ghi layout — GridStack bắn 'change' liên tục khi kéo. */
  private scheduleSave(): void {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.saveLayout();
    }, 400);
  }

  /** Tiêu đề/icon người dùng đặt đè lên mặc định; ở chế độ Sửa thì gõ tiêu đề + đổi icon tại chỗ. */
  /** #58 — dòng "Bị lọc: … · cùng Entity" / "Không bị lọc · khác Entity" dưới tiêu đề Widget có Bind. */
  private paintCrossRow(body: HTMLElement, inst: WidgetInstance): void {
    const entity = this.entityOfWidget(inst.id);
    const impact = entity && crossImpact(this.filters.entries(), this.entityOfWidget, entity, this.store.getRelations());
    if (!impact) return;
    const stop = paintCrossRow(body, impact, this.fieldLabel(entity));
    const prev = this.widgetCleanups.get(inst.id);
    this.widgetCleanups.set(inst.id, () => {
      stop();
      prev?.();
    });
  }

  /** #77 — service cho widget của Dashboard này: remote chỉ tải các cột Dashboard dùng (tính lại mỗi lần nạp, config đổi là cột đổi). */
  private dashDataCache?: CollectionService;
  private get dashData(): CollectionService {
    return (this.dashDataCache ??= this.data.forDashboard(
      (source) => this.columnRefsFor(source),
      () => this.dashDateRange(),
      (source, published) => this.rollupPlanFor(source, published),
      (source) => this.store.getCollections().find((c) => JSON.stringify(c.source) === JSON.stringify(source))?.name
    ));
  }
  /** #80 — kế hoạch bảng tổng hợp của nguồn trên Dashboard này (chỉ dùng khi công tắc của nguồn bật). */
  private rollupPlanFor(source: DataSourceDef, published: PartialEntitySchema | null): RollupPlan | undefined {
    return dashboardRollupPlan(source, published, {
      dashboard: this.store.getActive() ?? undefined,
      collections: this.store.getCollections(),
      views: this.store.getViews(),
      relations: this.store.getRelations(),
      kindOf: (type) => this.widgetColumnKind(type),
      specOf: (w) => {
        const def = this.registry.get(w.type);
        return def && "chart" in def ? chartSpecOf(w.config ?? {}, (def as { chart: ChartDef<unknown> }).chart.defaultSpec) : undefined;
      },
    });
  }
  private widgetColumnKind(type: string): WidgetColumnKind {
    const def = this.registry.get(type);
    return def && "chart" in def ? "aggregate" : type === "collection" ? "records" : undefined;
  }
  /** #79 — khoảng ngày bộ lọc của Dashboard (cặp gte/lte của control ngày); nguồn API JSON bật Tham số ngày gửi nó lên API. */
  private dashDateRange(): { from: string; to: string } | undefined {
    const range = this.globalFilters.filter((c) => c.range);
    const from = range.find((c) => c.op === "gte")?.value;
    const to = range.find((c) => c.op === "lte")?.value;
    return typeof from === "string" && typeof to === "string" ? { from, to } : undefined;
  }
  private columnRefsFor(source: DataSourceDef): ColumnRefs | undefined {
    return dashboardColumnRefs(source, {
      dashboard: this.store.getActive() ?? undefined,
      collections: this.store.getCollections(),
      views: this.store.getViews(),
      relations: this.store.getRelations(),
      // Biểu đồ/KPI theo hợp đồng chart chỉ đọc cột dataSpec nêu tên; Bộ sưu tập chỉ khi khai cột; kiểu khác → mọi cột.
      kindOf: (type) => this.widgetColumnKind(type),
    });
  }

  /** #77 — nguồn trả ít dòng hơn tổng → ghi chú "Đang dùng N/M dòng" cuối thẻ; không bao giờ cắt mà không báo. */
  private paintRowsNote(body: HTMLElement, inst: WidgetInstance): void {
    const entity = this.store.getCollection(this.entityOfWidget(inst.id));
    if (!entity) return;
    let stop: (() => void) | undefined;
    let gone = false;
    Promise.all([this.dashData.truncation(entity.source), this.dashData.rollupInfo(entity.source)])
      .then(([t, rollup]) => {
        if (gone) return;
        if (t) stop = renderRowsNote(body, t, () => void this.clearEntityLimit(entity.id));
        // #80 — widget tính từ bảng tổng hợp: ghi chú + gợi ý tạo bảng tổng hợp ở nguồn (Q7, lời khuyên phụ).
        else if (rollup) stop = renderRollupNote(body, rollup, () => new LargeDataHelpModal(this.app).open());
      })
      .catch(() => undefined); // lỗi nạp do chính widget báo (renderWidgetError)
    const prev = this.widgetCleanups.get(inst.id);
    this.widgetCleanups.set(inst.id, () => {
      gone = true;
      stop?.();
      prev?.();
    });
  }

  /** #81 — hai nút của khối "Entity quá lớn để tải về" (widget-error.ts phát sự kiện, không giữ app/store). */
  private listenLargeData(): void {
    const el = this.contentEl;
    const help = (): void => new LargeDataHelpModal(this.app).open();
    const change = (e: Event): void => {
      const id = (e.target as HTMLElement | null)?.closest(".grid-stack-item")?.getAttribute("gs-id");
      const inst = id ? this.store.getActive()?.widgets.find((w) => w.id === id) : undefined;
      if (inst) this.openConfig(inst); // mục Nguồn dữ liệu nằm đầu hộp cài đặt widget
    };
    el.addEventListener(LARGE_DATA_HELP_EVENT, help);
    el.addEventListener(CHANGE_ENTITY_EVENT, change);
    this.register(() => {
      el.removeEventListener(LARGE_DATA_HELP_EVENT, help);
      el.removeEventListener(CHANGE_ENTITY_EVENT, change);
    });
  }

  /** "Bỏ giới hạn" — xoá `limit` khỏi nguồn của Entity rồi vẽ lại (nguồn đổi → tải lại đủ dòng). */
  private async clearEntityLimit(entityId: string): Promise<void> {
    const c = this.store.getCollection(entityId);
    if (!c) return;
    const { limit: _limit, ...source } = c.source;
    await this.store.addCollection({ ...c, source: source });
    this.renderAll();
  }

  /** Nhãn Field của một Entity (khoá → nhãn schema). */
  private fieldLabel(entity: string | undefined): (key: string) => string {
    const fields = effectiveFields(this.data, entity ? this.store.getCollection(entity) : undefined);
    return (k) => {
      const ref = splitRelRef(k);
      if (ref) return `${this.store.getCollection(ref.entity)?.name ?? ref.entity} › ${this.fieldLabel(ref.entity)(ref.field)}`;
      return fields.find((f) => f.key === k)?.label || (k === "title" ? "Tên note" : k);
    };
  }

  /** #58 — nút "N bộ lọc chéo · … | Xem tác động" góc phải dashboard; bấm mới mở bảng Tác động lên. */
  private renderCrossPill(body: HTMLElement): void {
    const cross = this.filters.entries().filter((e) => e.kind === "cross");
    if (!cross.length) {
      this.crossPanelOpen = false;
      return;
    }
    const widgets = (this.store.getActive()?.widgets ?? []).filter((w) => this.entityOfWidget(w.id));
    const titleOf = (w: WidgetInstance | undefined) =>
      (w && ((typeof w.config.title === "string" && w.config.title.trim()) || this.registry.get(w.type)?.title || w.type)) || "Widget đã gỡ";
    const iconOf = (w: WidgetInstance | undefined) => (w && this.registry.get(w.type)?.icon) || "filter";
    if (!this.crossPanelOpen) {
      const pill = body.createEl("button", { cls: "pd-cf-pill" });
      setIcon(pill.createSpan({ cls: "pd-cf-pill-ic" }), "filter");
      pill.createSpan({ text: `${cross.length} bộ lọc chéo · ${cross.map((e) => `${(e.clause.value ?? "") as string}`).join(", ")}` });
      pill.createSpan({ cls: "pd-cf-pill-act", text: "Xem tác động" });
      pill.onclick = () => {
        this.crossPanelOpen = true;
        this.renderAll();
      };
      return;
    }
    const all = this.store.getActive()?.widgets ?? [];
    renderCrossImpactPanel(body, {
      sources: cross.map((e) => {
        const w = all.find((x) => x.id === e.owner);
        return { icon: iconOf(w), title: titleOf(w), text: `${this.fieldLabel(this.entityOfWidget(e.owner))(e.clause.property)} là ${(e.clause.value ?? "") as string}`, clause: e.clause };
      }),
      targets: widgets.map((w) => {
        const im = crossImpact(cross, this.entityOfWidget, this.entityOfWidget(w.id), this.store.getRelations())!;
        return { title: titleOf(w), on: im.on, text: `${im.on ? "bị lọc" : "không bị lọc"} · ${im.why}` };
      }),
      onRemove: (clause) => this.removeFilter(clause),
      onClose: () => {
        this.crossPanelOpen = false;
        this.renderAll();
      },
    });
  }

  private decorateTitle(body: HTMLElement, inst: WidgetInstance): void {
    const selfTitled = hasActiveField(this.registry.get(inst.type), (inst.config ?? {}), "title");
    decorateWidgetTitle(body, (inst.config ?? {}), this.editMode, (patch) => this.patchWidgetConfig(inst.id, patch), selfTitled);
  }

  /** Widget tự cập nhật config (persist + rerender chính nó). */
  private patchWidgetConfig(id: string, patch: Record<string, unknown>): void {
    const active = this.store.getActive();
    if (!active) return;
    const cur = active.widgets.find((w) => w.id === id);
    void this.store
      .updateWidgetConfig(active.id, id, { ...(cur?.config || {}), ...patch })
      .then(() => this.rerenderWidget(id));
  }

  /** Render lại 1 widget tại chỗ (không rebuild cả dashboard). */
  private rerenderWidget(id: string): void {
    const active = this.store.getActive();
    if (!active || !this.gridEl || !this.renderCmp) return;
    const inst = active.widgets.find((w) => w.id === id);
    const item = this.gridEl.querySelector<HTMLElement>(`.grid-stack-item[gs-id="${id}"]`);
    const body = item?.querySelector<HTMLElement>(".pd-widget-body");
    if (!inst || !body) {
      this.renderAll();
      return;
    }
    // Đang gõ trong widget (ô tìm, ô nhập) → hoãn tới khi rời ô, không xoá mất chữ đang gõ.
    if (isTypingIn(body)) {
      deferUntilBlur(body, () => this.rerenderWidget(id));
      return;
    }
    const prev = this.widgetCleanups.get(id);
    if (prev) {
      prev();
      this.widgetCleanups.delete(id);
    }
    body.empty();
    // Lớp đánh dấu nội dung (thay :has) do lần vẽ trước gắn lên thân thẻ — vẽ lại thì gắn lại nếu còn.
    body.removeClass("pd-cover-host", "pd-has-tb", "pd-has-sample");
    const def = this.relationGuard(this.registry.get(inst.type), inst);
    if (def) {
      const cleanup = renderSafely(inst.type, body, () => def.render(body, inst, {
        app: this.app,
        editMode: this.editMode,
        component: this.renderCmp!,
        data: this.dashData,
        store: this.store,
        requestRerender: () => this.rerenderWidget(id),
        updateConfig: (patch) => this.patchWidgetConfig(id, patch),
        globalFilters: this.filtersFor(inst.id),
        filtersForEntity: (id) => clausesFor(this.filters.entries(), this.entityOfWidget, id, this.store.getRelations(), this.relationFilters),
        labelSlot: (label) => this.labelSlot(label),
        compareDefault: this.tempCompare ?? this.store.getActive()?.compare,
        copyStateLink: () => void this.copyStateLink(),
        dispatchFilter: (clause) => this.dispatchFilter(clause, id),
        setFilterGroup: (ownerId, clauses) => this.setFilterGroup(ownerId, clauses),
        params: this.currentParams(),
        setParam: (name, value) => this.setParam(name, value),
        resetInteractions: () => this.resetInteractions(id),
        tempZoom: this.tempZooms.get(id),
        setTempZoom: (zoom) => this.setTempZoom(id, zoom),
        tempSort: this.tempSorts.get(id),
        setTempSort: (sort) => this.setTempSort(id, sort),
        tempDrill: this.tempDrills.get(id),
        setTempDrill: (level) => this.setTempDrill(id, level),
        tempMetrics: this.tempMetrics.get(id),
        setTempMetrics: (t) => this.setTempMetrics(id, t),
        openAppliedFilters: () => this.openAppliedFilters(id),
        removeFilter: (clause) => this.removeFilter(clause),
        openConfig: () => this.openConfig(inst),
        widgetId: id,
        ownFilters: this.filters.own(id),
        shouldAutoApplyFilter: this.filters.shouldAutoApply(id),
      }));
      if (cleanup) this.widgetCleanups.set(id, cleanup);
      this.decorateTitle(body, inst);
      this.paintCrossRow(body, inst);
      this.paintRowsNote(body, inst);
    } else {
      body.setText(`? widget "${inst.type}"`);
    }
  }

  private async saveLayout(): Promise<void> {
    const active = this.store.getActive();
    if (!active || !this.grid || this.layoutMode !== "full") return;
    const nodes = this.grid.save(false) as Array<{
      id?: string | number;
      x?: number;
      y?: number;
      w?: number;
      h?: number;
    }>;
    // Lưới đang vẽ dashboard khác dashboard active (đổi active mà chưa vẽ lại) → ghi bố cục của nó đè
    // lên dashboard kia, mọi widget thành placeholder rỗng. Không khớp trọn bộ id thì không ghi gì.
    if (active.id !== this.lastDashboardId) return;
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
        config: this.unhugged.has(prev.id) ? { ...prev.config, hug: false } : prev.config,
      };
    });
    await this.store.saveWidgets(active.id, widgets);
  }
}
