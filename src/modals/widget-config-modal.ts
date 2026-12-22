// MS — modal Sửa cấu hình 1 widget (nợ #2b: ~2000 dòng, xem allowlist verify-modal-split).
import { renderDrillSetting } from "./drill-setting";
import { renderDisplaySetting } from "./display-setting";
import { renderMetricOptionsSetting } from "./metric-options-setting";
import { renderDateRangeSetting } from "./date-range-setting";
import { renderCompareSetting } from "./compare-setting"; import { renderRunningCalc } from "./running-calc-setting";
import { optionLabel } from "../option-labels";
import { CARD_STYLE_FIELDS, sourceFilterField } from "../widgets/card-override";
import { App, Menu, Notice, Setting, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { hasBinding, WidgetDef, WidgetField, WidgetRegistry } from "../registry";
import { SavedViewDef } from "../types";
import type { DashboardStore } from "../store";
import { CollectionViewType, DataSpec, DateGranularity, MEASURE_AGGS, MeasureAgg } from "../data/source-types";
import { PropType, suggestKeys } from "../data/field-types";
import { checkUnitCompatible } from "../data/entity-schema";
import { effectiveFields, effectiveSchemasFor } from "../data/effective-schema";
import { bindEntityToConfig, resolveFieldTypesSource } from "../data/source-binding";
import { slotRoleOf, type FieldMeta } from "../widgets/prop-roles";
import { coerceTextareaValue, displayFieldValue, parseCommaList, propertyDropdownOptions, stringifyCommaList, suggestForSlot } from "../config-fields";
import { fieldHint, fieldShell, selectInput, textareaInput, textInput, toggleField } from "../config-field-kit";
import { addMeasure, iconFor, panelModel, removeMeasure, setBreakdown, setColumn, setDateRange, setDimension, setShowEmpty, setMeasure, setSort } from "../data/data-panel";
import { deriveDataSpec } from "../store";
import { CollectionService } from "../data/collection-service";
import { SourceWizardModal } from "../source-wizard";
import { entityIdOf } from "../data/entity-identity";
import { isSourceField } from "../data/source-summary";
import { countWidgetsUsingCollection } from "../data/entity-usage";
import { isFieldVisibleForView, resolveViewType } from "../data/view-visibility";
import { mergeViewField, VIEW_MERGE_FIELD_KEYS, type ViewFieldSource } from "../data/view-merge";
import { collectBaseFilePaths, collectFolderPaths, collectMdFilePaths, collectPropertyKeys, collectPropertyValues, collectTags, ListInputSuggest, resetSuggestCache } from "../views/suggest-utils";
import { AGG_LABEL, TYPE_SAMPLE_LIMIT } from "./labels";
import { EntityPickerModal } from "./entity-picker-modal";
import { attachOnSaveId, attachPickedEntity, entitySourceCtx, renderEntitySourceField } from "./widget-entity-source";
import { ImageSuggestModal } from "./image-suggest-modal";
import { renderIconPickerControl } from "./icon-picker";
import { HEADER_KEYS, LAYOUT_SHELL_FIELDS, mountPreview, renderConfigFooter, renderConfigHeader, renderConfigTabs, tabOf, type ConfigTab, segmentizeSelects } from "./widget-config-frame";
import { renderLinkItemsField, renderMediaItemsField, renderPercentItemsField, renderPairItemsField, renderDateItemsField, renderRefLinesField, renderCondRulesField, type ItemFieldCtx } from "./widget-item-fields";
import { renderFiltersField, type FilterFieldCtx } from "./widget-filter-field";
import { renderChartTypeField } from "./chart-type-grid";
import { fitCtxOf, switchChartType, type TypeGridEntry } from "../widgets/chart-switch";
import { openDataManager, renderSourceSummary, renderViewPicker, type SourceSectionCtx } from "./widget-source-section";
import { mountRelationPicker, relFieldLabel, renderAddExprMeasure, renderExprMeasure, renderRelationDimHint } from "./relation-field-picker";

const GRANULARITY_LABEL: Record<DateGranularity, string> = { day: "Ngày", week: "Tuần", month: "Tháng", quarter: "Quý", year: "Năm" };

/** Chart đã đọc DataSpec (S9.2b) → field ad-hoc trùng vai trò bị panel "Dữ liệu" thay thế, ẩn khỏi form. */
const DATA_PANEL_TYPES = ["donut", "bar-rank", "line-area", "gauge", "rings"];

/** Vẫn giữ trong `fields[]` để JSON nâng cao sửa được — chỉ ẩn ở UI. */
const DATA_PANEL_SUPERSEDED = [
  "groupProp",
  "dateProp",
  "dateGranularity",
  "metricAgg",
  "metricProp",
  "breakdownProp",
  "sortBy",
  "sortDir",
  "limit",
];

/**
 * S21.5 (điểm dễ trượt) — 8 field View-thuộc-tính chỉ hoà qua mergeViewField() cho widget type NÀO
 * THẬT SỰ đọc CollectionViewConfig của resolveCollectionSpec() cho field đó. Khối "Chọn View" (2 ·
 * View) là UI CHUNG cho MỌI widget có ô nguồn `collectionId` (kể cả filter-daterange, control-pack) —
 * bind Entity/View không có nghĩa field cùng TÊN của widget đó (vd filterDateRangeWidget.dateProp,
 * control-pack.ts) cũng đọc qua cùng công thức: nó đọc `c.dateProp` THẲNG, không hề fallback View.
 * Không giới hạn theo type sẽ khiến panel hiện "thừa hưởng từ View" cho field mà runtime KHÔNG
 * BAO GIỜ đọc View — đúng loại nói dối story 21.5 đang chữa, chỉ đổi hướng. Danh sách khớp các
 * `type` gọi resolveCollectionSpec()/resolveCollectionSpecOrError() với field cùng tên (xem
 * registry.ts dòng "reminder-events/academic-calendar ở student-pack.ts").
 */
const VIEW_MERGE_WIDGET_TYPES = ["collection", "reminder-events", "academic-calendar"];

/** Giá trị hiển thị hiện tại của 1 field — dùng cả cho input lẫn đánh giá dependsOn (không ghi vào cfg). */
function fieldDisplayValue(cfg: Record<string, unknown>, f: WidgetField): string {
  const cur = cfg[f.key];
  if (cur !== undefined && cur !== null) return `${cur as string}`;
  if (f.type === "select" && f.options && f.options.length) return f.options[0];
  return "";
}

/**
 * Field có nên hiện không: (1) S21.2 AC1 — field khai `forView` thì phải khớp View đang hoạt động
 * (so khớp TỔNG QUÁT qua isFieldVisibleForView, KHÔNG hardcode tên field/View nào ở đây — thêm View
 * mới không cần sửa hàm này); (2) dependsOn cũ — chỉ hiện khi field cha đang có giá trị nằm trong values.
 */
function isFieldVisible(
  cfg: Record<string, unknown>,
  allFields: WidgetField[],
  f: WidgetField,
  currentView: CollectionViewType
): boolean {
  if (!isFieldVisibleForView(f.forView, currentView)) return false;
  // S33 (#6) — field khai hideWhenUnbound ẩn khi widget CHƯA bind nguồn (không collectionId).
  // Vd propTypes JSON vô nghĩa khi chưa có nguồn để khai kiểu cột.
  if (f.hideWhenUnbound && !hasBinding(cfg)) return false;
  if (!f.dependsOn) return true;
  const parent = allFields.find((x) => x.key === f.dependsOn!.key);
  const parentVal = parent ? fieldDisplayValue(cfg, parent) : `${(cfg[f.dependsOn.key] ?? "") as string}`;
  return f.dependsOn.values.includes(parentVal);
}

/**
 * Modal Sửa cấu hình 1 widget (E5c) — form 2 tab "Thiết lập"/"Kiểu" theo `field.group`, picker
 * property/value/tag/folder/file gợi ý thật từ vault, filter builder UI, form động qua dependsOn.
 * Không có `def.fields` → fallback JSON như cũ (an toàn cho widget bên thứ 3).
 */
export class WidgetConfigModal extends PdModal {
  private cfg: Record<string, unknown>;
  private jsonEl?: HTMLTextAreaElement;
  private watchedKeys: Set<string>;
  private dataService: CollectionService;
  /** S10.2 — kiểu field suy từ dữ liệu thật; `undefined` = chưa nạp xong → KHÔNG khoá phép tính nào. */
  private fieldTypes?: Record<string, PropType>;
  /** S17.6 — unit từng field, song song fieldTypes (AC2/AC5). */
  private fieldUnits?: Record<string, string | undefined>;
  /** Role + type từng cột theo EntitySchema (ADR-0003) — picker property dc-* gắn nhãn/xếp nhóm theo đây. */
  private fieldMeta?: Record<string, FieldMeta>;
  /** Nguồn đang chờ nạp xong để vẽ lại (một lời hẹn cho mỗi nguồn). */
  private awaitingSchema?: unknown;
  /** Vì sao không suy được kiểu — hiện thẳng trong panel thay vì để người dùng đoán. */
  private fieldTypesError?: string;
  /** Đã hẹn vẽ lại khi rời ô chưa (tránh gắn nhiều listener). */
  private pendingTypeRender = false;

  constructor(
    app: App,
    private def: WidgetDef,
    config: Record<string, unknown>,
    private onSave: (cfg: Record<string, unknown>, type: string) => void | Promise<void>,
    dataService: CollectionService,
    /** S10.4 — có registry thì mới vẽ được dropdown "Đổi loại biểu đồ" (cần liệt kê widget khác). */
    private registry?: WidgetRegistry,
    /**
     * S11.3 — config của một widget KHÁC trên cùng dashboard đang có nguồn. Widget control
     * (bộ lọc) thường chưa tự nối nguồn, nhưng nó lọc chính những widget kia → mượn nguồn của
     * chúng để gợi ý ĐÚNG cột. Chỉ dùng khi widget này chưa có nguồn riêng.
     */
    private fallbackSourceCfg?: Record<string, unknown>,
    /**
     * S16.3 (AD-12 R8) — cần để renderConnectSourceButton() tạo-hoặc-tìm-lại Entity khi wizard
     * chọn nguồn (AC1/AC3): bindEntityToConfig() là hàm THUẦN, không tự đụng store được.
     */
    private store?: DashboardStore,
    /** Có thì chân cửa sổ hiện nút "Xoá widget". */
    private onDelete?: () => void,
    /** Cỡ thật (px) của thẻ trên dashboard → khung xem trước vẽ đúng cỡ đó rồi thu cho vừa. */
    private previewSize?: { w: number; h: number }
  ) {
    super(app);
    // CollectionService dùng chung của plugin: wizard thấy connections ở Settings, panel và biểu đồ đọc cùng cache schema.
    this.dataService = dataService;
    this.cfg = { ...config };
    this.watchedKeys = new Set(
      (this.def.fields || []).map((f) => f.dependsOn?.key).filter((k): k is string => !!k)
    );
  }

  private activeTab: ConfigTab = "content";
  /** #34 — loại đang rê chuột trong lưới "Loại biểu đồ" (Xem trước vẽ thử, chưa đổi gì). */
  private hover: TypeGridEntry | null = null;
  /** #34 — gộp mặc định của từng Field theo Entity (Chỉ số chọn Field thì lấy gộp này). */
  private fieldAggs?: Record<string, MeasureAgg | undefined>;
  private preview?: { refresh: () => void; destroy: () => void };
  private kind?: { setKind: (def: WidgetDef) => void };
  private tabsEl?: HTMLElement;
  private bodyEl?: HTMLElement;
  private footer?: { setStatus: (t: string) => void };
  private saveTimer = 0;
  private deleted = false;
  /** #76 — Entity ngoài Dashboard vừa chọn; gắn vào Dashboard khi widget được lưu. */
  private attachOnSave?: string;

  /** Mỗi lần đổi: vẽ lại xem trước + hẹn tự lưu (gom nhiều lần gõ thành 1 lần lưu). */
  private changed(): void {
    this.preview?.refresh();
    this.footer?.setStatus("Đang lưu…");
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.autoSave(), 600);
  }

  /** Lưu không đóng cửa sổ; vướng điều kiện chặn lưu thì báo ngay ở chân. */
  private autoSave(): boolean {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    const conflict = this.measureUnitConflict();
    if (conflict.length) { this.footer?.setStatus(`Chưa lưu: chỉ số khác đơn vị (${conflict.join(", ")})`); return false; }
    void this.onSave(this.cfg, this.def.type); attachPickedEntity(this.store, this.cfg, this.attachOnSave);
    this.footer?.setStatus("Đã lưu tự động");
    return true;
  }

  private done(): void {
    if (this.jsonEl) { this.save(); return; }
    if (this.autoSave()) this.close();
  }

  onOpen(): void {
    resetSuggestCache();
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    this.modalEl.addClass("pd-cfgx");
    this.kind = renderConfigHeader(contentEl, { cfg: this.cfg, def: this.def, onChange: () => this.changed(), onClose: () => this.done() });

    if (this.def.fields && this.def.fields.length) {
      const split = contentEl.createDiv({ cls: "pd-cfgx-split" });
      this.tabsEl = split.createDiv({ cls: "pd-cfgx-side" });
      const main = split.createDiv({ cls: "pd-cfgx-main" });
      this.preview = mountPreview(main.createDiv({ cls: "pd-cfgx-prevwrap" }), { app: this.app, data: this.dataService, store: this.store, def: () => (this.hover && this.registry?.get(this.hover.type)) || this.def, cfg: () => (this.hover?.view ? { ...this.cfg, view: this.hover.view } : this.cfg), size: this.previewSize });
      this.bodyEl = main.createDiv({ cls: "pd-config-body" });
      // Mọi ô đều ghi thẳng vào this.cfg → nghe input/change/click để vẽ lại xem trước.
      for (const ev of ["input", "change"]) this.bodyEl.addEventListener(ev, () => this.changed());
      this.renderTabsAndBody();
      if (this.def.data) mountRelationPicker(split, this.modalEl, { store: this.store, data: this.dataService, entity: this.cfg.collectionId, app: this.app, spec: () => this.currentSpec(), apply: (n) => { this.applySpec(n, true); this.changed(); }, openModel: () => openDataManager(this.sourceCtx()), rerender: () => this.renderBody() });
    } else {
      contentEl.createEl("p", { cls: "pd-config-hint", text: "Widget này cấu hình bằng JSON:" });
      const ta = contentEl.createEl("textarea", { cls: "pd-config-json" });
      ta.value = JSON.stringify(this.cfg, null, 2);
      ta.rows = 14;
      this.jsonEl = ta;
    }
    this.footer = renderConfigFooter(contentEl, { onDelete: this.onDelete && (() => { this.deleted = true; this.close(); this.onDelete!(); }), onDone: () => this.done() });
  }

  /**
   * S10.4 — đổi loại biểu đồ tại chỗ: `this.def` đổi, `this.cfg` (kể cả dataSpec) GIỮ NGUYÊN.
   * Field riêng của loại cũ (vd `ringsJson`) vẫn còn trong cfg nhưng loại mới không đọc → vô hại.
   */
  private setDef(next: WidgetDef): void {
    this.def = next;
    this.watchedKeys = new Set(
      (this.def.fields || []).map((f) => f.dependsOn?.key).filter((k): k is string => !!k)
    );
    this.kind?.setKind(next);
    this.renderTabsAndBody();
    this.preview?.refresh();
  }

  /** Mọi ô của widget + ô chung của vỏ thẻ (kiểu, bố cục); tiêu đề/icon sửa ở đầu cửa sổ. */
  private allFields(): WidgetField[] {
    return [...(this.def.fields || []), ...sourceFilterField(this.def.fields), ...CARD_STYLE_FIELDS, ...LAYOUT_SHELL_FIELDS].filter((f) => !HEADER_KEYS.has(f.key));
  }

  private renderTabsAndBody(): void {
    if (!this.tabsEl || !this.bodyEl) return;
    const fields = this.allFields();
    const has = { content: fields.some((f) => tabOf(f) === "content") || fields.some((f) => f.key === "collectionId"), style: fields.some((f) => tabOf(f) === "style"), layout: fields.some((f) => tabOf(f) === "layout") };
    if (!has[this.activeTab]) this.activeTab = (Object.keys(has) as ConfigTab[]).find((k) => has[k]) ?? "content";
    renderConfigTabs(this.tabsEl, has, this.activeTab, (t) => { this.activeTab = t; this.renderTabsAndBody(); });
    this.renderBody();
  }

  /** Vẽ lại body theo tab hiện tại (giữ tabsEl nguyên) — gọi lại khi field cha dependsOn đổi giá trị. */
  private renderBody(): void {
    if (!this.bodyEl) return;
    this.bodyEl.empty();
    const body = this.bodyEl;
    queueMicrotask(() => segmentizeSelects(body));
    this.ensureFieldTypes(); // mọi chỗ đọc fieldTypes trong lượt vẽ này thấy đúng Entity đang gắn
    const fields = this.allFields();
    if (this.activeTab !== "content") {
      this.renderFieldGroup(this.bodyEl, fields.filter((f) => tabOf(f) === this.activeTab), fields);
      return;
    }
    const bindable = fields.some((f) => f.key === "collectionId");
    this.renderChartTypeField(this.bodyEl);
    // S20.3 (AD-12 R8, AC1-AC4) — widget CÓ collectionId (đã di trú qua Entity, S16.3) → khối tóm
    // tắt nguồn thay các ô phẳng, ẨN nhóm field nguồn (isSourceField — danh sách tường minh, KHÔNG
    // đoán theo tên, điểm dễ trượt #1). AC3: KHÔNG có collectionId (widget cũ chưa di trú) →
    // `boundToEntity` = false, mọi nhánh dưới giữ NGUYÊN hành vi cũ, không đổi gì.
    const collectionId = typeof this.cfg.collectionId === "string" && this.cfg.collectionId ? this.cfg.collectionId : undefined;
    const boundToEntity = bindable && !!collectionId;
    const dataFields = fields.filter((f) => (f.group ?? "data") === "data");
    // Bỏ luôn field đã bị panel "Dữ liệu" thay thế để không còn lại tiêu đề nhóm rỗng.
    const sortFields = fields.filter(
      (f) =>
        (f.group ?? "data") === "sort" &&
        !(DATA_PANEL_TYPES.includes(this.def.type) && DATA_PANEL_SUPERSEDED.includes(f.key))
    );

    // S25 — bố cục theo luồng logic (Nguyên duyệt mockup 2026-07-24): Nguồn → View → Hiển thị →
    // Sắp xếp, đánh số. Nguồn LÊN TRÊN CÙNG (trước là view picker chen lên trước nút đổi nguồn).
    if (boundToEntity && collectionId) {
      // Nguồn — thẻ tóm tắt, ngay dưới là View đang gắn (cùng một khối), rồi nút đổi Entity/tạo nguồn.
      this.renderSectionKick(this.bodyEl, "Nguồn dữ liệu");
      renderSourceSummary(this.bodyEl, collectionId, this.sourceCtx());
      // S22.2 (AC4): view picker CÙNG nhánh `if (boundToEntity && collectionId)` với renderSourceSummary.
      renderViewPicker(this.bodyEl, collectionId, this.sourceCtx());
      if (bindable) this.renderConnectSourceButton(this.bodyEl, this.bodyEl.querySelector<HTMLElement>(".pd-source-summary"));
      // 3 · Hiển thị — AC2: ẩn field nguồn phẳng khi đã bind (trơ vì collectionId thắng, AD-12 R8).
      this.bodyEl.createDiv({ cls: "pd-config-divider" });
      this.renderSectionKick(this.bodyEl, "Hiển thị");
      if (this.def.data) this.renderDataPanel(this.bodyEl);
      this.renderFieldGroup(this.bodyEl, dataFields.filter((f) => !isSourceField(f.key)), fields);
      // 4 · Sắp xếp & giới hạn
      if (sortFields.length) {
        this.bodyEl.createDiv({ cls: "pd-config-divider" });
        this.renderSectionKick(this.bodyEl, "Sắp xếp & giới hạn");
        this.renderFieldGroup(this.bodyEl, sortFields, fields);
      }
      return;
    }

    // Widget CHƯA bind Entity (cũ) — giữ NGUYÊN hành vi: nút kết nối + field nguồn phẳng, không
    // đánh số (không có mục Nguồn/View để dẫn). AC3/S20.3 không vỡ.
    if (bindable) this.renderConnectSourceButton(this.bodyEl);
    if (this.def.data) this.renderDataPanel(this.bodyEl);
    this.renderFieldGroup(this.bodyEl, dataFields.filter((f) => !isSourceField(f.key)), fields);
    if (sortFields.length) {
      this.bodyEl.createDiv({ cls: "pd-config-divider" });
      this.bodyEl.createDiv({ cls: "pd-config-section-label", text: "Sắp xếp & giới hạn" });
      this.renderFieldGroup(this.bodyEl, sortFields, fields);
    }
  }

  /** #34 (ADR-0012) — ô "Loại biểu đồ" đầu tab Thiết lập; chỉ hiện khi Kiểu hiện tại nằm trong bộ đổi. */
  private renderChartTypeField(container: HTMLElement): void {
    const registry = this.registry;
    if (!registry) return;
    renderChartTypeField(container, {
      defs: registry.list(),
      current: this.def,
      cfg: this.cfg,
      fit: fitCtxOf(this.cfg, this.fieldTypes, ((c) => c && { name: c.name, fields: effectiveFields(this.dataService, c) })(this.store?.getCollection(typeof this.cfg.collectionId === "string" ? this.cfg.collectionId : undefined))),
      onHover: (e) => {
        this.hover = e;
        this.preview?.refresh();
      },
      onPick: (e) => {
        const next = registry.get(e.type);
        if (!next) return;
        this.hover = null;
        this.cfg = switchChartType(this.cfg, this.def, next);
        if (e.view) this.cfg.view = e.view;
        if (next === this.def) this.renderBody();
        else this.setDef(next);
        this.changed();
      },
    });
  }

  /** S25 — nhãn mục có số (mono accent), phần của luồng Nguồn→View→Hiển thị→Sắp xếp. */
  private renderSectionKick(container: HTMLElement, text: string): void {
    container.createDiv({ cls: "pd-config-section-label", text });
  }

  /**
   * S21.3 (AC1 — ĐÃ ĐỔI theo chốt của Nguyên 2026-07-24, xem Dev Agent Record): chỗ chọn nguồn là
   * MỘT control DUY NHẤT, không phải hai nút anh em ngang cấp. Bấm mở EntityPickerModal — "tạo
   * nguồn mới" là MỤC CUỐI bên trong picker đó (AC1b/AC1c), không phải nút riêng đứng cạnh: tạo
   * nguồn là việc của Quản lý dữ liệu, không phải việc widget nên phô ngang hàng với việc CHỌN.
   *
   * Không có `this.store` (phòng hờ, xem constructor) → không có gì để liệt kê Entity, mở THẲNG
   * Source Wizard (giữ nguyên hành vi cũ 100%, không có picker để mở).
   *
   * `openWizard` GIỮ NGUYÊN logic 100% từ trước S21.3 (S16.3, AC1/AC3/AC4, AD-12 R8): tạo-hoặc-
   * tìm-lại Entity qua entityIdOf(source) rồi truyền id vào bindEntityToConfig() để GHI
   * ĐÈ collectionId — khai CỤC BỘ ngay trong hàm này (không tách file/method ngoài) để không phá
   * cấu trúc mà verify-entity-rebind.mjs (D5, cổng CŨ của S16.3) đang quét tĩnh trong chính hàm này.
   */
  /** `card` có (widget đã gắn nguồn) → một chữ "Đổi nguồn" trong thẻ nguồn mở menu 2 lựa chọn; không có → hai nút anh em như cũ. */
  private renderConnectSourceButton(container: HTMLElement, card?: HTMLElement | null): void {
    const openWizard = () => {
      new SourceWizardModal(this.app, this.dataService, async (source, name) => {
        // S16.3 (AC1/AC3/AC4) — tạo-hoặc-tìm-lại Entity: id tất định qua entityIdOf(source) (S16.1),
        // store.addCollection() đã khử trùng theo id (trùng thì cập nhật tại chỗ, không đẻ thêm bản
        // thứ hai — xem verify-entity-identity.mjs phần B). Tên Entity = label người-đọc-được từ
        // wizard (AD-12 R6), không rơi về id thô.
        const collectionId = entityIdOf(source);
        if (this.store) {
          await this.store.addCollection({ id: collectionId, name, entityType: source.kind, source });
        }
        this.cfg = bindEntityToConfig(this.cfg, collectionId);
        new Notice(`Đã áp dụng nguồn: ${name}`);
        this.renderBody(); // nguồn mới ⇒ ensureFieldTypes() đọc lại Schema hiệu lực của Entity mới
      }).open();
    };

    // AC1 (Nguyên chốt 2026-07-24, sau khi xem bản dựng thật): giữ HAI nút anh em. Tôi từng đổi
    // sang một control với "+ Tạo nguồn mới…" nằm trong picker; Nguyên xem bản chạy rồi quyết giữ
    // hai nút. Hai nút cũng tự lo được ca vault mới 0 Entity — "Tạo nguồn mới…" luôn hiện, không
    // cụt đường, nên lý do duy nhất để gộp cũng không còn.
    // (Không lặp nhãn "Nguồn dữ liệu" — mục "1 · Nguồn dữ liệu" ở renderBody đã dẫn.)
    // #76 — chọn Entity có sẵn (ô Nguồn hoặc EntityPickerModal); Entity ngoài Dashboard chỉ được gắn khi widget được LƯU.
    const pick = (collectionId: string) => {
      const collection = this.store?.getCollection(collectionId);
      if (!this.store || !collection) return;
      // AC3 — GỌI bindEntityToConfig(), CẤM tự viết `cfg.collectionId = ...` tay: View cũ thuộc Entity cũ phải bỏ.
      this.cfg = bindEntityToConfig(this.cfg, collection.id);
      this.attachOnSave = attachOnSaveId(this.store, collection.id);
      new Notice(`Đã chọn Entity: ${collection.name}`);
      this.renderBody();
    };
    if (this.store) renderEntitySourceField(container, card ?? null, entitySourceCtx(this.store, this.cfg, pick));
    const row = container.createDiv({ cls: "pd-config-connect" });

    const openPicker = () => {
      if (!this.store) return;
      const store = this.store;
      // S21.3 (AC2/AC3) — EntityPickerModal liệt kê Entity đã có: tên + mô tả nguồn đọc được +
      // số widget đang dùng. Đường tạo mới là nút anh em bên cạnh, không nằm trong picker.
      new EntityPickerModal(this.app, store.getCollections(), (collectionId) => countWidgetsUsingCollection(store.getAll(), collectionId), pick).open();
    };

    if (card && this.store) {
      const change = card.createEl("button", { cls: "pd-source-summary-change", text: "Đổi nguồn" });
      change.onclick = (e) => {
        const menu = new Menu();
        menu.addItem((i) => i.setTitle("Dùng Entity có sẵn…").setIcon("list").onClick(openPicker));
        menu.addItem((i) => i.setTitle("Tạo nguồn mới…").setIcon("database").onClick(openWizard));
        menu.showAtMouseEvent(e);
      };
      row.remove();
      return;
    }
    // Nút 1 — dùng Entity đã có. Chỉ hiện khi có store để liệt kê.
    if (this.store) {
      const pickBtn = row.createEl("button", { cls: "pd-config-connect-btn pd-config-connect-existing" });
      setIcon(pickBtn.createSpan({ cls: "pd-config-connect-ic" }), "list");
      pickBtn.createSpan({ text: "Dùng Entity có sẵn…" });
      pickBtn.onclick = openPicker;
    }
    // Nút 2 — tạo nguồn mới. LUÔN hiện, kể cả vault mới chưa có Entity nào (không cụt đường).
    const newBtn = row.createEl("button", { cls: "pd-config-connect-btn pd-config-connect-new" });
    setIcon(newBtn.createSpan({ cls: "pd-config-connect-ic" }), "database");
    newBtn.createSpan({ text: this.store ? "Tạo nguồn mới…" : "Kết nối nguồn dữ liệu…" });
    newBtn.onclick = openWizard;
  }

  /**
   * S21.2 (AC1) — View đang hoạt động của widget đang sửa, đọc qua data/view-visibility.ts (cùng
   * công thức resolveCollectionSpec() dùng ở registry.ts lúc render thật — một nguồn sự thật, không
   * đoán). `c.view` (config phẳng) do nút chuyển View trên widget sống ghi; `viewId` (nếu widget đã
   * bind Entity qua S16.3) trỏ tới View đã lưu — dùng khi `c.view` chưa có.
   */
  private currentViewType(): CollectionViewType {
    const viewId = typeof this.cfg.viewId === "string" && this.cfg.viewId ? this.cfg.viewId : undefined;
    const savedView = viewId ? this.store?.getView(viewId) : undefined;
    return resolveViewType(this.cfg, savedView?.config.view, "list");
  }

  /**
   * S21.5 (AC6) — View widget đang BIND (nếu có), để soi 8 field View-thuộc-tính qua gương
   * mergeViewField(). `viewId` trỏ View đã bị xoá (savedView không tìm thấy) → coi như KHÔNG bind
   * — không có gì để thừa hưởng, renderField() rơi về hành vi cũ 100% (đúng AC6, khớp cách
   * renderViewPicker() đã xử lý ca này).
   */
  private mergeBaseSavedView(): SavedViewDef | undefined {
    const viewId = typeof this.cfg.viewId === "string" && this.cfg.viewId ? this.cfg.viewId : undefined;
    return viewId ? this.store?.getView(viewId) : undefined;
  }

  /**
   * S21.5 (AC2/AC3) — badge nguồn gốc cạnh nhãn field + nút "Trả về theo View" khi field đang
   * override (đối xứng với renderProvenance() của EditEntitySchemaModal, class riêng `.pd-cfg-*`
   * theo yêu cầu story). `source==="default"` → KHÔNG vẽ gì (AC2: "thật sự trống").
   */
  private renderMergeProvenance(host: HTMLElement, source: ViewFieldSource, savedView: SavedViewDef, key: string): void {
    if (source === "default") return;
    const row = host.createDiv({ cls: "pd-cfg-prov" });
    if (source === "override") {
      row.createSpan({ cls: "pd-cfg-badge is-override", text: "Riêng widget" });
      const reset = row.createDiv({ cls: "pd-cfg-prov-reset", attr: { role: "button", "aria-label": "Trả về theo View", title: "Trả về theo View" } });
      setIcon(reset, "rotate-ccw");
      // AC3 (chiều "trả về") — xoá hẳn ghi đè của widget, quay lại thừa hưởng từ View.
      reset.onclick = () => {
        delete this.cfg[key];
        this.renderBody();
      };
    } else {
      row.createSpan({ cls: "pd-cfg-badge is-view", text: `Từ View "${savedView.name}"` });
    }
  }

  private renderFieldGroup(container: HTMLElement, fieldsToRender: WidgetField[], allFields: WidgetField[]): void {
    const currentView = this.currentViewType();
    for (const f of fieldsToRender) {
      if (!isFieldVisible(this.cfg, allFields, f, currentView)) continue;
      if (DATA_PANEL_TYPES.includes(this.def.type) && DATA_PANEL_SUPERSEDED.includes(f.key)) continue;
      this.renderField(container, f);
    }
  }

  /* ---------- S9.2 (AD-10) — panel "Dữ liệu" (Phương diện / Chỉ số) ---------- */

  /** DataSpec đang sửa: `config.dataSpec` nếu có, thiếu thì suy từ field cũ (giống migration). */
  private currentSpec(): DataSpec {
    const s = this.cfg.dataSpec;
    return s && typeof s === "object" ? (s as DataSpec) : (deriveDataSpec(this.cfg) as DataSpec);
  }

  /** Ghi spec MỚI vào config (bất biến); `rerender` khi thay đổi làm đổi bộ control đang hiện. */
  private applySpec(next: DataSpec, rerender = false): void {
    this.cfg.dataSpec = next;
    if (rerender) this.renderBody();
  }

  /** Ô nhập property có gợi ý từ vault (dùng chung cho Phương diện/Chỉ số/Breakdown). */
  /**
   * Tên field gợi ý: CỘT THẬT của nguồn đang bind (từ mẫu đã nạp), chưa có thì tạm mượn
   * property vault. Trước đây luôn quét vault ⇒ widget bind NocoDB gợi ý sai hoàn toàn.
   */
  private suggestFieldKeys(): Set<string> {
    this.ensureFieldTypes();
    return new Set(suggestKeys(this.fieldTypes, collectPropertyKeys(this.app)));
  }

  /** WCS #2b — ngữ cảnh nhỏ cho 5 field "list-item" đã tách ra widget-item-fields.ts. */
  private itemCtx(): ItemFieldCtx {
    return { app: this.app, cfg: this.cfg };
  }

  /** Ngữ cảnh khối Nguồn (widget-source-section.ts). */
  private sourceCtx(): SourceSectionCtx {
    return { app: this.app, cfg: this.cfg, store: this.store, dataService: this.dataService, rerender: () => this.renderBody() };
  }

  /** WCS #2b — ngữ cảnh cụm filters đã tách ra widget-filter-field.ts (thêm suggestFieldKeys). */
  private filterCtx(): FilterFieldCtx {
    return { app: this.app, cfg: this.cfg, suggestFieldKeys: () => this.suggestFieldKeys() };
  }

  private addPropertyInput(
    setting: Setting,
    value: string,
    placeholder: string,
    onPick: (v: string) => void
  ): HTMLInputElement {
    let inputEl!: HTMLInputElement;
    setting.addText((t) => {
      inputEl = t.inputEl;
      t.setPlaceholder(placeholder);
      t.setValue(value).onChange((v) => onPick(v));
      new ListInputSuggest(this.app, t.inputEl, () => this.suggestFieldKeys(), (v) => {
        t.setValue(v);
        onPick(v);
      });
    });
    return inputEl;
  }

  /**
   * S9.4b — "Khoảng thời gian" (chỉ chart có trục ngày). Hai chế độ:
   * "N gần nhất" → `{last, unit}`; "Tất cả" → `{all:true}`. Không đụng tới thì spec KHÔNG có
   * `dateRange` và chart vẫn suy số mốc từ field `days` cũ (back-compat).
   */
  private renderDateRangeControl(container: HTMLElement): void {
    const range = this.currentSpec().dateRange;
    const isAll = !!range && "all" in range;
    const last = range && "last" in range ? range : { last: 30, unit: "day" as "day" | "week" | "month" };
    const setting = new Setting(container).setName("Khoảng thời gian");
    setting.addDropdown((d) => {
      d.addOption("last", "N gần nhất");
      d.addOption("all", "Tất cả");
      d.setValue(isAll ? "all" : "last").onChange((v) =>
        this.applySpec(setDateRange(this.currentSpec(), v === "all" ? { all: true } : { ...last }), true)
      );
    });
    if (isAll) return;
    setting.addText((t) => {
      t.inputEl.type = "number";
      t.setValue(String(last.last)).onChange((v) => {
        const n = Math.floor(Number(v));
        if (!Number.isFinite(n) || n <= 0) return;
        this.applySpec(setDateRange(this.currentSpec(), { last: n, unit: last.unit }));
      });
    });
    setting.addDropdown((d) => {
      (["day", "week", "month"] as DateGranularity[]).forEach((g) => { d.addOption(g, GRANULARITY_LABEL[g]); });
      d.setValue(last.unit).onChange((v) => {
        const cur = this.currentSpec().dateRange;
        const n = cur && "last" in cur ? cur.last : last.last;
        this.applySpec(setDateRange(this.currentSpec(), { last: n, unit: v as "day" | "week" | "month" }));
      });
    });
  }

  /**
   * Đồng bộ kiểu Field của panel từ Schema hiệu lực của Entity (data/effective-schema.ts — nơi DUY NHẤT
   * hoà khai tay → kho công bố → suy từ mẫu, nạp và cache). Gọi được mỗi lượt vẽ: luôn theo Entity đang
   * gắn. `fieldTypes === undefined` = đang nạp (không khoá phép tính nào); không nạp được → `fieldTypesError`
   * có lý do, không bao giờ để cả hai cùng trống mãi (gate verify:effective-schema, field-types-source).
   */
  private ensureFieldTypes(): void {
    this.fieldTypes = undefined; this.fieldUnits = undefined; this.fieldAggs = undefined; this.fieldMeta = undefined;
    // Nguồn riêng thắng; chưa có thì mượn nguồn của widget khác trên dashboard (control bộ lọc).
    const resolved = resolveFieldTypesSource(this.cfg, this.store, this.fallbackSourceCfg);
    const entity = resolved.error === undefined ? this.store?.getCollection(resolved.collectionId) : undefined;
    if (!entity) return void (this.fieldTypesError = resolved.error ?? "Entity không tồn tại");
    const schemas = effectiveSchemasFor(this.dataService);
    const read = schemas.read(entity);
    this.fieldTypesError = read.error;
    if (read.status === "loading" && this.awaitingSchema !== entity.source) {
      this.awaitingSchema = entity.source;
      void schemas.settled(entity).then(() => { this.awaitingSchema = undefined; this.refreshAfterTypes(); });
    }
    if (read.status !== "ready") return;
    const fields = read.schema.fields;
    this.fieldTypes = Object.fromEntries(fields.map((f) => [f.key, f.type]));
    this.fieldUnits = Object.fromEntries(fields.map((f) => [f.key, f.unit]));
    this.fieldAggs = Object.fromEntries(fields.map((f) => [f.key, f.defaultAgg]));
    // ADR-0003 — role + type đã hoà của Entity: picker dc-* xếp CHỈ SỐ / PHƯƠNG DIỆN / NGÀY theo đây, không tự suy.
    this.fieldMeta = Object.fromEntries(fields.map((f) => [f.key, { type: f.type, role: f.role }]));
    if (!fields.length) this.fieldTypesError = "nguồn đọc được nhưng không có field nào";
  }

  /**
   * Vẽ lại panel sau khi có kiểu field. Đang gõ trong ô thì HOÃN tới lúc rời panel — vẽ ngay
   * sẽ cướp con trỏ. Bản cũ chỉ `return` kèm ghi chú "lần vẽ sau sẽ có kiểu", nhưng KHÔNG có
   * lần vẽ sau nào được kích hoạt ⇒ chip kẹt ở icon "?" suốt phiên (Nguyên gặp 2026-07-22).
   */
  private refreshAfterTypes(): void {
    if (!this.bodyEl) return;
    const focused = activeDocument.activeElement;
    const typing =
      !!focused && this.bodyEl.contains(focused) && ["INPUT", "TEXTAREA", "SELECT"].includes(focused.tagName);
    if (!typing) return this.renderBody();
    if (this.pendingTypeRender) return;
    this.pendingTypeRender = true;
    const onOut = (ev: FocusEvent) => {
      // Nhảy giữa các ô TRONG panel thì chờ tiếp; chỉ vẽ lại khi con trỏ thật sự rời đi.
      const next = ev.relatedTarget as Node | null;
      if (next && this.bodyEl?.contains(next)) return;
      this.bodyEl?.removeEventListener("focusout", onOut);
      this.pendingTypeRender = false;
      this.renderBody();
    };
    this.bodyEl.addEventListener("focusout", onOut);
  }

  /**
   * Chip kiểu Looker: badge phép tính (chỉ số) + icon theo kiểu field + tên field.
   * Bấm chip mở/đóng các control gốc (ô property, dropdown phép tính) nằm cùng hàng.
   */
  private addFieldChip(
    setting: Setting,
    role: "dim" | "measure",
    icon: string,
    label: string,
    badge?: string
  ): void {
    setting.controlEl.addClass("pd-fchip-ctl");
    const chip = setting.controlEl.createEl("button", {
      cls: `pd-fchip pd-fchip-${role}`,
      attr: { type: "button", "aria-label": "Đổi field" },
    });
    if (badge) chip.createSpan({ cls: "pd-fchip-badge", text: badge });
    setIcon(chip.createSpan({ cls: "pd-fchip-ic" }), icon);
    chip.createSpan({ cls: "pd-fchip-name", text: label });
    chip.onclick = () => setting.controlEl.toggleClass("is-editing", !setting.controlEl.hasClass("is-editing"));
  }

  /**
   * Phép tính đang chọn không còn hợp lệ với kiểu field (vd Tổng trên field chữ → luôn ra 0)
   * thì sửa về phép hợp lệ đầu tiên. Chỉ làm khi ĐÃ biết kiểu — chưa biết thì không đụng.
   */
  private reconcileAggs(cap: import("../data/data-panel").DataCapability): void {
    if (!this.fieldTypes) return;
    let spec = this.currentSpec();
    if (!spec.measures?.length) return;
    let changed = false;
    panelModel(cap, spec, this.fieldTypes).measures.forEach((m, i) => {
      const allowed = m.availableAggs;
      if (!allowed || allowed.includes(m.agg)) return;
      spec = setMeasure(spec, i, { agg: allowed[0] });
      changed = true;
    });
    if (changed) this.cfg.dataSpec = spec;
  }

  /**
   * S17.6 (AD-12 R13, AC2) — các "Chỉ số" (measure) ĐANG cấu hình có khác `unit` ĐÃ BIẾT không.
   * Chỉ xét khi widget cho phép ≥2 measure (`cap.measures[1] > 1`) VÀ đang thật sự cấu hình ≥2
   * measure — 1 measure thì không có gì để so. `fieldUnits` CHƯA nạp xong (`undefined`) → field
   * coi như "chưa biết unit" (`checkUnitCompatible` tự bỏ qua, AC4) — KHÔNG chặn nhầm trước khi
   * dữ liệu về, cùng tinh thần "chưa biết thì không khoá" đã dùng cho kiểu field (availableAggsFor,
   * data-panel.ts). Trả mảng RỖNG = không xung đột; khác rỗng = danh sách unit đang đụng nhau,
   * dùng cả để hiện cảnh báo (renderDataPanel) lẫn CHẶN lưu (save()).
   */
  private measureUnitConflict(): string[] {
    const cap = this.def.data;
    if (!cap || cap.measures[1] <= 1) return [];
    const measures = this.currentSpec().measures ?? [];
    if (measures.length < 2) return [];
    const units = measures.map((m) => (m.prop ? this.fieldUnits?.[m.prop] : undefined));
    return checkUnitCompatible(units).conflicting;
  }

  private renderDataPanel(container: HTMLElement): void {
    const cap = this.def.data!;
    this.ensureFieldTypes();
    this.reconcileAggs(cap);
    const model = panelModel(cap, this.currentSpec(), this.fieldTypes);
    container.createDiv({ cls: "pd-config-section-label", text: "Dữ liệu" });
    if (this.fieldTypesError) {
      container
        .createDiv({ cls: "pd-config-hint is-err" })
        .setText(`Chưa suy được kiểu field (${this.fieldTypesError}) — icon hiện "?" và mọi phép tính đều chọn được.`);
    } else if (this.fieldTypes) {
      // S15.3: kiểu suy từ MẪU (TYPE_SAMPLE_LIMIT dòng đầu), không phải toàn bộ dữ liệu — field
      // hiếm/thêm muộn có thể chưa xuất hiện đủ trong mẫu, người dùng cần biết đây là suy đoán.
      container
        .createDiv({ cls: "pd-config-hint" })
        .setText(`Kiểu field suy từ ${TYPE_SAMPLE_LIMIT} dòng mẫu đầu, không phải toàn bộ dữ liệu.`);
    }

    if (model.dimension) {
      const dim = model.dimension;
      const setting = new Setting(container).setName("Phương diện");
      this.addFieldChip(setting, "dim", dim.icon ?? iconFor(undefined), relFieldLabel(this.store, dim.prop) || "Chọn field…"); if (this.store && typeof this.cfg.collectionId === "string") renderRelationDimHint(setting, this.store, this.cfg.collectionId, dim.prop, (k) => { this.applySpec(setDimension(this.currentSpec(), k, undefined), true); this.changed(); });
      const dimInput = this.addPropertyInput(setting, dim.prop, "status", (v) =>
        this.applySpec(setDimension(this.currentSpec(), v, dim.granularity))
      );
      // Đổi sang field NGÀY thì phải hiện "Gộp theo" — vẽ lại khi rời ô, không giật lúc đang gõ.
      dimInput.addEventListener("blur", () => {
        const next = panelModel(cap, this.currentSpec(), this.fieldTypes).dimension;
        if (next && next.showGranularity !== dim.showGranularity) this.renderBody();
      });
      if (dim.showGranularity) {
        setting.addDropdown((d) => {
          (["day", "week", "month", "quarter", "year"] as DateGranularity[]).forEach((g) => { d.addOption(g, GRANULARITY_LABEL[g]); });
          d.setValue(dim.granularity ?? "day").onChange((v) => {
            const spec = this.currentSpec();
            this.applySpec(setDimension(spec, spec.dimension?.prop ?? dim.prop, v as DateGranularity));
          });
        });
      }
      // #52 — Xem chi tiết chỉ có trên hợp đồng biểu đồ chung (chartWidget).
      if ("switchGroup" in this.def)
        renderDrillSetting(container, {
          cfg: this.cfg,
          spec: () => this.currentSpec(),
          applySpec: (next) => this.applySpec(next),
          rerender: () => this.renderBody(),
          addPropertyInput: (s, onPick) => void this.addPropertyInput(s, "", "owner", onPick),
        });
      if ("switchGroup" in this.def)
        renderDateRangeSetting(container, {
          cfg: this.cfg,
          dateFields: Object.entries(this.fieldTypes ?? {}).filter(([, ty]) => ty === "date").map(([k]) => k),
          rerender: () => this.renderBody(),
        });
      if ("switchGroup" in this.def)
        renderCompareSetting(container, { spec: () => this.currentSpec(), applySpec: (next) => this.applySpec(next), rerender: () => this.renderBody(),
          dashboard: this.store?.getActive()?.compare, hasDateField: !this.fieldTypes || Object.values(this.fieldTypes).includes("date") });
    }

    model.measures.forEach((m, i) => { if (renderExprMeasure(container, i, { store: this.store, spec: () => this.currentSpec(), apply: (n, re) => { this.applySpec(n, re); this.changed(); } })) return; // #63 AC1
      const setting = new Setting(container).setName(m.slotName ?? "Chỉ số");
      // Chưa biết kiểu field (chưa nạp xong / field lạ) → availableAggs = đủ 8 phép, không khoá.
      const aggs = m.availableAggs ?? MEASURE_AGGS;
      // AC5 (S17.6) — unit CHỈ hiện trên chip (siêu dữ liệu hiển thị), KHÔNG đổi tập aggs/phép
      // tính ở trên — đúng "hiện ra khi hiển thị, không đổi cách tính".
      const unit = m.prop ? this.fieldUnits?.[m.prop] : undefined;
      const chipLabel = (m.prop ? m.displayLabel.replace(m.prop, relFieldLabel(this.store, m.prop)) : m.displayLabel) + (unit ? ` (${unit})` : "");
      this.addFieldChip(setting, "measure", m.icon ?? iconFor(undefined), chipLabel, AGG_LABEL[m.agg]);
      setting.addDropdown((d) => {
        aggs.forEach((a) => { d.addOption(a, AGG_LABEL[a]); });
        d.setValue(m.agg).onChange((v) =>
          this.applySpec(setMeasure(this.currentSpec(), i, { agg: v as MeasureAgg }), true)
        );
      });
      const measureInput = this.addPropertyInput(
        setting,
        m.prop ?? "",
        m.agg === "count" ? "(không bắt buộc)" : "amount",
        // #34 — phép gộp mặc định theo gộp của Field (Entity), người dùng vẫn đổi được ngay sau.
        (v) => this.applySpec(setMeasure(this.currentSpec(), i, this.fieldAggs?.[v] ? { prop: v, agg: this.fieldAggs[v] } : { prop: v }))
      );
      // Đổi field → đổi tập phép tính hợp lệ + nhãn/icon chip; vẽ lại khi rời ô, và CHỈ khi
      // thật sự khác (rời ô mà không sửa gì thì đừng dựng lại DOM dưới tay người dùng).
      const chipSignature = () => {
        const c = panelModel(cap, this.currentSpec(), this.fieldTypes).measures[i];
        return JSON.stringify([c?.displayLabel, c?.icon, c?.availableAggs]);
      };
      const before = chipSignature();
      measureInput.addEventListener("blur", () => {
        if (chipSignature() !== before) this.renderBody();
      });
      if (model.measures.length > cap.measures[0]) {
        setting.addExtraButton((b) =>
          b.setIcon("trash").setTooltip("Xoá chỉ số").onClick(() => this.applySpec(removeMeasure(this.currentSpec(), i, cap), true))
        );
      } if ("switchGroup" in this.def) renderRunningCalc(container, i, { spec: () => this.currentSpec(), apply: (n) => this.applySpec(n, true) }); // #60
    });

    // AC2 (S17.6, AD-12 R13) — cảnh báo NGAY TRONG panel khi các chỉ số đang khác unit đã biết;
    // đây chỉ là hiện trạng để người dùng THẤY trước — chỗ THẬT SỰ chặn là save() (không cho lưu
    // khi còn xung đột), đúng điểm dễ trượt #2: chặn lúc cấu hình, không phải cảnh báo lúc render.
    const unitConflict = this.measureUnitConflict();
    if (unitConflict.length) {
      container
        .createDiv({ cls: "pd-config-hint is-err" })
        .setText(
          `Các chỉ số đang khác đơn vị (${unitConflict.join(", ")}) — không tự quy đổi được (AD-12), sửa lại cùng đơn vị hoặc bớt bớt trước khi lưu.`
        );
    }

    if (model.canAddMeasure) { renderAddExprMeasure(container, { store: this.store, spec: () => this.currentSpec(), apply: (n, re) => { this.applySpec(n, re); this.changed(); } });
      new Setting(container).addButton((b) =>
        b.setButtonText("+ Thêm chỉ số").onClick(() => this.applySpec(addMeasure(this.currentSpec(), cap), true))
      );
    }

    if ("switchGroup" in this.def) renderMetricOptionsSetting(container, { cfg: this.cfg, rerender: () => this.renderBody() });

    if (model.breakdown) {
      const setting = new Setting(container).setName("Chi tiết theo (breakdown)");
      this.addFieldChip(
        setting,
        "dim",
        model.breakdown.icon ?? iconFor(undefined),
        model.breakdown.prop || "Chọn field…"
      );
      this.addPropertyInput(setting, model.breakdown.prop, "priority", (v) =>
        this.applySpec(setBreakdown(this.currentSpec(), v || undefined))
      );
    }

    const col = model.column, colSet = col && new Setting(container).setName("Cột (ma trận)"); // #38 Ma trận
    if (col && colSet) { this.addFieldChip(colSet, "dim", col.icon ?? iconFor(undefined), col.prop || "Chọn field…"); this.addPropertyInput(colSet, col.prop, "priority", (v) => this.applySpec(setColumn(this.currentSpec(), v || undefined))); }
    if (model.dimension?.showGranularity) this.renderDateRangeControl(container);

    const spec = this.currentSpec();
    const isDateDim = !!spec.dimension?.granularity;
    const sortSetting = new Setting(container).setName("Sắp xếp");
    sortSetting.addDropdown((d) => {
      d.addOption("measure", "Theo chỉ số");
      d.addOption("dimension", "Theo phương diện");
      d.setValue(spec.sort?.by ?? (isDateDim ? "dimension" : "measure")).onChange((v) => {
        const cur = this.currentSpec();
        const dir = cur.sort?.dir ?? (isDateDim ? "asc" : "desc");
        this.applySpec(setSort(cur, v === "dimension" ? { by: "dimension", dir } : { by: "measure", measureIndex: 0, dir }));
      });
    });
    sortSetting.addDropdown((d) => {
      d.addOption("desc", "Giảm dần");
      d.addOption("asc", "Tăng dần");
      d.setValue(spec.sort?.dir ?? (isDateDim ? "asc" : "desc")).onChange((v) => {
        const cur = this.currentSpec();
        const by = cur.sort?.by ?? (isDateDim ? "dimension" : "measure");
        const dir = v as "asc" | "desc";
        this.applySpec(setSort(cur, by === "dimension" ? { by, dir } : { by: "measure", measureIndex: 0, dir }));
      });
    });

    new Setting(container)
      .setName("Hiện nhóm rỗng")
      .setDesc("Mặc định ẩn nhóm không có giá trị số (không áp dụng cho phép Đếm).")
      .addToggle((t) =>
        t.setValue(!!spec.showEmpty).onChange((v) => this.applySpec(setShowEmpty(this.currentSpec(), v)))
      );

    renderDisplaySetting(container, {
      spec: () => this.currentSpec(),
      applySpec: (next) => this.applySpec(next),
      rerender: () => this.renderBody(),
    });

    container.createDiv({ cls: "pd-config-divider" });
  }

  /** Render 1 field theo `type` — type lạ (widget bên thứ 3) rơi vào nhánh else = text input như cũ. */
  private renderField(container: HTMLElement, f: WidgetField): void {
    // S21.5 (AC1/AC6) — 8 field View-thuộc-tính, CHỈ khi widget đang bind 1 View còn sống, soi qua
    // gương mergeViewField() thay vì đọc thẳng this.cfg[f.key] (đó là tầng ghi đè, không phải giá
    // trị đang chạy — gốc bug story 21.5). Widget KHÔNG bind View → rơi thẳng xuống hành vi cũ
    // 100%, không có gì để thừa hưởng (AC6).
    const mergeSavedView = this.mergeBaseSavedView();
    const isMergedField =
      !!mergeSavedView &&
      VIEW_MERGE_WIDGET_TYPES.includes(this.def.type) &&
      (VIEW_MERGE_FIELD_KEYS as readonly string[]).includes(f.key);

    if (f.type === "filters") {
      renderFiltersField(container, f, this.filterCtx());
      return;
    }
    if (f.type === "link-items") {
      renderLinkItemsField(container, f, this.itemCtx());
      return;
    }
    if (f.type === "media-items") {
      renderMediaItemsField(container, f, this.itemCtx());
      return;
    }
    if (f.type === "percent-items") {
      renderPercentItemsField(container, f, this.itemCtx());
      return;
    }
    if (f.type === "pair-items") {
      renderPairItemsField(container, f, this.itemCtx());
      return;
    }
    if (f.type === "date-items" || f.type === "ref-lines" || f.type === "cond-rules") {
      void (f.type === "ref-lines" ? renderRefLinesField(container, f, this.itemCtx()) : f.type === "cond-rules" ? renderCondRulesField(container, f, this.filterCtx()) : renderDateItemsField(container, f, this.itemCtx())); // #64, #65
      return;
    }
    if (f.type === "property-multi-suggest") {
      this.renderPropertyMultiField(container, f, isMergedField ? mergeSavedView : undefined);
      return;
    }

    // S25 — thân field dựng DOM RIÊNG (port y nguyên mockup handoff): nhãn TRÊN + ô nhập full-width.
    // Bỏ hẳn `new Setting()` của Obsidian — trước đây Obsidian đè CSS (padding 16px thắng rule của
    // tôi), không bao giờ khớp mockup. DOM riêng thì không còn gì đè, khớp từng pixel.
    //
    // S21.5 (AC1/AC4) — field thuộc nhóm 8 field View-thuộc-tính VÀ đang bind View: `cur`/`val` lấy
    // từ GIÁ TRỊ HOÀ (merged.value), KHÔNG phải this.cfg[f.key] trần — nhưng đây CHỈ là biến hiển
    // thị cục bộ, KHÔNG ghi ngược vào this.cfg (AC4, điểm chết người của story: mở panel không đụng
    // gì thì cfg phải y nguyên). Mọi handler onChange bên dưới GIỮ NGUYÊN — chỉ ghi this.cfg khi
    // người dùng THẬT SỰ tương tác (input/change/click), không đổi khi nào cfg được ghi.
    const merged = isMergedField ? mergeViewField(f.key, this.cfg, mergeSavedView.config) : undefined;
    const cur = merged ? merged.value : this.cfg[f.key];
    // Mảng/object → JSON để hiện được và sửa được; String() sẽ ra "[object Object]" rồi hỏng khi lưu.
    const val = displayFieldValue(cur);
    const notifyDependents = () => {
      if (this.watchedKeys.has(f.key)) this.renderBody();
    };

    // Toggle: hàng ngang (nhãn trái · công tắc phải) — mockup .toggle-field. Vỏ + control qua kit.
    if (f.type === "toggle") {
      // AC5 — toggle phản ánh GIÁ TRỊ HOÀ, không phải cfg trần. `undefined → true` ở đây khớp cách
      // gallery-view.ts thật sự đọc showProps lúc render (`view.showProps !== false`) — trước đây
      // bug đọc `cur` (cfg trần, chưa hoà) với cùng luật "undefined→true" nên nói dối khi View đặt
      // showProps:false (widget không tự đặt gì) mà panel vẫn hiện BẬT.
      const on = cur === undefined ? true : cur !== "false" && cur !== false;
      const shownOn = cur === undefined && f.defaultOff ? false : on; // công tắc tuỳ chọn chưa lưu = tắt
      const lock = typeof f.disabledReason === "function" ? f.disabledReason(this.cfg) : f.disabledReason;
      const { field: swField, lblRow, sw } = toggleField(container, {
        label: f.label,
        on: shownOn && !lock,
        onFlip: (nowOn) => {
          this.cfg[f.key] = nowOn ? "true" : "false"; // AC3 (S21.2) — lưu VẪN chuỗi "true"/"false".
          notifyDependents();
          // AC2/AC3 — badge nguồn gốc phải đổi ngay thành "Riêng widget" sau khi người dùng bấm.
          if (merged) this.renderBody();
        },
      });
      if (merged) this.renderMergeProvenance(lblRow, merged.source, mergeSavedView!, f.key);
      if (lock) {
        swField.addClass("is-disabled");
        sw.onclick = null;
        sw.onkeydown = null;
        sw.setAttribute("aria-disabled", "true");
        fieldHint(container, lock);
      }
      return;
    }

    const { field, lblRow } = fieldShell(container, f.label);
    if (merged) this.renderMergeProvenance(lblRow, merged.source, mergeSavedView!, f.key);

    // Gắn ListInputSuggest vào một ô chữ tự dựng — tái dùng cho value/folder/tag/file-suggest.
    const suggestInput = (items: () => string[]): HTMLInputElement => {
      const inp = textInput(field, { value: val, placeholder: f.placeholder, onInput: (v) => (this.cfg[f.key] = v) });
      new ListInputSuggest(this.app, inp, items, (v) => {
        inp.value = v;
        this.cfg[f.key] = v;
      });
      return inp;
    };

    if (f.type === "textarea") {
      field.addClass("pd-cfg-field--stack"); // ô nhiều dòng chiếm cả bề ngang, nhãn ở trên
      // JSON hợp lệ → lưu thành cấu trúc thật (round-trip đẹp); còn lại giữ nguyên chuỗi.
      textareaInput(field, { value: val, onInput: (v) => { this.cfg[f.key] = coerceTextareaValue(v); notifyDependents(); } });
    } else if (f.type === "select" && f.options) {
      selectInput(field, {
        value: val || f.options[0],
        options: f.options.map((o) => ({ value: o, label: optionLabel(o, f.optionLabels) })),
        onChange: (v) => {
          this.cfg[f.key] = v;
          notifyDependents();
          // AC2/AC3 — chọn xong badge nguồn gốc phải đổi ngay (select là sự kiện rời rạc, vẽ lại cả
          // panel không mất focus như ô gõ chữ liên tục).
          if (merged) this.renderBody();
        },
      });
    } else if (f.type === "icon-pick") {
      renderIconPickerControl({ host: field, value: val, onChange: (icon) => { this.cfg[f.key] = icon; notifyDependents(); } });
    } else if (f.type === "number") {
      textInput(field, { value: val, type: "number", onInput: (v) => (this.cfg[f.key] = v === "" ? "" : Number(v)) });
    } else if (f.type === "vault-image") {
      const wrap = field.createDiv({ cls: "pd-cfg-inline" });
      const inp = textInput(wrap, { value: val, placeholder: "tên-anh.png hoặc https://…", onInput: (v) => (this.cfg[f.key] = v) });
      const btn = wrap.createDiv({ cls: "pd-cfg-iconbtn", attr: { role: "button", "aria-label": "Chọn ảnh trong vault" } });
      setIcon(btn, "image");
      btn.onclick = () => new ImageSuggestModal(this.app, (path) => { this.cfg[f.key] = path; inp.value = path; }).open();
    } else if (f.type === "property-suggest") {
      this.renderPropertySuggestField(field, f, val, () => {
        notifyDependents();
        // AC2/AC3 — badge nguồn gốc phải đổi ngay theo lựa chọn mới (dropdown cột thật là sự kiện
        // rời rạc — nhánh gõ chữ tạm thời khi lỗi/đang nạp hiếm gặp, chấp nhận vẽ lại theo cùng đường).
        if (merged) this.renderBody();
      });
    } else if (f.type === "value-suggest") {
      suggestInput(() => collectPropertyValues(this.app, `${(this.cfg[f.valueOfField || ""] ?? "") as string}`, 50));
    } else if (f.type === "folder-suggest") {
      suggestInput(() => collectFolderPaths(this.app));
    } else if (f.type === "tag-suggest") {
      suggestInput(() => [...collectTags(this.app)]);
    } else if (f.type === "file-suggest") {
      // S20.4 (AC1) — loại file gợi ý do field tự khai (`suggestExt`); AC4 — gợi ý chỉ trợ giúp,
      // ô vẫn là text thật nên gõ tay thư mục vẫn lưu.
      suggestInput(() => (f.suggestExt === "md" ? collectMdFilePaths : collectBaseFilePaths)(this.app));
    } else {
      textInput(field, { value: val, placeholder: f.placeholder, onInput: (v) => (this.cfg[f.key] = v) });
    }
  }

  /**
   * S21.4 (AC1-4/AC6) — field property-suggest (titleProp/statusProp/coverProp/dateProp/
   * groupProp/"property"): CỘT THẬT của nguồn, dropdown thay ô gõ tay. Ba trạng thái, mỗi cái xử
   * lý KHÁC nhau (Dev Notes):
   *  - LỖI đọc nguồn (`fieldTypesError`) → rơi về ô chữ + gợi ý toàn vault như cũ, kèm lý do
   *    (AC4) — không cụt đường chỉ vì không đọc nổi schema.
   *  - CHƯA NẠP xong (`fieldTypes === undefined`) → nói rõ đang nạp, KHÔNG hiện dropdown rỗng
   *    (AC3 — dropdown rỗng lúc này trông y hệt "nguồn không có cột nào"); `refreshAfterTypes()`
   *    tự vẽ lại khi nạp xong.
   *  - ĐÃ NẠP → dropdown dựng từ `propertyDropdownOptions()`: luôn có "(không chọn)" (AC6), giá
   *    trị đang lưu KHÔNG có trong cột thật vẫn được GIỮ NGUYÊN làm option riêng, đánh dấu rõ
   *    (AC2 — "điểm chết người": <select> mà value không nằm trong options thì trình duyệt tự
   *    hiện option đầu, bấm Lưu là cột bị đổi mà không ai bấm gì).
   */
  private renderPropertySuggestField(
    field: HTMLElement,
    f: WidgetField,
    val: string,
    notifyDependents: () => void
  ): void {
    this.ensureFieldTypes();
    // LỖI đọc nguồn → ô chữ + gợi ý toàn vault, kèm lý do (AC4 — không cụt đường).
    if (this.fieldTypesError) {
      fieldHint(field, `Không đọc được cột của nguồn (${this.fieldTypesError}) — dùng ô chữ tạm thời.`);
      const inp = textInput(field, { value: val, placeholder: f.placeholder, onInput: (v) => { this.cfg[f.key] = v; notifyDependents(); } });
      new ListInputSuggest(this.app, inp, () => collectPropertyKeys(this.app), (v) => {
        inp.value = v;
        this.cfg[f.key] = v;
        notifyDependents();
      });
      return;
    }
    // CHƯA NẠP → nói rõ, ô chữ khoá (AC3 — KHÔNG dropdown rỗng, trông y "nguồn không có cột nào").
    if (!this.fieldTypes) {
      fieldHint(field, "Đang nạp danh sách cột của nguồn…");
      textInput(field, { value: val, disabled: true });
      return;
    }
    // ĐÃ NẠP → dropdown cột thật. propertyDropdownOptions(val, ...) GIỮ giá trị đang lưu làm option
    // riêng nếu không còn trong nguồn (AC2 — chống bẫy <select> tự đổi option đầu khi value lạ).
    const known = Object.keys(this.fieldTypes);
    const options = propertyDropdownOptions(val, known, { slot: slotRoleOf(f.key), fields: this.fieldMeta ?? {} });
    selectInput(field, { value: val, options, onChange: (v) => { this.cfg[f.key] = v; notifyDependents(); } });
    // Ô trống mà widget dùng tên mặc định cứng không có trong nguồn → nói rõ + gợi ý cột đúng nhóm, một chạm để dùng.
    const sug = suggestForSlot({ key: f.key, label: f.label, placeholder: f.placeholder, value: val }, known, { fields: this.fieldMeta ?? {} });
    if (sug) {
      fieldHint(field, `Để trống thì widget tìm cột «${sug.missing}» — nguồn không có cột này nên số liệu sẽ trống.`);
      if (sug.suggest) {
        const pick = sug.suggest;
        const btn = field.createEl("button", { cls: "pd-sug-apply", text: `Dùng «${pick}»` });
        btn.addEventListener("click", () => { this.cfg[f.key] = pick; notifyDependents(); this.renderBody(); });
      }
    }
  }

  /**
   * S21.4 (AC1/AC5) — `visibleProps`: chọn NHIỀU cột thật của nguồn, THỨ TỰ CÓ NGHĨA (thứ tự cột
   * hiển thị — Dev Notes). Định dạng lưu KHÔNG đổi: vẫn chuỗi ngăn phẩy qua `stringifyCommaList()`
   * (nhiều chỗ đọc bằng `stringList()`/`split(",")`) — control chỉ đổi CÁCH NHẬP, không đổi CÁCH
   * LƯU. Bắt chước khuôn renderPercentItemsField() (chip + Thêm/Xoá) — KHÔNG dùng checkbox tĩnh:
   * đọc checkbox theo thứ tự layout sẽ SẮP LẠI lựa chọn của người dùng, đúng điểm dễ trượt AC4.
   */
  private renderPropertyMultiField(container: HTMLElement, f: WidgetField, savedView?: SavedViewDef): void {
    const lblRow = container.createDiv({ cls: "pd-config-section-label pd-cfg-lbl-row" });
    lblRow.createSpan({ text: f.label });
    // S21.5 (AC1/AC2) — visibleProps: field DUY NHẤT dạng property-multi-suggest trong 8 field hoà.
    // Provenance tính RIÊNG (không đợi `this.fieldTypes` nạp xong) vì đây chỉ đọc cfg/View, không
    // đọc cột thật của nguồn.
    const merged = savedView ? mergeViewField(f.key, this.cfg, savedView.config) : undefined;
    if (merged && savedView) this.renderMergeProvenance(lblRow, merged.source, savedView, f.key);
    const notifyDependents = () => {
      if (this.watchedKeys.has(f.key)) this.renderBody();
    };
    this.ensureFieldTypes();

    if (this.fieldTypesError) {
      // AC4 — rơi về ô chữ + gợi ý toàn vault như cũ, kèm lý do.
      container
        .createDiv({ cls: "pd-config-hint is-err" })
        .setText(`Không đọc được cột của nguồn (${this.fieldTypesError}) — dùng ô chữ tạm thời.`);
      // AC1 — kể cả nhánh lỗi vẫn hiện GIÁ TRỊ HOÀ (merged.value), không phải this.cfg trần.
      const val = displayFieldValue(merged ? merged.value : this.cfg[f.key]);
      new Setting(container).addText((t) => {
        if (f.placeholder) t.setPlaceholder(f.placeholder);
        t.setValue(val).onChange((v) => {
          this.cfg[f.key] = v;
          notifyDependents();
          if (merged) this.renderBody();
        });
        new ListInputSuggest(this.app, t.inputEl, () => collectPropertyKeys(this.app), (v) => {
          t.setValue(v);
          this.cfg[f.key] = v;
          notifyDependents();
          if (merged) this.renderBody();
        });
      });
      return;
    }

    const host = container.createDiv({ cls: "pd-propmulti" });
    const known = this.fieldTypes ? Object.keys(this.fieldTypes) : [];
    // S21.5 (AC1/AC4) — thừa hưởng (view/default): đọc GIÁ TRỊ HOÀ, KHÔNG this.cfg trần và KHÔNG
    // ghi ngược vào cfg ở đây (AC4) — chỉ đọc để hiện. Đã override (widget tự khai visibleProps) →
    // đọc thẳng cfg như cũ (đường cũ, không đổi khi không bind View — AC6).
    const read = (): string[] => {
      if (savedView) {
        const m = mergeViewField(f.key, this.cfg, savedView.config);
        return (m.value as string[] | undefined) ?? [];
      }
      return parseCommaList(this.cfg[f.key]);
    };
    const write = (list: string[]) => {
      this.cfg[f.key] = stringifyCommaList(list);
      notifyDependents();
      // AC2/AC3 — sau khi người dùng thêm/xoá cột, badge nguồn gốc phải cập nhật ngay (vẽ lại cả
      // panel để tính lại merge từ cfg mới, không dùng `merged` đóng băng lúc mở panel).
      if (savedView) this.renderBody();
      else paint();
    };

    const paint = () => {
      host.empty();
      if (!this.fieldTypes) host.createDiv({ cls: "pd-config-hint", text: "Đang nạp danh sách cột của nguồn…" });
      const selected = read();
      if (!selected.length) host.createDiv({ cls: "pd-config-hint", text: "Chưa chọn cột nào." });
      // AC2 (cùng lý do áp cho property-suggest) — cột đang lưu nhưng KHÔNG còn trong nguồn vẫn
      // phải hiện + đánh dấu, KHÔNG lọc bỏ trước khi vẽ (lọc trước = âm thầm mất mục khi vẽ lại).
      selected.forEach((key, i) => {
        const stale = !!this.fieldTypes && !known.includes(key);
        const row = host.createDiv({ cls: "pd-pm-row" + (stale ? " is-stale" : "") });
        setIcon(row.createSpan({ cls: "pd-pm-grip", attr: { "aria-hidden": "true" } }), "grip-vertical");
        row.createSpan({ cls: "pd-pm-key", text: key });
        if (stale) row.createSpan({ cls: "pd-pm-hint", text: "(không còn trong nguồn)" });
        const tools = row.createDiv({ cls: "pd-pm-tools" });
        const remove = tools.createDiv({ cls: "pd-navbtn is-danger", attr: { "aria-label": "Bỏ cột", role: "button" } });
        setIcon(remove, "x");
        remove.onclick = () => write(selected.filter((_, idx) => idx !== i));
      });

      const addRow = host.createDiv({ cls: "pd-pm-add" });
      if (this.fieldTypes) {
        const remaining = known.filter((k) => !selected.includes(k));
        if (remaining.length) {
          let pick = remaining[0];
          const sel = addRow.createEl("select", { cls: "pd-pm-add-select" });
          remaining.forEach((k) => sel.createEl("option", { value: k, text: k }));
          sel.value = pick;
          sel.addEventListener("change", () => (pick = sel.value));
          const addBtn = addRow.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
          setIcon(addBtn.createSpan(), "plus");
          addBtn.createSpan({ text: "Thêm cột" });
          addBtn.onclick = () => write([...selected, pick]);
        }
      } else {
        const input = addRow.createEl("input", { cls: "pd-pm-add-input", attr: { type: "text", placeholder: "tên cột" } });
        const addBtn = addRow.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
        setIcon(addBtn.createSpan(), "plus");
        addBtn.createSpan({ text: "Thêm cột" });
        addBtn.onclick = () => {
          const v = input.value.trim();
          if (!v) return;
          input.value = "";
          write([...selected, v]);
        };
      }
    };
    paint();
  }

  private save(): void {
    if (this.jsonEl) {
      try {
        this.cfg = JSON.parse(this.jsonEl.value) as Record<string, unknown>;
      } catch (e) {
        new Notice("JSON không hợp lệ: " + (e as Error).message);
        return;
      }
    }
    // AC2 (S17.6, AD-12 R13) — CHẶN NGAY LÚC CẤU HÌNH: đang gộp ≥2 chỉ số khác unit đã biết thì
    // không cho lưu — kiểm TRƯỚC khi gọi callback lưu/đóng modal bên dưới, vì đây là chỗ DUY
    // NHẤT mọi đường lưu widget đều đi qua. Cảnh báo lúc RENDER là đã muộn: người dùng lỡ lưu
    // rồi mới thấy, có thể đã đọc số sai và ra quyết định theo nó (điểm dễ trượt #2 của story).
    const unitConflict = this.measureUnitConflict();
    if (unitConflict.length) {
      new Notice(
        `Không lưu được: các chỉ số đang khác đơn vị (${unitConflict.join(", ")}). Sửa lại cùng đơn vị hoặc bớt bớt chỉ số trước khi lưu.`
      );
      return;
    }
    void this.onSave(this.cfg, this.def.type); attachPickedEntity(this.store, this.cfg, this.attachOnSave);
    this.close();
  }

  onClose(): void {
    // Đóng bằng Esc / bấm ra ngoài khi còn thay đổi chưa kịp lưu → lưu nốt (trừ khi vừa xoá widget).
    if (this.saveTimer && !this.deleted) this.autoSave();
    this.preview?.destroy();
    this.contentEl.empty();
  }
}
