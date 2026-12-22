// Mục "NỀN" trong popover Giao diện: chọn Không / Ảnh / nền SVG, vị trí (cả trang / dải trên), thanh trượt độ hiện/độ mờ.
import { App, setIcon } from "obsidian";
import { BG_DEFAULTS, PATTERN_DEFAULTS, bgStyle, DashboardBackground } from "./data/dashboard-bg";
import { BG_PATTERNS, bgPatternSvg } from "./data/bg-patterns";
import { guardUrl } from "./data/net-gate";
import { ImageSuggestModal } from "./modals/image-suggest-modal";
import { vt } from "./i18n";

type Key = "opacity" | "blur" | "cardOpacity" | "cardBlur";
const pct = (v: number) => `${Math.round(v * 100)}%`;
const px = (v: number) => `${v}px`;
const SLIDERS: Array<[Key, string, number, number, number, (v: number) => string]> = [
  ["opacity", vt("Độ hiện ảnh"), 0, 1, 0.05, pct],
  ["blur", vt("Độ mờ ảnh"), 0, 20, 1, px],
  ["cardOpacity", vt("Độ đặc thẻ"), 0.2, 1, 0.05, pct],
  ["cardBlur", vt("Độ mờ sau thẻ"), 0, 20, 1, px],
];

export function renderBgControls(
  app: App,
  parent: HTMLElement,
  current: DashboardBackground | undefined,
  resolveImg: (src: string) => string,
  onPatch: (bg: DashboardBackground | undefined) => void
): void {
  const sec = parent.createDiv({ cls: "pd-ap-sec pd-ap-bg" });
  sec.createDiv({ cls: "pd-ap-lbl", text: vt("Nền") });
  const bg = bgStyle(current);
  const placement = current?.placement;
  const pick = () => new ImageSuggestModal(app, (src) => onPatch({ ...BG_DEFAULTS, placement, src })).open();

  // Hàng ô chọn: Không · Ảnh · các nền SVG (ô SVG vẽ thu nhỏ đúng màu theme).
  const tiles = sec.createDiv({ cls: "pd-bgc-tiles" });
  const tile = (label: string, on: boolean, fn: () => void): HTMLElement => {
    const t = tiles.createEl("button", { cls: "pd-bgc-tile" + (on ? " is-on" : ""), attr: { "aria-label": label, title: label } });
    t.onclick = fn;
    return t;
  };
  setIcon(tile(vt("Không"), !bg, () => onPatch(undefined)).createSpan({ cls: "pd-bgc-tile-ic" }), "ban");
  setIcon(tile(vt("Ảnh"), !!bg && !bg.pattern, pick).createSpan({ cls: "pd-bgc-tile-ic" }), "image");
  for (const [key, label] of BG_PATTERNS) {
    const t = tile(label, bg?.pattern === key, () => onPatch({ ...PATTERN_DEFAULTS, placement, src: "", pattern: key }));
    const art = t.createDiv({ cls: "pd-bg is-pattern pd-bgc-tile-art" });
    art.appendChild(art.doc.importNode(new DOMParser().parseFromString(bgPatternSvg(key), "image/svg+xml").documentElement, true));
  }
  if (!bg) return;

  const where = sec.createDiv({ cls: "pd-bgc-seg" });
  for (const [v, label] of [["full", vt("Cả trang")], ["banner", vt("Dải trên")]] as const) {
    const b = where.createEl("button", { text: label, cls: (bg.placement ?? "full") === v ? "pd-bgc-seg-btn is-on" : "pd-bgc-seg-btn" });
    b.onclick = () => onPatch({ ...bg, placement: v === "banner" ? "banner" : undefined });
  }

  if (bg.pattern) {
    const [key, , min, max, step, fmt] = SLIDERS[0];
    renderSlider(sec, vt("Độ hiện nền"), bg[key], min, max, step, fmt, (v) => onPatch({ ...bg, [key]: v }));
    return;
  }
  const thumb = sec.createDiv({ cls: "pd-bgc-thumb" });
  const url = guardUrl(resolveImg(bg.src));
  if (url) thumb.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
  thumb.createSpan({ cls: "pd-bgc-name", text: bg.src.split("/").pop() ?? bg.src, attr: { title: bg.src } });
  const acts = thumb.createDiv({ cls: "pd-bgc-acts" });
  const iconBtn = (icon: string, label: string, fn: () => void) => {
    const b = acts.createEl("button", { cls: "pd-bgc-act", attr: { "aria-label": label, title: label } });
    setIcon(b, icon);
    b.onclick = fn;
  };
  iconBtn("replace", vt("Đổi ảnh"), pick);
  iconBtn("trash-2", vt("Bỏ ảnh nền"), () => onPatch(undefined));
  for (const [key, label, min, max, step, fmt] of SLIDERS) {
    renderSlider(sec, label, bg[key], min, max, step, fmt, (v) => onPatch({ ...bg, [key]: v }));
  }
}

function renderSlider(sec: HTMLElement, label: string, value: number, min: number, max: number, step: number, fmt: (v: number) => string, commit: (v: number) => void): void {
  const line = sec.createDiv({ cls: "pd-bgc-row" });
  const head = line.createDiv({ cls: "pd-bgc-head" });
  head.createSpan({ text: label });
  const out = head.createSpan({ cls: "pd-bgc-val", text: fmt(value) });
  const input = line.createEl("input", { cls: "pd-bgc-range", type: "range", attr: { min, max, step, "aria-label": label } });
  input.value = String(value);
  const paint = () => {
    const v = Number(input.value);
    input.style.setProperty("--p", `${((v - min) / (max - min)) * 100}%`);
    out.setText(fmt(v));
  };
  paint();
  input.oninput = paint;
  input.onchange = () => commit(Number(input.value));
}
