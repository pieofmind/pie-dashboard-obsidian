// Tiêu đề + icon là thuộc tính của VỎ THẺ, mọi widget đều có (như Hearth): config.title / config.icon.
//   title không đặt → tiêu đề mặc định của widget · "" → không hiện dòng tiêu đề · chuỗi → hiện đúng chuỗi đó.
// Widget tự vẽ khung tiêu đề (lifeCard/collChrome) thì đè lên khung đó; widget không có thì vỏ vẽ một dòng tiêu đề.
// Chế độ Sửa: luôn hiện dòng tiêu đề (trống thì có chữ gợi ý) để gõ tại chỗ, bấm icon để đổi.
import { setIcon } from "obsidian";
import { renderIconPickerControl } from "../modals/icon-picker";
import { vt } from "../i18n";

interface TitleParts { text: HTMLElement; icon: HTMLElement | null; head: HTMLElement; own: boolean }
const PLACEHOLDER = vt("Thêm tiêu đề");

function ownTitle(body: HTMLElement): TitleParts | null {
  const text = body.querySelector<HTMLElement>(".pdw-lp-t > span:not(.pdw-lp-ic), .pdw-sec-title");
  if (!text) return null;
  const head = text.closest<HTMLElement>(".pdw-lp-h") ?? text.parentElement!.parentElement ?? text.parentElement!;
  return { text, icon: text.parentElement?.querySelector<HTMLElement>(":scope > .pdw-lp-ic") ?? null, head, own: true };
}

function paintIcon(host: HTMLElement, name: string): void {
  const size = host.querySelector("svg")?.getAttribute("width") ?? "15";
  host.empty();
  setIcon(host, name);
  const svg = host.querySelector("svg");
  if (svg) {
    svg.setAttribute("width", size);
    svg.setAttribute("height", size);
    svg.style.width = svg.style.height = `${size}px`;
  }
}

/** Dòng tiêu đề do vỏ thẻ vẽ cho widget không tự có tiêu đề. */
function shellTitle(body: HTMLElement, title: string, iconName: string, edit: boolean, float: boolean): TitleParts {
  // Nổi (không chiếm chỗ) khi chỉ để gõ ở chế độ Sửa → bố cục lúc Sửa giống hệt lúc khoá.
  body.addClass(float ? "pd-has-float-title" : "pd-has-shell-title");
  const head = createDiv({ cls: "pd-shell-title" + (float ? " is-float" : "") });
  body.prepend(head);
  let icon: HTMLElement | null = null;
  if (iconName || edit) {
    icon = head.createSpan({ cls: "pdw-lp-ic" + (iconName ? "" : " is-empty") });
    setIcon(icon, iconName || "image-plus");
  }
  const text = head.createSpan({ cls: "pd-shell-title-text", text: title });
  return { text, icon, head, own: false };
}

/** Áp tiêu đề/icon của vỏ; ở chế độ Sửa cho gõ tiêu đề + đổi icon. */
export function decorateWidgetTitle(
  body: HTMLElement,
  config: Record<string, unknown>,
  edit: boolean,
  save: (patch: Record<string, unknown>) => void,
  /** Widget có sẵn ô "title" và tự trình bày nó (vd ảnh: nhãn trên ảnh) → vỏ chỉ hiện ô tiêu đề khi Sửa. */
  selfTitled = false
): void {
  const title = typeof config.title === "string" ? config.title : undefined;
  const iconName = typeof config.icon === "string" ? config.icon : "";
  let p = ownTitle(body);
  if (p) {
    if (title) p.text.setText(title);
    if (p.icon && iconName) paintIcon(p.icon, iconName);
    if (title === "") p.head.toggleClass("pd-title-hidden", !edit);
  } else if (edit || (title && !selfTitled)) {
    p = shellTitle(body, title ?? "", iconName, edit, edit && (!title || selfTitled));
  }
  if (!p || !edit) return;
  enableEdit(p, title, iconName, save);
}

function enableEdit(p: TitleParts, title: string | undefined, iconName: string, save: (patch: Record<string, unknown>) => void): void {
  const { text, icon } = p;
  const stop = (e: Event) => e.stopPropagation(); // không để gridstack bắt đầu kéo thẻ khi bấm tiêu đề/icon
  if (title === "" || (!p.own && !title)) { text.setText(""); text.setAttribute("data-placeholder", PLACEHOLDER); }
  text.addClass("pd-title-edit");
  // Tiêu đề đang trống → đầu thẻ mờ (CSS .pd-title-empty); theo dõi lúc gõ vì bot duyệt Obsidian cấm :has().
  const syncEmpty = () => p.head.toggleClass("pd-title-empty", text.matches(":empty"));
  syncEmpty();
  text.addEventListener("input", syncEmpty);
  text.setAttribute("contenteditable", "plaintext-only");
  text.setAttribute("spellcheck", "false");
  text.setAttribute("aria-label", vt("Sửa tiêu đề (để trống = ẩn)"));
  for (const ev of ["mousedown", "pointerdown", "touchstart"]) text.addEventListener(ev, stop);
  const original = text.textContent ?? "";
  text.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); text.blur(); }
    if (e.key === "Escape") { text.setText(original); syncEmpty(); text.blur(); }
  });
  text.addEventListener("blur", () => {
    const v = (text.textContent ?? "").trim();
    if (v !== original.trim()) save({ title: v }); // "" = ẩn dòng tiêu đề
  });
  if (!icon) return;
  icon.addClass("pd-icon-edit");
  icon.setAttribute("aria-label", vt("Đổi icon"));
  for (const ev of ["mousedown", "pointerdown", "touchstart"]) icon.addEventListener(ev, stop);
  renderIconPickerControl({ host: icon, trigger: icon, value: iconName, onChange: (name) => save({ icon: name }) });
}
