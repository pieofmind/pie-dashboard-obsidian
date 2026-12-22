// #62 — Bộ lọc cách "Parameter": người xem đặt giá trị cho `[@tên]` trong Chỉ số biểu thức (ô nhập, thanh trượt,
// danh sách). Khai báo + mặc định nằm trong config (Dashboard, Undo/redo được); giá trị đang chọn là Trạng thái tạm
// qua ctx.setParam. Mọi giá trị đi qua validateParamValue trước khi gửi — sai thì báo khoảng, không gửi.
import type { WidgetDef } from "../registry";
import { PARAM_MAX_TEXT, rangeText, readParamDef, validateParamValue } from "../data/parameters";
import { formatEn } from "../data/format-number";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

const show = (v: number | string): string => (typeof v === "number" ? formatEn(v) : v);

export const paramControlWidget: WidgetDef = {
  type: "filter-param",
  title: vt("Bộ lọc: Parameter"),
  icon: "sliders-horizontal",
  desc: vt("Người xem đặt giá trị dùng trong trường tính toán [@tên]"),
  defaultSize: { w: 3, h: 1 },
  category: "data",
  fields: [
    { key: "label", label: vt("Nhãn"), type: "text", placeholder: vt("CPL mục tiêu") },
    { key: "paramName", label: vt("Tên Parameter (gõ [@tên] trong biểu thức)"), type: "text", placeholder: vt("CPL mục tiêu") },
    { key: "paramType", label: vt("Kiểu"), type: "select", options: ["number", "text"], optionLabels: { number: vt("Số"), text: vt("Chữ") } },
    { key: "paramControl", label: vt("Dạng control"), type: "select", options: ["input", "slider", "list"], optionLabels: { input: vt("Ô nhập"), slider: vt("Thanh trượt"), list: vt("Danh sách") } },
    { key: "paramDefault", label: vt("Giá trị mặc định"), type: "text", placeholder: "50" },
    { key: "paramMin", label: vt("Nhỏ nhất"), type: "number" },
    { key: "paramMax", label: vt("Lớn nhất"), type: "number" },
    { key: "paramStep", label: vt("Bước"), type: "number" },
    { key: "paramOptions", label: vt("Danh sách giá trị (cách nhau dấu phẩy)"), type: "text", placeholder: "20, 50, 100" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const r = readParamDef(c);
    el.addClass("pdw", "pdw-ctl");
    const label = toText(c.label) || (r.ok ? r.def.name : "");
    if (label) el.createDiv({ cls: "pdw-ctl-label", text: label });
    const body = el.createDiv({ cls: "pdw-ctl-body" });
    if (!r.ok) {
      body.createDiv({ cls: "pdw-empty", text: `Parameter: ${r.error}` });
      return;
    }
    const def = r.def;
    const current = ctx.params?.[def.name] ?? def.default;
    let hint: HTMLElement | undefined;
    const send = (raw: unknown) => {
      const v = validateParamValue(def, raw);
      if (v !== undefined) return ctx.setParam?.(def.name, v);
      hint ??= el.createDiv({ cls: "pdw-empty" });
      hint.setText(def.type === "number" ? vt("Nhập số{v0}.", { v0: rangeText(def) }) : vt("Tối đa {PARAM_MAX_TEXT} ký tự.", { PARAM_MAX_TEXT }));
    };

    if (def.control === "list") {
      const sel = body.createEl("select", { cls: "pdw-ctl-select" });
      for (const o of def.options ?? []) sel.createEl("option", { text: show(o), value: String(o) });
      sel.value = String(current);
      sel.onchange = () => send(sel.value);
      return;
    }
    if (def.control === "slider") {
      // Thanh trượt theo mẫu Thanh trượt chỉ số (#55, metric-slider.ts): kéo chỉ đổi chữ, buông mới gửi.
      const bar = body.createDiv({ cls: "pd-metric-slider" });
      const range = bar.createEl("input", {
        cls: "pd-metric-range",
        attr: { type: "range", min: String(def.min), max: String(def.max), step: def.step !== undefined ? String(def.step) : "any" },
      });
      range.value = String(current);
      const text = bar.createSpan({ cls: "pd-metric-slider-text", text: show(current) });
      range.oninput = () => text.setText(show(Number(range.value)));
      range.onchange = () => send(range.value);
      return;
    }
    const input = body.createEl("input", { cls: "pdw-ctl-select", attr: { type: def.type === "number" ? "number" : "text" } });
    if (def.min !== undefined) input.setAttr("min", String(def.min));
    if (def.max !== undefined) input.setAttr("max", String(def.max));
    if (def.step !== undefined) input.setAttr("step", String(def.step));
    input.value = String(current);
    input.onchange = () => send(input.value);
  },
};
