// Ô chọn cột thật của nguồn (property-suggest / property-multi-suggest) + badge nguồn gốc View của WidgetConfigModal —
// tách khỏi widget-config-modal.ts. Thân hàm giữ nguyên từ method của class; `this` → `h` (WidgetConfigHost).
import { Setting, setIcon } from "obsidian";
import { WidgetField } from "../registry";
import { SavedViewDef } from "../types";
import { slotRoleOf } from "../widgets/prop-roles";
import { displayFieldValue, parseCommaList, propertyDropdownOptions, stringifyCommaList, suggestForSlot } from "../config-fields";
import { fieldHint, selectInput, textInput } from "../config-field-kit";
import { mergeViewField, type ViewFieldSource } from "../data/view-merge";
import { collectPropertyKeys, ListInputSuggest } from "../views/suggest-utils";
import type { WidgetConfigHost } from "./widget-config-host";
import { vt } from "../i18n";

/**
 * S21.5 (AC2/AC3) — badge nguồn gốc cạnh nhãn field + nút "Trả về theo View" khi field đang
 * override (đối xứng với renderProvenance() của EditEntitySchemaModal, class riêng `.pd-cfg-*`
 * theo yêu cầu story). `source==="default"` → KHÔNG vẽ gì (AC2: "thật sự trống").
 */
export function renderMergeProvenance(h: WidgetConfigHost, host: HTMLElement, source: ViewFieldSource, savedView: SavedViewDef, key: string): void {
  if (source === "default") return;
  const row = host.createDiv({ cls: "pd-cfg-prov" });
  if (source === "override") {
    row.createSpan({ cls: "pd-cfg-badge is-override", text: vt("Riêng widget") });
    const reset = row.createDiv({ cls: "pd-cfg-prov-reset", attr: { role: "button", "aria-label": vt("Trả về theo View"), title: vt("Trả về theo View") } });
    setIcon(reset, "rotate-ccw");
    // AC3 (chiều "trả về") — xoá hẳn ghi đè của widget, quay lại thừa hưởng từ View.
    reset.onclick = () => {
      delete h.cfg[key];
      h.renderBody();
    };
  } else {
    row.createSpan({ cls: "pd-cfg-badge is-view", text: vt("Từ View \"{name}\"", { name: savedView.name }) });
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
export function renderPropertySuggestField(
  h: WidgetConfigHost, field: HTMLElement,
  f: WidgetField,
  val: string,
  notifyDependents: () => void
): void {
  h.ensureFieldTypes();
  // LỖI đọc nguồn → ô chữ + gợi ý toàn vault, kèm lý do (AC4 — không cụt đường).
  if (h.fieldTypesError) {
    fieldHint(field, vt("Không đọc được cột của nguồn ({fieldTypesError}) — dùng ô chữ tạm thời.", { fieldTypesError: h.fieldTypesError }));
    const inp = textInput(field, { value: val, placeholder: f.placeholder, onInput: (v) => { h.cfg[f.key] = v; notifyDependents(); } });
    new ListInputSuggest(h.app, inp, () => collectPropertyKeys(h.app), (v) => {
      inp.value = v;
      h.cfg[f.key] = v;
      notifyDependents();
    });
    return;
  }
  // CHƯA NẠP → nói rõ, ô chữ khoá (AC3 — KHÔNG dropdown rỗng, trông y "nguồn không có cột nào").
  if (!h.fieldTypes) {
    fieldHint(field, vt("Đang nạp danh sách cột của nguồn…"));
    textInput(field, { value: val, disabled: true });
    return;
  }
  // ĐÃ NẠP → dropdown cột thật. propertyDropdownOptions(val, ...) GIỮ giá trị đang lưu làm option
  // riêng nếu không còn trong nguồn (AC2 — chống bẫy <select> tự đổi option đầu khi value lạ).
  const known = Object.keys(h.fieldTypes);
  const options = propertyDropdownOptions(val, known, { slot: slotRoleOf(f.key), fields: h.fieldMeta ?? {} });
  selectInput(field, { value: val, options, onChange: (v) => { h.cfg[f.key] = v; notifyDependents(); } });
  // Ô trống mà widget dùng tên mặc định cứng không có trong nguồn → nói rõ + gợi ý cột đúng nhóm, một chạm để dùng.
  const sug = suggestForSlot({ key: f.key, label: f.label, placeholder: f.placeholder, value: val }, known, { fields: h.fieldMeta ?? {} });
  if (sug) {
    fieldHint(field, vt("Để trống thì widget tìm cột «{missing}» — nguồn không có cột này nên số liệu sẽ trống.", { missing: sug.missing }));
    if (sug.suggest) {
      const pick = sug.suggest;
      const btn = field.createEl("button", { cls: "pd-sug-apply", text: vt("Dùng «{pick}»", { pick }) });
      btn.addEventListener("click", () => { h.cfg[f.key] = pick; notifyDependents(); h.renderBody(); });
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
export function renderPropertyMultiField(h: WidgetConfigHost, container: HTMLElement, f: WidgetField, savedView?: SavedViewDef): void {
  const lblRow = container.createDiv({ cls: "pd-config-section-label pd-cfg-lbl-row" });
  lblRow.createSpan({ text: f.label });
  // S21.5 (AC1/AC2) — visibleProps: field DUY NHẤT dạng property-multi-suggest trong 8 field hoà.
  // Provenance tính RIÊNG (không đợi `h.fieldTypes` nạp xong) vì đây chỉ đọc cfg/View, không
  // đọc cột thật của nguồn.
  const merged = savedView ? mergeViewField(f.key, h.cfg, savedView.config) : undefined;
  if (merged && savedView) renderMergeProvenance(h, lblRow, merged.source, savedView, f.key);
  const notifyDependents = () => {
    if (h.watchedKeys.has(f.key)) h.renderBody();
  };
  h.ensureFieldTypes();

  if (h.fieldTypesError) {
    // AC4 — rơi về ô chữ + gợi ý toàn vault như cũ, kèm lý do.
    container
      .createDiv({ cls: "pd-config-hint is-err" })
      .setText(vt("Không đọc được cột của nguồn ({fieldTypesError}) — dùng ô chữ tạm thời.", { fieldTypesError: h.fieldTypesError }));
    // AC1 — kể cả nhánh lỗi vẫn hiện GIÁ TRỊ HOÀ (merged.value), không phải h.cfg trần.
    const val = displayFieldValue(merged ? merged.value : h.cfg[f.key]);
    new Setting(container).addText((t) => {
      if (f.placeholder) t.setPlaceholder(f.placeholder);
      t.setValue(val).onChange((v) => {
        h.cfg[f.key] = v;
        notifyDependents();
        if (merged) h.renderBody();
      });
      new ListInputSuggest(h.app, t.inputEl, () => collectPropertyKeys(h.app), (v) => {
        t.setValue(v);
        h.cfg[f.key] = v;
        notifyDependents();
        if (merged) h.renderBody();
      });
    });
    return;
  }

  const host = container.createDiv({ cls: "pd-propmulti" });
  const known = h.fieldTypes ? Object.keys(h.fieldTypes) : [];
  // S21.5 (AC1/AC4) — thừa hưởng (view/default): đọc GIÁ TRỊ HOÀ, KHÔNG h.cfg trần và KHÔNG
  // ghi ngược vào cfg ở đây (AC4) — chỉ đọc để hiện. Đã override (widget tự khai visibleProps) →
  // đọc thẳng cfg như cũ (đường cũ, không đổi khi không bind View — AC6).
  const read = (): string[] => {
    if (savedView) {
      const m = mergeViewField(f.key, h.cfg, savedView.config);
      return (m.value as string[] | undefined) ?? [];
    }
    return parseCommaList(h.cfg[f.key]);
  };
  const write = (list: string[]) => {
    h.cfg[f.key] = stringifyCommaList(list);
    notifyDependents();
    // AC2/AC3 — sau khi người dùng thêm/xoá cột, badge nguồn gốc phải cập nhật ngay (vẽ lại cả
    // panel để tính lại merge từ cfg mới, không dùng `merged` đóng băng lúc mở panel).
    if (savedView) h.renderBody();
    else paint();
  };

  const paint = () => {
    host.empty();
    if (!h.fieldTypes) host.createDiv({ cls: "pd-config-hint", text: vt("Đang nạp danh sách cột của nguồn…") });
    const selected = read();
    if (!selected.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa chọn cột nào.") });
    // AC2 (cùng lý do áp cho property-suggest) — cột đang lưu nhưng KHÔNG còn trong nguồn vẫn
    // phải hiện + đánh dấu, KHÔNG lọc bỏ trước khi vẽ (lọc trước = âm thầm mất mục khi vẽ lại).
    selected.forEach((key, i) => {
      const stale = !!h.fieldTypes && !known.includes(key);
      const row = host.createDiv({ cls: "pd-pm-row" + (stale ? " is-stale" : "") });
      setIcon(row.createSpan({ cls: "pd-pm-grip", attr: { "aria-hidden": "true" } }), "grip-vertical");
      row.createSpan({ cls: "pd-pm-key", text: key });
      if (stale) row.createSpan({ cls: "pd-pm-hint", text: vt("(không còn trong nguồn)") });
      const tools = row.createDiv({ cls: "pd-pm-tools" });
      const remove = tools.createDiv({ cls: "pd-navbtn is-danger", attr: { "aria-label": vt("Bỏ cột"), role: "button" } });
      setIcon(remove, "x");
      remove.onclick = () => write(selected.filter((_, idx) => idx !== i));
    });

    const addRow = host.createDiv({ cls: "pd-pm-add" });
    if (h.fieldTypes) {
      const remaining = known.filter((k) => !selected.includes(k));
      if (remaining.length) {
        let pick = remaining[0];
        const sel = addRow.createEl("select", { cls: "pd-pm-add-select" });
        remaining.forEach((k) => sel.createEl("option", { value: k, text: k }));
        sel.value = pick;
        sel.addEventListener("change", () => (pick = sel.value));
        const addBtn = addRow.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
        setIcon(addBtn.createSpan(), "plus");
        addBtn.createSpan({ text: vt("Thêm cột") });
        addBtn.onclick = () => write([...selected, pick]);
      }
    } else {
      const input = addRow.createEl("input", { cls: "pd-pm-add-input", attr: { type: "text", placeholder: vt("tên cột") } });
      const addBtn = addRow.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
      setIcon(addBtn.createSpan(), "plus");
      addBtn.createSpan({ text: vt("Thêm cột") });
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
