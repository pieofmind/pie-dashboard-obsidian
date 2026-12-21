// Khối giao diện dùng chung cho màn Cài đặt kiểu B: công tắc, thẻ, thanh trượt, ô chọn bằng hình.
import { setIcon } from "obsidian";

export function toggle(host: HTMLElement, on: boolean, onChange: (v: boolean) => void | Promise<void>, label: string): HTMLButtonElement {
  const b = host.createEl("button", { cls: "pds-sw" + (on ? " is-on" : ""), attr: { role: "switch", "aria-checked": String(on), "aria-label": label } });
  b.onclick = () => {
    const v = !b.hasClass("is-on");
    b.toggleClass("is-on", v);
    b.setAttr("aria-checked", String(v));
    void onChange(v);
  };
  return b;
}

/** Thẻ có tiêu đề + mô tả; `pick` = cả thẻ bấm được, `on` = viền màu nhấn. */
export function card(host: HTMLElement, opts: { title?: string; desc?: string; on?: boolean; pick?: () => void | Promise<void>; cls?: string }): HTMLElement {
  const el = host.createDiv({ cls: "pds-cd" + (opts.on ? " is-on" : "") + (opts.pick ? " is-pick" : "") + (opts.cls ? " " + opts.cls : "") });
  if (opts.pick) {
    el.tabIndex = 0;
    el.setAttr("role", "button");
    el.onclick = opts.pick;
    el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void opts.pick!(); } };
  }
  if (opts.title) el.createEl("h4", { text: opts.title });
  if (opts.desc) el.createEl("p", { text: opts.desc });
  return el;
}

export function label(host: HTMLElement, text: string): void {
  host.createDiv({ cls: "pds-lab", text });
}

export function grid(host: HTMLElement, cols: number): HTMLElement {
  return host.createDiv({ cls: `pds-cg pds-cg${cols}` });
}

/** Thanh trượt: `onInput` chạy khi kéo (vẽ lại xem trước), `onCommit` khi thả (lưu). */
export function range(host: HTMLElement, o: { min: number; max: number; step: number; value: number; fmt?: (v: number) => string; onInput?: (v: number) => void; onCommit: (v: number) => void; label: string }): void {
  const wrap = host.createDiv({ cls: "pds-rng" });
  const input = wrap.createEl("input", { type: "range", attr: { min: o.min, max: o.max, step: o.step, "aria-label": o.label } });
  input.value = String(o.value);
  const out = wrap.createEl("output");
  const paint = () => {
    const v = Number(input.value);
    input.style.setProperty("--p", `${((v - o.min) / (o.max - o.min)) * 100}%`);
    out.setText(o.fmt ? o.fmt(v) : String(v));
  };
  paint();
  input.oninput = () => { paint(); o.onInput?.(Number(input.value)); };
  input.onchange = () => o.onCommit(Number(input.value));
}

export function button(host: HTMLElement, text: string, onClick: () => void | Promise<void>, opts: { icon?: string; cls?: string } = {}): HTMLButtonElement {
  const b = host.createEl("button", { cls: "pds-btn" + (opts.cls ? " " + opts.cls : "") });
  if (opts.icon) setIcon(b.createSpan({ cls: "pds-btn-ic" }), opts.icon);
  b.createSpan({ text });
  b.onclick = onClick;
  return b;
}

export function iconButton(host: HTMLElement, icon: string, label: string, onClick: () => void, cls = ""): HTMLButtonElement {
  const b = host.createEl("button", { cls: "pds-ib" + (cls ? " " + cls : ""), attr: { "aria-label": label, title: label } });
  setIcon(b, icon);
  b.onclick = onClick;
  return b;
}

export function chip(host: HTMLElement, text: string, tone: "ok" | "warn" | "err" | "" = ""): void {
  host.createSpan({ cls: "pds-chip" + (tone ? " is-" + tone : ""), text });
}

/** Ô vuông chữ cái đầu làm "logo" cho kết nối / plugin. */
export function badge(host: HTMLElement, text: string, color: string): void {
  host.createSpan({ cls: "pds-badge", text: text.slice(0, 1).toUpperCase() }).style.setProperty("--c", color);
}

/** Khung cửa sổ thu nhỏ để minh hoạ (mở note, khởi động…). */
export function miniWindow(host: HTMLElement, cells: number, extraCls = ""): HTMLElement {
  const w = host.createDiv({ cls: "pds-win" + (extraCls ? " " + extraCls : "") });
  const tb = w.createDiv({ cls: "pds-win-tb" });
  for (let i = 0; i < 3; i++) tb.createEl("i");
  const ct = w.createDiv({ cls: "pds-win-ct" });
  for (let i = 0; i < cells; i++) ct.createEl("i");
  return w;
}
