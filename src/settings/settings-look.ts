// Màn "Giao diện" và "Ảnh nền" + hàng bộ giao diện có sẵn. Mọi thứ ghi vào settings.defaultTheme.
import { ImageSuggestModal } from "../modals/image-suggest-modal";
import { BG_DEFAULTS, PATTERN_DEFAULTS, bgStyle } from "../data/dashboard-bg";
import { BG_PATTERNS, bgPatternSvg } from "../data/bg-patterns";
import { guardUrl } from "../data/net-gate";
import type { DashboardThemeConfig } from "../types";
import { baseTheme, previewFacts, resolveImage, saveTheme, type SettingsCtx } from "./settings-context";
import { renderPreview } from "./settings-preview";
import { card, label, range } from "./settings-ui";
import { vt } from "../i18n";

const OBSIDIAN_ACCENT = "var(--interactive-accent)";
const ACCENTS: Array<[string, string]> = [
  [vt("Theo Obsidian"), OBSIDIAN_ACCENT], [vt("Hổ phách"), "#d08a5b"], [vt("Xanh dương"), "#3b82f6"],
  [vt("Tím"), "#8b7cf6"], [vt("Hồng"), "#e0679a"], [vt("Xanh lá"), "#3fb07a"],
];

type Patch = Partial<DashboardThemeConfig>;
const PRESETS: Array<[string, Patch]> = [
  [vt("Mặc định"), { accent: OBSIDIAN_ACCENT, cardStyle: "solid", radius: "soft" }],
  [vt("Kính"), { cardStyle: "glass", radius: "soft" }],
  [vt("Hổ phách"), { accent: "#d08a5b", cardStyle: "solid", radius: "soft" }],
  [vt("Tối giản"), { accent: "#3b82f6", cardStyle: "flat", radius: "sharp" }],
  [vt("Mềm mại"), { accent: "#e0679a", cardStyle: "outlined", radius: "round" }],
];
const PRESET_KEYS = ["accent", "cardStyle", "radius"] as const;

/** Hàng bộ giao diện: mỗi bộ là một bản xem trước nhỏ, bấm là áp. */
export function renderPresets(host: HTMLElement, ctx: SettingsCtx): HTMLElement {
  const cur = baseTheme(ctx.settings());
  const row = host.createDiv({ cls: "pds-presets" });
  for (const [name, patch] of PRESETS) {
    const t = { ...cur, ...patch };
    const on = PRESET_KEYS.every((k) => cur[k] === t[k]);
    const el = row.createDiv({ cls: "pds-pre" + (on ? " is-on" : ""), attr: { role: "button", tabindex: "0", "aria-pressed": String(on) } });
    renderPreview(el.createDiv({ cls: "pds-pre-pv" }), t, previewFacts(ctx.store), (s) => resolveImage(ctx.app, s), true);
    el.createEl("b", { text: name });
    if (on) el.createEl("small", { text: vt("Đang dùng") });
    el.onclick = () => void saveTheme(ctx, patch);
    el.onkeydown = (e) => { if (e.key === "Enter") void saveTheme(ctx, patch); };
  }
  return row;
}

interface VisOpt<T> { v: T; label: string; art: (fr: HTMLElement) => void }
function visPicker<T extends string>(host: HTMLElement, opts: VisOpt<T>[], cur: T, onPick: (v: T) => void): void {
  const row = host.createDiv({ cls: "pds-vis" });
  for (const o of opts) {
    const b = row.createEl("button", { cls: "pds-vo" + (o.v === cur ? " is-on" : ""), attr: { "aria-pressed": String(o.v === cur) } });
    o.art(b.createSpan({ cls: "pds-fr" }));
    b.createSpan({ text: o.label });
    b.onclick = () => onPick(o.v);
  }
}

function item(host: HTMLElement, title: string, desc?: string): HTMLElement {
  const it = host.createDiv({ cls: "pds-it is-stack" });
  const l = it.createDiv({ cls: "pds-it-l" });
  l.createDiv({ cls: "pds-it-t", text: title });
  if (desc) l.createDiv({ cls: "pds-it-d", text: desc });
  return it.createDiv({ cls: "pds-it-r" });
}

export function renderLook(host: HTMLElement, ctx: SettingsCtx): void {
  const t = baseTheme(ctx.settings());
  const grp = host.createDiv({ cls: "pds-grp" });
  const sw = item(grp, vt("Màu nhấn"), vt("Theo Obsidian lấy màu nhấn của theme đang bật.")).createDiv({ cls: "pds-sws" });
  for (const [name, val] of ACCENTS) {
    const b = sw.createEl("button", { cls: "pds-swc" + (t.accent === val ? " is-on" : ""), attr: { "aria-label": name, title: name } });
    b.style.setProperty("--c", val);
    b.onclick = () => void saveTheme(ctx, { accent: val });
  }
  visPicker(item(grp, vt("Kiểu thẻ"), vt("Đặc pha màu nhấn, viền, kính hay phẳng. Kính và phẳng để lộ ảnh nền.")), [
    { v: "solid", label: vt("Đặc"), art: (f) => f.createSpan({ cls: "pds-mc is-solid" }) },
    { v: "outlined", label: vt("Viền"), art: (f) => f.createSpan({ cls: "pds-mc is-outlined" }) },
    { v: "glass", label: vt("Kính"), art: (f) => f.createSpan({ cls: "pds-mc is-glass" }) },
    { v: "flat", label: vt("Phẳng"), art: (f) => f.createSpan({ cls: "pds-mc is-flat" }) },
  ], t.cardStyle, (v) => void saveTheme(ctx, { cardStyle: v }));
  const bars = (n: number, gap: number) => (f: HTMLElement) => {
    const b = f.createSpan({ cls: "pds-bars" });
    b.style.gap = `${gap}px`;
    for (let i = 0; i < n; i++) b.createEl("i");
  };
  visPicker(item(grp, vt("Mật độ")), [
    { v: "compact", label: vt("Gọn"), art: bars(4, 2) },
    { v: "cozy", label: vt("Vừa"), art: bars(3, 5) },
    { v: "spacious", label: vt("Thoáng"), art: bars(2, 9) },
  ], t.density, (v) => void saveTheme(ctx, { density: v }));
  const corner = (r: string) => (f: HTMLElement) => { f.createSpan({ cls: "pds-cor" }).style.borderTopLeftRadius = r; };
  visPicker(item(grp, vt("Bo góc")), [
    { v: "sharp", label: vt("Sắc"), art: corner("3px") },
    { v: "soft", label: vt("Mềm"), art: corner("14px") },
    { v: "round", label: vt("Tròn"), art: corner("30px") },
  ], t.radius, (v) => void saveTheme(ctx, { radius: v }));
  visPicker(item(grp, vt("Sáng / tối")), [
    { v: "auto", label: vt("Theo theme"), art: (f) => f.createSpan({ cls: "pds-mode is-auto" }) },
    { v: "light", label: vt("Sáng"), art: (f) => f.createSpan({ cls: "pds-mode is-light" }) },
    { v: "dark", label: vt("Tối"), art: (f) => f.createSpan({ cls: "pds-mode is-dark" }) },
  ], t.mode === "system" ? "auto" : t.mode, (v) => void saveTheme(ctx, { mode: v }));
}

export function renderBackground(host: HTMLElement, ctx: SettingsCtx): void {
  const t = baseTheme(ctx.settings());
  const bg = bgStyle(t.background);
  const hero = host.createDiv({ cls: "pds-hero" });
  const im = hero.createDiv({ cls: "pds-hero-im" });
  const url = bg && !bg.pattern ? guardUrl(resolveImage(ctx.app, bg.src)) : "";
  if (bg?.pattern) hero.prepend(patternEl(bg.pattern));
  if (url) {
    im.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
    im.style.opacity = String(Math.max(0.15, bg!.opacity));
    im.style.filter = `blur(${bg!.blur}px)`;
  }
  const patName = BG_PATTERNS.find(([k]) => k === bg?.pattern)?.[1];
  hero.createSpan({ cls: "pds-hero-tag", text: patName ? vt("Nền {patName}", { patName }) : bg ? bg.src.split("/").pop()! : vt("Không dùng ảnh nền") });
  if (bg) {
    const ov = hero.createDiv({ cls: "pds-hero-ov" });
    const live = (patch: Partial<typeof bg>) => ({ ...t, background: { ...bg, ...patch } });
    const commit = (patch: Partial<typeof bg>) => void saveTheme(ctx, { background: { ...bg, ...patch } });
    const slot = (name: string, key: "opacity" | "blur" | "cardOpacity" | "cardBlur", min: number, max: number, step: number) => {
      const c = ov.createDiv();
      c.createEl("label", { text: name });
      range(c, { min, max, step, value: bg[key], label: name, onInput: (v) => {
        ctx.repaintPreview(live({ [key]: v }));
        if (key === "opacity") im.style.opacity = String(Math.max(0.15, v));
        if (key === "blur") im.style.filter = `blur(${v}px)`;
      }, onCommit: (v) => commit({ [key]: v }) });
    };
    slot(vt("Độ hiện"), "opacity", 0, 1, 0.05);
    slot(vt("Độ mờ nền"), "blur", 0, 20, 1);
    slot(vt("Độ đặc thẻ"), "cardOpacity", 0.2, 1, 0.05);
    slot(vt("Độ mờ thẻ"), "cardBlur", 0, 20, 1);
  }
  label(host, vt("Chọn nhanh"));
  const strip = host.createDiv({ cls: "pds-strip" });
  const none = strip.createDiv({ cls: "pds-sx" + (!bg ? " is-on" : ""), text: vt("Không ảnh"), attr: { role: "button", tabindex: "0" } });
  none.onclick = () => void saveTheme(ctx, { background: undefined });
  for (const [k, name] of BG_PATTERNS) {
    const tile = strip.createDiv({ cls: "pds-pat" + (bg?.pattern === k ? " is-on" : ""), attr: { role: "button", tabindex: "0", "aria-label": vt("Nền {name}", { name }) } });
    tile.appendChild(patternEl(k));
    tile.createSpan({ text: name });
    tile.onclick = () => void saveTheme(ctx, { background: { ...PATTERN_DEFAULTS, placement: bg?.placement, src: "", pattern: k } });
  }
  if (bg && url) {
    const curEl = strip.createDiv({ cls: "pds-sx is-on", attr: { "aria-label": bg.src } });
    curEl.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
  }
  const add = strip.createDiv({ cls: "pds-sx is-add", text: vt("Ảnh trong vault…"), attr: { role: "button", tabindex: "0" } });
  add.onclick = () => new ImageSuggestModal(ctx.app, (src) => void saveTheme(ctx, { background: { ...BG_DEFAULTS, ...(bg ?? {}), src } })).open();
  card(host, { desc: vt("Kính và Phẳng để lộ ảnh nền rõ nhất. Kiểu Đặc vẫn phủ màu lên thẻ."), cls: "pds-note" });
}

function patternEl(key: string): HTMLElement {
  const el = createDiv({ cls: "pd-bg is-pattern" });
  el.appendChild(activeDocument.importNode(new DOMParser().parseFromString(bgPatternSvg(key), "image/svg+xml").documentElement, true));
  return el;
}
