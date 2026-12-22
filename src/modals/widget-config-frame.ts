// Khung cửa sổ cài đặt widget (prototype/widget-settings-v1.html, bản B): đầu cửa sổ có icon + tên sửa tại chỗ,
// tab dọc Nội dung / Kiểu / Bố cục, khung xem trước vẽ widget thật theo bản nháp, chân Xoá / Huỷ / Lưu.
// Phần dựng từng ô cấu hình vẫn ở WidgetConfigModal; file này chỉ lo khung.
import { App, Component, setIcon } from "obsidian";
import { resolveWidgetShell, type WidgetDef, type WidgetField } from "../registry";
import type { CollectionService } from "../data/collection-service";
import type { DashboardStore } from "../store";
import { renderSafely } from "../widgets/widget-error";
import { renderIconPickerControl } from "./icon-picker";
import { vt } from "../i18n";

export type ConfigTab = "content" | "style" | "layout";
export const CONFIG_TABS: Array<[ConfigTab, string, string]> = [["content", vt("Nội dung"), "pencil"], ["style", vt("Kiểu", undefined, "tab"), "palette"], ["layout", vt("Bố cục"), "layout-grid"]];
/** Tiêu đề + icon sửa ở đầu cửa sổ → không lặp lại trong các tab. */
export const HEADER_KEYS = new Set(["title", "icon"]);
/** Ô bố cục của vỏ thẻ, mọi widget đều có. */
export const LAYOUT_SHELL_FIELDS: WidgetField[] = [
  { key: "quiet", label: vt("Gọn: ẩn nhãn loại và dòng mô tả của thẻ"), type: "toggle", group: "layout" },
];
export const tabOf = (f: WidgetField): ConfigTab => (f.group === "style" ? "style" : f.group === "layout" ? "layout" : "content");

/** Đầu cửa sổ: icon (bấm để đổi), tên (gõ tại chỗ), loại widget, nút đóng. */
export function renderConfigHeader(
  host: HTMLElement,
  o: { cfg: Record<string, unknown>; def: WidgetDef; onChange: () => void; onClose: () => void }
): { setKind: (def: WidgetDef) => void } {
  const hd = host.createDiv({ cls: "pd-cfgx-hd" });
  const ic = hd.createDiv({ cls: "pd-cfgx-ic", attr: { role: "button", "aria-label": vt("Đổi icon") } });
  const paintIcon = () => { ic.empty(); setIcon(ic, `${(o.cfg.icon || o.def.icon || "square") as string}`); };
  paintIcon();
  renderIconPickerControl({ host: ic, trigger: ic, value: `${(o.cfg.icon ?? "") as string}`, onChange: (name) => { o.cfg.icon = name; paintIcon(); o.onChange(); } });
  const tt = hd.createDiv({ cls: "pd-cfgx-tt" });
  const input = tt.createEl("input", { cls: "pd-cfgx-title", attr: { type: "text", placeholder: o.def.title, "aria-label": vt("Tiêu đề widget") } });
  input.value = typeof o.cfg.title === "string" ? o.cfg.title : o.def.title;
  input.addEventListener("input", () => { o.cfg.title = input.value; o.onChange(); });
  const kind = tt.createDiv({ cls: "pd-cfgx-kind" });
  const close = hd.createEl("button", { cls: "pd-cfgx-x", attr: { "aria-label": vt("Đóng") } });
  setIcon(close, "x");
  close.onclick = o.onClose;
  const setKind = (def: WidgetDef) => kind.setText(vt("{title} · bấm tên để đổi, bấm icon để chọn icon khác", { title: def.title }));
  setKind(o.def);
  return { setKind };
}

/** Tab dọc: chỉ hiện tab có ô. */
export function renderConfigTabs(host: HTMLElement, has: Record<ConfigTab, boolean>, active: ConfigTab, pick: (t: ConfigTab) => void): void {
  host.empty();
  for (const [k, name, icon] of CONFIG_TABS) {
    if (!has[k]) continue;
    const b = host.createEl("button", { cls: "pd-cfgx-tab" + (k === active ? " is-on" : "") });
    setIcon(b.createSpan(), icon);
    b.createSpan({ text: name });
    b.onclick = () => pick(k);
  }
}

/** Khung xem trước: vẽ widget thật ở đúng cỡ thẻ trên dashboard rồi thu nhỏ cho vừa khung (không cắt);
 *  `refresh()` gom nhiều lần đổi liên tiếp thành 1 lần vẽ. */
/** Ngữ cảnh vẽ xem trước: cùng store/data với view để widget gắn Entity (collectionId) giải được nguồn. */
export function previewCtx(o: { app: App; data?: CollectionService; store?: DashboardStore }, component: Component) {
  return { app: o.app, editMode: false, component, data: o.data, store: o.store };
}

export function mountPreview(
  host: HTMLElement,
  o: { app: App; data?: CollectionService; store?: DashboardStore; def: () => WidgetDef; cfg: () => Record<string, unknown>; size?: { w: number; h: number } }
): { refresh: () => void; destroy: () => void } {
  host.createDiv({ cls: "pd-cfgx-plab", text: vt("Xem trước") });
  const box = host.createDiv({ cls: "pd-cfgx-prevbox" });
  const shell = box.createDiv({ cls: "grid-stack-item-content pd-widget pd-cfgx-prev" });
  let cmp: Component | null = null;
  let timer = 0;
  const MAX_H = 280;
  const fit = () => {
    const bw = box.clientWidth;
    if (!bw) return;
    const w = o.size?.w ?? bw;
    const h = o.size?.h ?? 220;
    const k = Math.min(1, bw / w, MAX_H / h);
    shell.style.width = `${w}px`;
    shell.style.height = `${h}px`;
    shell.style.transform = `scale(${k})`;
    shell.style.left = `${(bw - w * k) / 2}px`;
    box.style.height = `${h * k}px`;
  };
  const draw = () => {
    cmp?.unload();
    cmp = new Component();
    cmp.load();
    shell.empty();
    const body = shell.createDiv({ cls: "pd-widget-body" });
    const def = o.def();
    shell.setAttribute("data-shell", resolveWidgetShell(def, o.cfg()));
    const inst = { id: "pd-config-preview", type: def.type, x: 0, y: 0, w: def.defaultSize.w, h: def.defaultSize.h, config: { ...o.cfg() } };
    renderSafely(def.type, body, () => def.render(body, inst, previewCtx(o, cmp!)));
  };
  const ro = new ResizeObserver(fit);
  ro.observe(box);
  draw();
  window.requestAnimationFrame(fit);
  return {
    refresh: () => { window.clearTimeout(timer); timer = window.setTimeout(draw, 350); },
    destroy: () => { window.clearTimeout(timer); ro.disconnect(); cmp?.unload(); },
  };
}

/** Chân cửa sổ: Xoá widget (nếu được) · trạng thái tự lưu · Xong. */
export function renderConfigFooter(host: HTMLElement, o: { onDelete?: () => void; onDone: () => void }): { setStatus: (t: string) => void } {
  const ft = host.createDiv({ cls: "pd-cfgx-ft" });
  if (o.onDelete) {
    const del = ft.createEl("button", { cls: "pd-cfgx-btn is-danger" });
    setIcon(del.createSpan(), "trash-2");
    del.createSpan({ text: vt("Xoá widget") });
    del.onclick = o.onDelete;
  }
  ft.createDiv({ cls: "pd-cfgx-sp" });
  const status = ft.createSpan({ cls: "pd-cfgx-status", text: vt("Đã lưu tự động") });
  ft.createEl("button", { cls: "pd-cfgx-btn is-primary", text: vt("Xong") }).onclick = o.onDone;
  return { setStatus: (t) => status.setText(t) };
}

/** Ô chọn ít lựa chọn (≤4) → nút phân đoạn; vẫn giữ <select> ẩn làm nguồn giá trị nên mọi luồng cũ chạy y nguyên. */
export function segmentizeSelects(root: HTMLElement): void {
  root.querySelectorAll<HTMLSelectElement>("select.pd-cfg-select:not(.pd-cfgx-segd)").forEach((sel) => {
    if (sel.options.length < 2 || sel.options.length > 4) return;
    sel.addClass("pd-cfgx-segd");
    const seg = createDiv({ cls: "pd-cfgx-seg" });
    sel.after(seg);
    const paint = () => seg.querySelectorAll("button").forEach((b) => b.toggleClass("is-on", b.dataset.v === sel.value));
    for (const opt of Array.from(sel.options)) {
      const b = seg.createEl("button", { cls: "pd-cfgx-segb", text: opt.text });
      b.dataset.v = opt.value;
      b.onclick = () => { sel.value = opt.value; sel.dispatchEvent(new Event("change", { bubbles: true })); paint(); };
    }
    paint();
  });
}
