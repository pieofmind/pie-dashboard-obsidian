// Field-kit dùng chung cho mọi form cấu hình (.pd-cfg-*) — codebase-design audit 2026-09-03.
//
// Vì sao: hợp đồng DOM `.pd-cfg-field > .pd-cfg-lbl-row > .pd-cfg-lbl` + `.pd-cfg-in` từng bị dựng
// 2 LẦN ĐỘC LẬP — renderField()/renderPropertySuggestField() (WidgetConfigModal, S25) và
// textField/selectField/propertyField cục bộ trong renderViewFormFields() (S31). Seam giả bị đụng
// 2 lần ⇒ thành seam thật: gom về 1 implementation, 2 caller cùng gọi.
//
// Kit KHÔNG ép kiểu giá trị — mọi hàm nhận/trả chuỗi thô, caller tự Number()/coerceTextareaValue()/
// "true"|"false" theo nhu cầu field cụ thể (kit không biết field nào muốn kiểu gì).
//
// `fieldShell`/`textField`/`selectField`/`toggleField` trả `lblRow` — chỗ caller gắn thêm badge
// nguồn gốc (S21.5, renderMergeProvenance) mà kit không biết gì về nó.
//
// Cố ý KHÔNG có ở đây: `.pd-cfg-inline`/`.pd-cfg-iconbtn` (vault-image, cần setIcon của Obsidian)
// và `.pd-cfg-advanced` (cụm gập Nâng cao, cần <details>/<summary>) — mỗi cái chỉ 1 site dùng, gộp
// vào kit sẽ thành "seam giả" ngược (module ôm cả thứ dùng 1 lần) — để nguyên ở caller.
//
// KHÔNG import "obsidian" — chỉ dùng createDiv/createEl mà Obsidian gắn lên prototype HTMLElement
// (type ambient có sẵn), để test được thẳng trong Node (xem scripts/verify-field-kit.mjs).

export interface TextInputOpts {
  value: string;
  placeholder?: string;
  type?: "text" | "number";
  disabled?: boolean;
  onInput?: (v: string) => void;
}

export interface SelectInputOpts {
  value: string;
  options: ReadonlyArray<string | { value: string; label: string }>;
  onChange?: (v: string) => void;
}

export interface TextareaInputOpts {
  value: string;
  rows?: number;
  placeholder?: string;
  onInput?: (v: string) => void;
}

/** Vỏ field: .pd-cfg-field > .pd-cfg-lbl-row > .pd-cfg-lbl. Control do caller tự thêm vào `field`. */
export function fieldShell(host: HTMLElement, label: string, cls?: string): { field: HTMLElement; lblRow: HTMLElement } {
  const field = host.createDiv({ cls: cls ? `pd-cfg-field ${cls}` : "pd-cfg-field" });
  const lblRow = field.createDiv({ cls: "pd-cfg-lbl-row" });
  lblRow.createDiv({ cls: "pd-cfg-lbl", text: label });
  return { field, lblRow };
}

/** <input class="pd-cfg-in"> — text hoặc number. */
export function textInput(parent: HTMLElement, o: TextInputOpts): HTMLInputElement {
  const inp = parent.createEl("input", { cls: "pd-cfg-in", attr: { type: o.type ?? "text", spellcheck: "false" } });
  if (o.placeholder) inp.placeholder = o.placeholder;
  inp.value = o.value;
  if (o.disabled) inp.disabled = true;
  inp.addEventListener("input", () => o.onInput?.(inp.value));
  return inp;
}

/** <select class="pd-cfg-in pd-cfg-select"> — option chuỗi hoặc {value,label}; value set NGUYÊN VĂN. */
export function selectInput(parent: HTMLElement, o: SelectInputOpts): HTMLSelectElement {
  const s = parent.createEl("select", { cls: "pd-cfg-in pd-cfg-select" });
  for (const opt of o.options) {
    if (typeof opt === "string") s.createEl("option", { value: opt, text: opt });
    else s.createEl("option", { value: opt.value, text: opt.label });
  }
  s.value = o.value;
  s.addEventListener("change", () => o.onChange?.(s.value));
  return s;
}

/** <textarea class="pd-cfg-in pd-cfg-textarea">. */
export function textareaInput(parent: HTMLElement, o: TextareaInputOpts): HTMLTextAreaElement {
  const ta = parent.createEl("textarea", { cls: "pd-cfg-in pd-cfg-textarea", attr: { spellcheck: "false", rows: String(o.rows ?? 5) } });
  if (o.placeholder) ta.placeholder = o.placeholder;
  ta.value = o.value;
  ta.addEventListener("input", () => o.onInput?.(ta.value));
  return ta;
}

/** fieldShell + textInput. */
export function textField(host: HTMLElement, o: { label: string } & TextInputOpts): { field: HTMLElement; lblRow: HTMLElement; input: HTMLInputElement } {
  const { field, lblRow } = fieldShell(host, o.label);
  const input = textInput(field, o);
  return { field, lblRow, input };
}

/** fieldShell + selectInput. */
export function selectField(host: HTMLElement, o: { label: string } & SelectInputOpts): { field: HTMLElement; lblRow: HTMLElement; select: HTMLSelectElement } {
  const { field, lblRow } = fieldShell(host, o.label);
  const select = selectInput(field, o);
  return { field, lblRow, select };
}

/** Hàng ngang nhãn trái · công tắc phải (.pd-cfg-toggle + .pd-cfg-sw), a11y role=switch. */
export function toggleField(
  host: HTMLElement,
  o: { label: string; on: boolean; onFlip?: (on: boolean) => void }
): { field: HTMLElement; lblRow: HTMLElement; sw: HTMLElement } {
  const { field, lblRow } = fieldShell(host, o.label, "pd-cfg-toggle");
  const sw = field.createDiv({ cls: "pd-cfg-sw" + (o.on ? " on" : ""), attr: { role: "switch", tabindex: "0", "aria-checked": String(o.on) } });
  const flip = (): void => {
    const nowOn = !sw.classList.contains("on");
    sw.classList.toggle("on", nowOn);
    sw.setAttribute("aria-checked", String(nowOn));
    o.onFlip?.(nowOn);
  };
  sw.onclick = flip;
  sw.onkeydown = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } };
  return { field, lblRow, sw };
}

/** .pd-cfg-hint — dòng chú thích nhỏ dưới nhãn (đang nạp / lỗi / gợi ý). */
export function fieldHint(parent: HTMLElement, text: string): HTMLElement {
  return parent.createDiv({ cls: "pd-cfg-hint", text });
}
