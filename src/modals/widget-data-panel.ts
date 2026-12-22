// Panel "Dữ liệu" (Phương diện / Chỉ số / Sắp xếp) của WidgetConfigModal — tách khỏi widget-config-modal.ts.
// Thân hàm giữ nguyên từ method của class; `this` → `h` (WidgetConfigHost, xem widget-config-host.ts).
import { renderDrillSetting } from "./drill-setting";
import { renderDisplaySetting } from "./display-setting";
import { renderMetricOptionsSetting } from "./metric-options-setting";
import { renderDateRangeSetting } from "./date-range-setting";
import { renderCompareSetting } from "./compare-setting";
import { renderRunningCalc } from "./running-calc-setting";
import { Setting, setIcon } from "obsidian";
import { DateGranularity, MEASURE_AGGS, MeasureAgg } from "../data/source-types";
import { addMeasure, iconFor, panelModel, removeMeasure, setBreakdown, setColumn, setDateRange, setDimension, setShowEmpty, setMeasure, setSort } from "../data/data-panel";
import { AGG_LABEL, TYPE_SAMPLE_LIMIT } from "./labels";
import { relFieldLabel, renderAddExprMeasure, renderExprMeasure, renderRelationDimHint } from "./relation-field-picker";
import type { WidgetConfigHost } from "./widget-config-host";
import { vt } from "../i18n";

const GRANULARITY_LABEL: Record<DateGranularity, string> = { day: vt("Ngày"), week: vt("Tuần"), month: vt("Tháng"), quarter: vt("Quý"), year: vt("Năm") };

export function renderDataPanel(h: WidgetConfigHost, container: HTMLElement): void {
  const cap = h.def.data!;
  h.ensureFieldTypes();
  reconcileAggs(h, cap);
  const model = panelModel(cap, h.currentSpec(), h.fieldTypes);
  container.createDiv({ cls: "pd-config-section-label", text: vt("Dữ liệu") });
  if (h.fieldTypesError) {
    container
      .createDiv({ cls: "pd-config-hint is-err" })
      .setText(vt("Chưa suy được kiểu field ({fieldTypesError}) — icon hiện \"?\" và mọi phép tính đều chọn được.", { fieldTypesError: h.fieldTypesError }));
  } else if (h.fieldTypes) {
    // S15.3: kiểu suy từ MẪU (TYPE_SAMPLE_LIMIT dòng đầu), không phải toàn bộ dữ liệu — field
    // hiếm/thêm muộn có thể chưa xuất hiện đủ trong mẫu, người dùng cần biết đây là suy đoán.
    container
      .createDiv({ cls: "pd-config-hint" })
      .setText(vt("Kiểu field suy từ {TYPE_SAMPLE_LIMIT} dòng mẫu đầu, không phải toàn bộ dữ liệu.", { TYPE_SAMPLE_LIMIT }));
  }

  if (model.dimension) {
    const dim = model.dimension;
    const setting = new Setting(container).setName(vt("Phương diện"));
    addFieldChip(setting, "dim", dim.icon ?? iconFor(undefined), relFieldLabel(h.store, dim.prop) || vt("Chọn field…")); if (h.store && typeof h.cfg.collectionId === "string") renderRelationDimHint(setting, h.store, h.cfg.collectionId, dim.prop, (k) => { h.applySpec(setDimension(h.currentSpec(), k, undefined), true); h.changed(); });
    const dimInput = h.addPropertyInput(setting, dim.prop, "status", (v) =>
      h.applySpec(setDimension(h.currentSpec(), v, dim.granularity))
    );
    // Đổi sang field NGÀY thì phải hiện "Gộp theo" — vẽ lại khi rời ô, không giật lúc đang gõ.
    dimInput.addEventListener("blur", () => {
      const next = panelModel(cap, h.currentSpec(), h.fieldTypes).dimension;
      if (next && next.showGranularity !== dim.showGranularity) h.renderBody();
    });
    if (dim.showGranularity) {
      setting.addDropdown((d) => {
        (["day", "week", "month", "quarter", "year"] as DateGranularity[]).forEach((g) => { d.addOption(g, GRANULARITY_LABEL[g]); });
        d.setValue(dim.granularity ?? "day").onChange((v) => {
          const spec = h.currentSpec();
          h.applySpec(setDimension(spec, spec.dimension?.prop ?? dim.prop, v as DateGranularity));
        });
      });
    }
    // #52 — Xem chi tiết chỉ có trên hợp đồng biểu đồ chung (chartWidget).
    if ("switchGroup" in h.def)
      renderDrillSetting(container, {
        cfg: h.cfg,
        spec: () => h.currentSpec(),
        applySpec: (next) => h.applySpec(next),
        rerender: () => h.renderBody(),
        addPropertyInput: (s, onPick) => void h.addPropertyInput(s, "", "owner", onPick),
      });
    if ("switchGroup" in h.def)
      renderDateRangeSetting(container, {
        cfg: h.cfg,
        dateFields: Object.entries(h.fieldTypes ?? {}).filter(([, ty]) => ty === "date").map(([k]) => k),
        rerender: () => h.renderBody(),
      });
    if ("switchGroup" in h.def)
      renderCompareSetting(container, { spec: () => h.currentSpec(), applySpec: (next) => h.applySpec(next), rerender: () => h.renderBody(),
        dashboard: h.store?.getActive()?.compare, hasDateField: !h.fieldTypes || Object.values(h.fieldTypes).includes("date") });
  }

  model.measures.forEach((m, i) => { if (renderExprMeasure(container, i, { store: h.store, spec: () => h.currentSpec(), apply: (n, re) => { h.applySpec(n, re); h.changed(); } })) return; // #63 AC1
    const setting = new Setting(container).setName(m.slotName ?? vt("Chỉ số"));
    // Chưa biết kiểu field (chưa nạp xong / field lạ) → availableAggs = đủ 8 phép, không khoá.
    const aggs = m.availableAggs ?? MEASURE_AGGS;
    // AC5 (S17.6) — unit CHỈ hiện trên chip (siêu dữ liệu hiển thị), KHÔNG đổi tập aggs/phép
    // tính ở trên — đúng "hiện ra khi hiển thị, không đổi cách tính".
    const unit = m.prop ? h.fieldUnits?.[m.prop] : undefined;
    const chipLabel = (m.prop ? m.displayLabel.replace(m.prop, relFieldLabel(h.store, m.prop)) : m.displayLabel) + (unit ? ` (${unit})` : "");
    addFieldChip(setting, "measure", m.icon ?? iconFor(undefined), chipLabel, AGG_LABEL[m.agg]);
    setting.addDropdown((d) => {
      aggs.forEach((a) => { d.addOption(a, AGG_LABEL[a]); });
      d.setValue(m.agg).onChange((v) =>
        h.applySpec(setMeasure(h.currentSpec(), i, { agg: v as MeasureAgg }), true)
      );
    });
    const measureInput = h.addPropertyInput(
      setting,
      m.prop ?? "",
      m.agg === "count" ? vt("(không bắt buộc)") : "amount",
      // #34 — phép gộp mặc định theo gộp của Field (Entity), người dùng vẫn đổi được ngay sau.
      (v) => h.applySpec(setMeasure(h.currentSpec(), i, h.fieldAggs?.[v] ? { prop: v, agg: h.fieldAggs[v] } : { prop: v }))
    );
    // Đổi field → đổi tập phép tính hợp lệ + nhãn/icon chip; vẽ lại khi rời ô, và CHỈ khi
    // thật sự khác (rời ô mà không sửa gì thì đừng dựng lại DOM dưới tay người dùng).
    const chipSignature = () => {
      const c = panelModel(cap, h.currentSpec(), h.fieldTypes).measures[i];
      return JSON.stringify([c?.displayLabel, c?.icon, c?.availableAggs]);
    };
    const before = chipSignature();
    measureInput.addEventListener("blur", () => {
      if (chipSignature() !== before) h.renderBody();
    });
    if (model.measures.length > cap.measures[0]) {
      setting.addExtraButton((b) =>
        b.setIcon("trash").setTooltip(vt("Xoá chỉ số")).onClick(() => h.applySpec(removeMeasure(h.currentSpec(), i, cap), true))
      );
    } if ("switchGroup" in h.def) renderRunningCalc(container, i, { spec: () => h.currentSpec(), apply: (n) => h.applySpec(n, true) }); // #60
  });

  // AC2 (S17.6, AD-12 R13) — cảnh báo NGAY TRONG panel khi các chỉ số đang khác unit đã biết;
  // đây chỉ là hiện trạng để người dùng THẤY trước — chỗ THẬT SỰ chặn là save() (không cho lưu
  // khi còn xung đột), đúng điểm dễ trượt #2: chặn lúc cấu hình, không phải cảnh báo lúc render.
  const unitConflict = h.measureUnitConflict();
  if (unitConflict.length) {
    container
      .createDiv({ cls: "pd-config-hint is-err" })
      .setText(
        vt("Các chỉ số đang khác đơn vị ({v0}) — không tự quy đổi được (AD-12), sửa lại cùng đơn vị hoặc bớt bớt trước khi lưu.", { v0: unitConflict.join(", ") })
      );
  }

  if (model.canAddMeasure) { renderAddExprMeasure(container, { store: h.store, spec: () => h.currentSpec(), apply: (n, re) => { h.applySpec(n, re); h.changed(); } });
    new Setting(container).addButton((b) =>
      b.setButtonText(vt("+ Thêm chỉ số")).onClick(() => h.applySpec(addMeasure(h.currentSpec(), cap), true))
    );
  }

  if ("switchGroup" in h.def) renderMetricOptionsSetting(container, { cfg: h.cfg, rerender: () => h.renderBody() });

  if (model.breakdown) {
    const setting = new Setting(container).setName(vt("Chi tiết theo (breakdown)"));
    addFieldChip(
      setting,
      "dim",
      model.breakdown.icon ?? iconFor(undefined),
      model.breakdown.prop || vt("Chọn field…")
    );
    h.addPropertyInput(setting, model.breakdown.prop, "priority", (v) =>
      h.applySpec(setBreakdown(h.currentSpec(), v || undefined))
    );
  }

  const col = model.column, colSet = col && new Setting(container).setName(vt("Cột (ma trận)")); // #38 Ma trận
  if (col && colSet) { addFieldChip(colSet, "dim", col.icon ?? iconFor(undefined), col.prop || vt("Chọn field…")); h.addPropertyInput(colSet, col.prop, "priority", (v) => h.applySpec(setColumn(h.currentSpec(), v || undefined))); }
  if (model.dimension?.showGranularity) renderDateRangeControl(h, container);

  const spec = h.currentSpec();
  const isDateDim = !!spec.dimension?.granularity;
  const sortSetting = new Setting(container).setName(vt("Sắp xếp"));
  sortSetting.addDropdown((d) => {
    d.addOption("measure", vt("Theo chỉ số"));
    d.addOption("dimension", vt("Theo phương diện"));
    d.setValue(spec.sort?.by ?? (isDateDim ? "dimension" : "measure")).onChange((v) => {
      const cur = h.currentSpec();
      const dir = cur.sort?.dir ?? (isDateDim ? "asc" : "desc");
      h.applySpec(setSort(cur, v === "dimension" ? { by: "dimension", dir } : { by: "measure", measureIndex: 0, dir }));
    });
  });
  sortSetting.addDropdown((d) => {
    d.addOption("desc", vt("Giảm dần"));
    d.addOption("asc", vt("Tăng dần"));
    d.setValue(spec.sort?.dir ?? (isDateDim ? "asc" : "desc")).onChange((v) => {
      const cur = h.currentSpec();
      const by = cur.sort?.by ?? (isDateDim ? "dimension" : "measure");
      const dir = v as "asc" | "desc";
      h.applySpec(setSort(cur, by === "dimension" ? { by, dir } : { by: "measure", measureIndex: 0, dir }));
    });
  });

  new Setting(container)
    .setName(vt("Hiện nhóm rỗng"))
    .setDesc(vt("Mặc định ẩn nhóm không có giá trị số (không áp dụng cho phép Đếm)."))
    .addToggle((t) =>
      t.setValue(!!spec.showEmpty).onChange((v) => h.applySpec(setShowEmpty(h.currentSpec(), v)))
    );

  renderDisplaySetting(container, {
    spec: () => h.currentSpec(),
    applySpec: (next) => h.applySpec(next),
    rerender: () => h.renderBody(),
  });

  container.createDiv({ cls: "pd-config-divider" });
}

/**
 * S9.4b — "Khoảng thời gian" (chỉ chart có trục ngày). Hai chế độ:
 * "N gần nhất" → `{last, unit}`; "Tất cả" → `{all:true}`. Không đụng tới thì spec KHÔNG có
 * `dateRange` và chart vẫn suy số mốc từ field `days` cũ (back-compat).
 */
function renderDateRangeControl(h: WidgetConfigHost, container: HTMLElement): void {
  const range = h.currentSpec().dateRange;
  const isAll = !!range && "all" in range;
  const last = range && "last" in range ? range : { last: 30, unit: "day" as "day" | "week" | "month" };
  const setting = new Setting(container).setName(vt("Khoảng thời gian"));
  setting.addDropdown((d) => {
    d.addOption("last", vt("N gần nhất"));
    d.addOption("all", vt("Tất cả"));
    d.setValue(isAll ? "all" : "last").onChange((v) =>
      h.applySpec(setDateRange(h.currentSpec(), v === "all" ? { all: true } : { ...last }), true)
    );
  });
  if (isAll) return;
  setting.addText((t) => {
    t.inputEl.type = "number";
    t.setValue(String(last.last)).onChange((v) => {
      const n = Math.floor(Number(v));
      if (!Number.isFinite(n) || n <= 0) return;
      h.applySpec(setDateRange(h.currentSpec(), { last: n, unit: last.unit }));
    });
  });
  setting.addDropdown((d) => {
    (["day", "week", "month"] as DateGranularity[]).forEach((g) => { d.addOption(g, GRANULARITY_LABEL[g]); });
    d.setValue(last.unit).onChange((v) => {
      const cur = h.currentSpec().dateRange;
      const n = cur && "last" in cur ? cur.last : last.last;
      h.applySpec(setDateRange(h.currentSpec(), { last: n, unit: v as "day" | "week" | "month" }));
    });
  });
}

/**
 * Chip kiểu Looker: badge phép tính (chỉ số) + icon theo kiểu field + tên field.
 * Bấm chip mở/đóng các control gốc (ô property, dropdown phép tính) nằm cùng hàng.
 */
function addFieldChip(
  setting: Setting,
  role: "dim" | "measure",
  icon: string,
  label: string,
  badge?: string
): void {
  setting.controlEl.addClass("pd-fchip-ctl");
  const chip = setting.controlEl.createEl("button", {
    cls: `pd-fchip pd-fchip-${role}`,
    attr: { type: "button", "aria-label": vt("Đổi field") },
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
function reconcileAggs(h: WidgetConfigHost, cap: import("../data/data-panel").DataCapability): void {
  if (!h.fieldTypes) return;
  let spec = h.currentSpec();
  if (!spec.measures?.length) return;
  let changed = false;
  panelModel(cap, spec, h.fieldTypes).measures.forEach((m, i) => {
    const allowed = m.availableAggs;
    if (!allowed || allowed.includes(m.agg)) return;
    spec = setMeasure(spec, i, { agg: allowed[0] });
    changed = true;
  });
  if (changed) h.cfg.dataSpec = spec;
}
