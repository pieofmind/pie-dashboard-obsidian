// Màn "Tìm kiếm": cấu hình thanh tìm chung (thanh ở bố cục Tập trung tìm kiếm). Lưu settings.searchBar,
// cùng khoá với config widget search-bar nên widget đặt trên lưới vẫn chỉnh riêng được như cũ.
import type { WidgetField } from "../registry";
import type { SettingsCtx } from "./settings-context";
import { label, toggle } from "./settings-ui";
import { renderIconPickerControl } from "../modals/icon-picker";

const GROUPS: Array<[string, (k: string) => boolean]> = [
  ["Ô tìm", (k) => ["placeholder", "engine", "showNotes", "showDashboards", "searchContent"].includes(k)],
  ["Trả lời nhanh", (k) => (k.startsWith("show") && !["showNotes", "showDashboards", "showNewNote"].includes(k)) || k === "wikiLang"],
  ["Nút cạnh ô tìm", (k) => ["showNewNote", "buttonAction", "webEngine"].includes(k) || k.startsWith("newNote")],
  ["Bộ lọc loại file", (k) => k === "filterStyle" || k === "onlyShownTypes" || k.startsWith("type_")],
];
/** Nhãn trong widget kèm mã kỹ thuật trong ngoặc / tiền tố "Trả lời nhanh:" — ở màn Cài đặt bỏ cho gọn. */
const clean = (s: string) => s.replace(/^Trả lời nhanh: /, "").replace(/^Hiện loại: /, "").replace(/ \([a-z0-9 /-]+\)$/, "");
const OPTION_LABEL: Record<string, string> = {
  "tu-tim": "Tự tìm (mặc định)", "quick-switcher": "Như Quick switcher", omnisearch: "Omnisearch",
  "note-moi": "Tạo note mới", "tim-web": "Tìm trên web",
  "hang-nut": "Hàng nút", "cot-trai": "Cột trái", "trong-o-tim": "Trong ô tìm", an: "Ẩn",
};
export const HERO_ICON = "layout-dashboard";
const on = (v: unknown) => v !== false && v !== "false";

export function renderSearch(host: HTMLElement, ctx: SettingsCtx): void {
  const def = ctx.plugin.widgetDefs().find((d) => d.type === "search-bar");
  if (!def?.fields) return;
  const cfg = { ...(ctx.settings().searchBar ?? {}) };
  const save = (k: string, v: unknown) => { cfg[k] = v; void ctx.update({ searchBar: { ...cfg } }); };
  label(host, "Tiêu đề");
  const it = host.createDiv({ cls: "pds-grp" }).createDiv({ cls: "pds-it pds-it-row" });
  it.createDiv({ cls: "pds-it-t pds-grow", text: "Icon cạnh tên dashboard" });
  renderIconPickerControl({ host: it.createDiv({ cls: "pds-it-r" }), value: `${(cfg.heroIcon ?? HERO_ICON) as string}`, onChange: (v) => save("heroIcon", v || undefined) });
  for (const [title, pick] of GROUPS) {
    const fields = def.fields.filter((f) => pick(f.key));
    if (!fields.length) continue;
    label(host, title);
    const grp = host.createDiv({ cls: "pds-grp" });
    for (const f of fields) row(grp, f, cfg[f.key], (v) => save(f.key, v));
  }
}

function row(grp: HTMLElement, f: WidgetField, value: unknown, set: (v: unknown) => void): void {
  const it = grp.createDiv({ cls: "pds-it pds-it-row" });
  it.createDiv({ cls: "pds-it-t pds-grow", text: clean(f.label) });
  const r = it.createDiv({ cls: "pds-it-r" });
  if (f.type === "toggle") {
    toggle(r, on(value), (v) => set(v), f.label);
  } else if (f.type === "select" && f.options) {
    const sel = r.createEl("select", { cls: "dropdown" });
    for (const o of f.options) sel.createEl("option", { value: o, text: OPTION_LABEL[o] ?? o });
    sel.value = typeof value === "string" ? value : f.options[0];
    sel.onchange = () => set(sel.value);
  } else {
    const input = r.createEl("input", { cls: "pds-in", type: "text", attr: { placeholder: f.placeholder ?? "", "aria-label": f.label } });
    input.value = typeof value === "string" ? value : "";
    input.onchange = () => set(input.value.trim() || undefined);
  }
}
