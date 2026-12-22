// MS — modal Sửa cấu hình 1 widget. Panel "Dữ liệu" → widget-data-panel.ts, ô chọn cột → widget-property-fields.ts (class giữ state, đưa cho hàm tách qua widget-config-host.ts).
import { CARD_STYLE_FIELDS, sourceFilterField } from "../widgets/card-override";
import { optionLabel } from "../option-labels";
import { App, Menu, Notice, Setting, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { hasBinding, WidgetDef, WidgetField, WidgetRegistry } from "../registry";
import { SavedViewDef } from "../types";
import type { DashboardStore } from "../store";
import { CollectionViewType, DataSpec, MeasureAgg } from "../data/source-types";
import { PropType, suggestKeys } from "../data/field-types";
import { checkUnitCompatible } from "../data/entity-schema";
import { effectiveFields, effectiveSchemasFor } from "../data/effective-schema";
import { bindEntityToConfig, resolveFieldTypesSource } from "../data/source-binding";
import { type FieldMeta } from "../widgets/prop-roles";
import { coerceTextareaValue, displayFieldValue } from "../config-fields";
import { fieldHint, fieldShell, selectInput, textareaInput, textInput, toggleField } from "../config-field-kit";
import { deriveDataSpec } from "../store";
import { CollectionService } from "../data/collection-service";
import { SourceWizardModal } from "../source-wizard";
import { entityIdOf } from "../data/entity-identity";
import { isSourceField } from "../data/source-summary";
import { countWidgetsUsingCollection } from "../data/entity-usage";
import { isFieldVisibleForView, resolveViewType } from "../data/view-visibility";
import { mergeViewField, VIEW_MERGE_FIELD_KEYS } from "../data/view-merge";
import { collectBaseFilePaths, collectFolderPaths, collectMdFilePaths, collectPropertyKeys, collectPropertyValues, collectTags, ListInputSuggest, resetSuggestCache } from "../views/suggest-utils";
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
import { mountRelationPicker } from "./relation-field-picker";
import { renderDataPanel } from "./widget-data-panel";
import { renderMergeProvenance, renderPropertyMultiField, renderPropertySuggestField } from "./widget-property-fields";
import type { WidgetConfigHost } from "./widget-config-host";
import { vt } from "../i18n";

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
export class WidgetConfigModal extends PdModal implements WidgetConfigHost {
  cfg: Record<string, unknown>;
  private jsonEl?: HTMLTextAreaElement;
  watchedKeys: Set<string>;
  private dataService: CollectionService;
  /** S10.2 — kiểu field suy từ dữ liệu thật; `undefined` = chưa nạp xong → KHÔNG khoá phép tính nào. */
  fieldTypes?: Record<string, PropType>;
  /** S17.6 — unit từng field, song song fieldTypes (AC2/AC5). */
  fieldUnits?: Record<string, string | undefined>;
  /** Role + type từng cột theo EntitySchema (ADR-0003) — picker property dc-* gắn nhãn/xếp nhóm theo đây. */
  fieldMeta?: Record<string, FieldMeta>;
  /** Nguồn đang chờ nạp xong để vẽ lại (một lời hẹn cho mỗi nguồn). */
  private awaitingSchema?: unknown;
  /** Vì sao không suy được kiểu — hiện thẳng trong panel thay vì để người dùng đoán. */
  fieldTypesError?: string;
  /** Đã hẹn vẽ lại khi rời ô chưa (tránh gắn nhiều listener). */
  private pendingTypeRender = false;

  constructor(
    app: App,
    public def: WidgetDef,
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
    public store?: DashboardStore,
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
  fieldAggs?: Record<string, MeasureAgg | undefined>;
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
  changed(): void {
    this.preview?.refresh();
    this.footer?.setStatus(vt("Đang lưu…"));
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.autoSave(), 600);
  }

  /** Lưu không đóng cửa sổ; vướng điều kiện chặn lưu thì báo ngay ở chân. */
  private autoSave(): boolean {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    const conflict = this.measureUnitConflict();
    if (conflict.length) { this.footer?.setStatus(vt("Chưa lưu: chỉ số khác đơn vị ({v0})", { v0: conflict.join(", ") })); return false; }
    void this.onSave(this.cfg, this.def.type); attachPickedEntity(this.store, this.cfg, this.attachOnSave);
    this.footer?.setStatus(vt("Đã lưu tự động"));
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
      contentEl.createEl("p", { cls: "pd-config-hint", text: vt("Widget này cấu hình bằng JSON:") });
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
  renderBody(): void {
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
      this.renderSectionKick(this.bodyEl, vt("Nguồn dữ liệu"));
      renderSourceSummary(this.bodyEl, collectionId, this.sourceCtx());
      // S22.2 (AC4): view picker CÙNG nhánh `if (boundToEntity && collectionId)` với renderSourceSummary.
      renderViewPicker(this.bodyEl, collectionId, this.sourceCtx());
      if (bindable) this.renderConnectSourceButton(this.bodyEl, this.bodyEl.querySelector<HTMLElement>(".pd-source-summary"));
      // 3 · Hiển thị — AC2: ẩn field nguồn phẳng khi đã bind (trơ vì collectionId thắng, AD-12 R8).
      this.bodyEl.createDiv({ cls: "pd-config-divider" });
      this.renderSectionKick(this.bodyEl, vt("Hiển thị"));
      if (this.def.data) renderDataPanel(this, this.bodyEl);
      this.renderFieldGroup(this.bodyEl, dataFields.filter((f) => !isSourceField(f.key)), fields);
      // 4 · Sắp xếp & giới hạn
      if (sortFields.length) {
        this.bodyEl.createDiv({ cls: "pd-config-divider" });
        this.renderSectionKick(this.bodyEl, vt("Sắp xếp & giới hạn"));
        this.renderFieldGroup(this.bodyEl, sortFields, fields);
      }
      return;
    }

    // Widget CHƯA bind Entity (cũ) — giữ NGUYÊN hành vi: nút kết nối + field nguồn phẳng, không
    // đánh số (không có mục Nguồn/View để dẫn). AC3/S20.3 không vỡ.
    if (bindable) this.renderConnectSourceButton(this.bodyEl);
    if (this.def.data) renderDataPanel(this, this.bodyEl);
    this.renderFieldGroup(this.bodyEl, dataFields.filter((f) => !isSourceField(f.key)), fields);
    if (sortFields.length) {
      this.bodyEl.createDiv({ cls: "pd-config-divider" });
      this.bodyEl.createDiv({ cls: "pd-config-section-label", text: vt("Sắp xếp & giới hạn") });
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
        new Notice(vt("Đã áp dụng nguồn: {name}", { name }));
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
      new Notice(vt("Đã chọn Entity: {name}", { name: collection.name }));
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
      const change = card.createEl("button", { cls: "pd-source-summary-change", text: vt("Đổi nguồn") });
      change.onclick = (e) => {
        const menu = new Menu();
        menu.addItem((i) => i.setTitle(vt("Dùng Entity có sẵn…")).setIcon("list").onClick(openPicker));
        menu.addItem((i) => i.setTitle(vt("Tạo nguồn mới…")).setIcon("database").onClick(openWizard));
        menu.showAtMouseEvent(e);
      };
      row.remove();
      return;
    }
    // Nút 1 — dùng Entity đã có. Chỉ hiện khi có store để liệt kê.
    if (this.store) {
      const pickBtn = row.createEl("button", { cls: "pd-config-connect-btn pd-config-connect-existing" });
      setIcon(pickBtn.createSpan({ cls: "pd-config-connect-ic" }), "list");
      pickBtn.createSpan({ text: vt("Dùng Entity có sẵn…") });
      pickBtn.onclick = openPicker;
    }
    // Nút 2 — tạo nguồn mới. LUÔN hiện, kể cả vault mới chưa có Entity nào (không cụt đường).
    const newBtn = row.createEl("button", { cls: "pd-config-connect-btn pd-config-connect-new" });
    setIcon(newBtn.createSpan({ cls: "pd-config-connect-ic" }), "database");
    newBtn.createSpan({ text: this.store ? vt("Tạo nguồn mới…") : vt("Kết nối nguồn dữ liệu…") });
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
  currentSpec(): DataSpec {
    const s = this.cfg.dataSpec;
    return s && typeof s === "object" ? (s as DataSpec) : (deriveDataSpec(this.cfg) as DataSpec);
  }

  /** Ghi spec MỚI vào config (bất biến); `rerender` khi thay đổi làm đổi bộ control đang hiện. */
  applySpec(next: DataSpec, rerender = false): void {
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

  addPropertyInput(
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
   * Đồng bộ kiểu Field của panel từ Schema hiệu lực của Entity (data/effective-schema.ts — nơi DUY NHẤT
   * hoà khai tay → kho công bố → suy từ mẫu, nạp và cache). Gọi được mỗi lượt vẽ: luôn theo Entity đang
   * gắn. `fieldTypes === undefined` = đang nạp (không khoá phép tính nào); không nạp được → `fieldTypesError`
   * có lý do, không bao giờ để cả hai cùng trống mãi (gate verify:effective-schema, field-types-source).
   */
  ensureFieldTypes(): void {
    this.fieldTypes = undefined; this.fieldUnits = undefined; this.fieldAggs = undefined; this.fieldMeta = undefined;
    // Nguồn riêng thắng; chưa có thì mượn nguồn của widget khác trên dashboard (control bộ lọc).
    const resolved = resolveFieldTypesSource(this.cfg, this.store, this.fallbackSourceCfg);
    const entity = resolved.error === undefined ? this.store?.getCollection(resolved.collectionId) : undefined;
    if (!entity) return void (this.fieldTypesError = resolved.error ?? vt("Entity không tồn tại"));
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
    if (!fields.length) this.fieldTypesError = vt("nguồn đọc được nhưng không có field nào");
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
   * S17.6 (AD-12 R13, AC2) — các "Chỉ số" (measure) ĐANG cấu hình có khác `unit` ĐÃ BIẾT không.
   * Chỉ xét khi widget cho phép ≥2 measure (`cap.measures[1] > 1`) VÀ đang thật sự cấu hình ≥2
   * measure — 1 measure thì không có gì để so. `fieldUnits` CHƯA nạp xong (`undefined`) → field
   * coi như "chưa biết unit" (`checkUnitCompatible` tự bỏ qua, AC4) — KHÔNG chặn nhầm trước khi
   * dữ liệu về, cùng tinh thần "chưa biết thì không khoá" đã dùng cho kiểu field (availableAggsFor,
   * data-panel.ts). Trả mảng RỖNG = không xung đột; khác rỗng = danh sách unit đang đụng nhau,
   * dùng cả để hiện cảnh báo (renderDataPanel) lẫn CHẶN lưu (save()).
   */
  measureUnitConflict(): string[] {
    const cap = this.def.data;
    if (!cap || cap.measures[1] <= 1) return [];
    const measures = this.currentSpec().measures ?? [];
    if (measures.length < 2) return [];
    const units = measures.map((m) => (m.prop ? this.fieldUnits?.[m.prop] : undefined));
    return checkUnitCompatible(units).conflicting;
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
      renderPropertyMultiField(this, container, f, isMergedField ? mergeSavedView : undefined);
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
      if (merged) renderMergeProvenance(this, lblRow, merged.source, mergeSavedView!, f.key);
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
    if (merged) renderMergeProvenance(this, lblRow, merged.source, mergeSavedView!, f.key);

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
      const inp = textInput(wrap, { value: val, placeholder: vt("tên-anh.png hoặc https://…"), onInput: (v) => (this.cfg[f.key] = v) });
      const btn = wrap.createDiv({ cls: "pd-cfg-iconbtn", attr: { role: "button", "aria-label": vt("Chọn ảnh trong vault") } });
      setIcon(btn, "image");
      btn.onclick = () => new ImageSuggestModal(this.app, (path) => { this.cfg[f.key] = path; inp.value = path; }).open();
    } else if (f.type === "property-suggest") {
      renderPropertySuggestField(this, field, f, val, () => {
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

  private save(): void {
    if (this.jsonEl) {
      try {
        this.cfg = JSON.parse(this.jsonEl.value) as Record<string, unknown>;
      } catch (e) {
        new Notice(vt("JSON không hợp lệ: ") + (e as Error).message);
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
        vt("Không lưu được: các chỉ số đang khác đơn vị ({v0}). Sửa lại cùng đơn vị hoặc bớt bớt chỉ số trước khi lưu.", { v0: unitConflict.join(", ") })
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
