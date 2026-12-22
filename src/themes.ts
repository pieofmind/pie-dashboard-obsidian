import { DashboardThemeConfig, DashboardThemeId } from "./types";
import { bgStyle } from "./data/dashboard-bg";
import { BUILTIN_THEMES, defaultVariant, resolveThemeRoles, ROLE_KEYS, type ResolvedRoles } from "./theme-roles";

export type ThemeMode = "light" | "dark" | "auto";

/** 3 lựa chọn chế độ cho popover Giao diện. */
export const THEME_MODES: Array<{ id: ThemeMode; label: string }> = [
  { id: "light", label: vt("Sáng") },
  { id: "dark", label: vt("Tối") },
  { id: "auto", label: vt("Theo theme") },
];

/**
 * Chế độ THỰC TẾ để gắn lên DOM. Luôn trả "light" hoặc "dark" — CSS chỉ cần lo 2 nhánh.
 * Mọi giá trị không phải light/dark (kể cả "system" của bản cũ, thiếu, hoặc rác) đều coi là
 * "theo Obsidian": an toàn nhất, không bao giờ ép sai chế độ lên dashboard cũ.
 */
export function resolveThemeMode(mode: string | undefined, obsidianIsDark: boolean): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  return obsidianIsDark ? "dark" : "light";
}

export const THEME_PRESETS = {
  "cozy": {
    id: "cozy",
    label: "Cozy",
    mode: "auto",
    accent: "#d08a5b",
    surface: "#1b1a17",
    radius: "soft",
    density: "cozy",
    font: "serif",
    cardStyle: "solid",
  },
  "academia": {
    id: "academia",
    label: "Academia",
    mode: "auto",
    accent: "#71967b",
    surface: "#111715",
    radius: "sharp",
    density: "compact",
    font: "serif",
    cardStyle: "outlined",
  },
  "soft-pink": {
    id: "soft-pink",
    label: "Soft pink",
    mode: "auto",
    accent: "#d77c95",
    surface: "#1d171b",
    radius: "soft",
    density: "cozy",
    font: "serif",
    cardStyle: "glass",
  },
  "enterprise-clean": {
    id: "enterprise-clean",
    label: "Enterprise clean",
    mode: "auto",
    accent: "#2f6db0",
    surface: "var(--background-secondary)",
    radius: "soft",
    density: "compact",
    font: "system",
    cardStyle: "outlined",
  },
  "operations": {
    id: "operations",
    label: "Operations",
    mode: "auto",
    // E5d — bám token file gốc (Student Life OS.html): accent #4f9f78, nền chính #0f1211.
    accent: "#4f9f78",
    surface: "#0f1211",
    radius: "sharp",
    density: "compact",
    font: "mono",
    cardStyle: "solid",
  },
  // "Obsidian Theme" — bám HOÀN TOÀN theme Obsidian đang active (spec #1). Khác 5 theme trên:
  // accent + surface là BIẾN Obsidian (không hex) nên user đổi theme/snippet/dark-mode → dashboard
  // đổi theo live. mode "auto" để bám sáng/tối Obsidian; ép sáng/tối sẽ kích lớp đền bù pin token
  // cố định (khóa cụm chế độ ở popover Giao diện). Bề mặt light/dark do 2 khối theme.css lo.
  // Màu tuỳ chỉnh — giá trị khởi đầu khi bấm "Tuỳ chỉnh" (nâu tối kiểu dark academia).
  "custom": {
    id: "custom",
    label: vt("Tuỳ chỉnh"),
    mode: "auto",
    accent: "#c08a5b",
    surface: "#1b1712",
    radius: "soft",
    density: "compact",
    font: "system",
    cardStyle: "solid",
  },
  "obsidian": {
    id: "obsidian",
    label: "Obsidian Theme",
    mode: "auto",
    accent: "var(--interactive-accent)",
    surface: "var(--background-secondary)",
    radius: "soft",
    density: "cozy",
    font: "system",
    cardStyle: "solid",
  },
  // Theme theo Vai trò màu (ADR-0011): màu thật nằm ở theme-roles.ts; preset chỉ giữ Kiểu dáng mặc định.
  ...(Object.fromEntries(
    BUILTIN_THEMES.filter((t) => t.id !== "obsidian").map((t) => {
      const v = defaultVariant(t.id)!;
      return [t.id, { id: t.id, label: t.label, mode: "auto", accent: v.accent, surface: v.bg, radius: "soft", density: "cozy", font: "system", cardStyle: "solid" }];
    })
  ) as Record<string, DashboardThemeConfig>),
} as Record<DashboardThemeId, DashboardThemeConfig>;

// S28a — id cũ (bỏ hậu tố -dark) → id mới. Migration v14→v15 ghi lại data SỐNG; alias này là lưới
// an toàn cho data KHÔNG qua migration (import dashboard, template chia sẻ, dữ liệu cũ lạc chỗ).
const THEME_ID_ALIASES: Record<string, DashboardThemeId> = {
  "cozy-dark": "cozy",
  "academia-dark": "academia",
  "operations-dark": "operations",
};

/** Theme cũ — vẫn render đúng cho dashboard đang dùng, nhưng không còn trong danh sách chọn. */
export const LEGACY_THEME_IDS = ["cozy", "academia", "soft-pink", "enterprise-clean", "operations"];

/** Nền sáng hay tối theo độ chói tương đối (WCAG). Màu không đọc được → tối. */
export function customMode(hex: string): "light" | "dark" {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? "").trim());
  if (!m) return "dark";
  const lin = (i: number) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4) > 0.4 ? "light" : "dark";
}

export const FONT_CHOICES: Array<[string, string]> = [
  ["obsidian", vt("Theo Obsidian")],
  ["serif", "Serif"],
  ["sans", "Sans"],
  ["mono", "Mono"],
  ["inter", "Inter"],
  ["bevietnam", "Be Vietnam Pro"],
  ["montserrat", "Montserrat"],
  ["nunito", "Nunito"],
  ["lora", "Lora"],
  ["playfair", "Playfair Display"],
  ["dancing", vt("Viết tay — Dancing Script")],
  ["pangolin", vt("Viết tay — Pangolin")],
];

/** Tên font an toàn để ghép vào CSS (chữ/số/khoảng trắng/gạch nối, ≤ 60 ký tự). */
import { safeFontName } from "./data/font-name";
import { vt } from "./i18n";
export { safeFontName };

/** Giá trị font → font-family CSS; "" = không ghi đè (theo Obsidian / theo `font` cũ). */
export function fontStack(v: string | undefined): string {
  switch (v) {
    case undefined:
    case "":
    case "obsidian":
      return "";
    case "serif":
      return 'Georgia, "Times New Roman", serif';
    case "sans":
      return '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif';
    case "mono":
      return "var(--font-monospace)";
    case "dancing":
      return '"Pie Dancing Script", cursive';
    case "pangolin":
      return '"Pie Pangolin", sans-serif';
    case "inter":
      return '"Pie Inter", sans-serif';
    case "bevietnam":
      return '"Pie Be Vietnam Pro", sans-serif';
    case "montserrat":
      return '"Pie Montserrat", sans-serif';
    case "nunito":
      return '"Pie Nunito", sans-serif';
    case "lora":
      return '"Pie Lora", Georgia, serif';
    case "playfair":
      return '"Pie Playfair Display", Georgia, serif';
    default: {
      const name = safeFontName(v);
      return name ? `"${name}", var(--font-interface-theme, sans-serif)` : "";
    }
  }
}

export function getThemePreset(id: DashboardThemeId | undefined): DashboardThemeConfig {
  const norm = id ? THEME_ID_ALIASES[id] ?? id : "enterprise-clean";
  return THEME_PRESETS[norm] || THEME_PRESETS["enterprise-clean"];
}

/* ══════════ BỀ MẶT THEME (theme surface) — MỘT spec, HAI applier ══════════
 * "Bề mặt theme" = toàn bộ dấu vết theme trên DOM mà CSS đọc được: data-attr (palette/mode/
 * density/font/card-style/radius) + biến CSS inline (accent/surface/theme-radius — giá trị màu,
 * không nhét vào attr được). Trước đây view.ts tự bơm cả hai loại, còn PdModal chỉ copy attr —
 * hai nơi cùng biết NGẦM một interface, mỗi nơi một nửa → modal mất accent (Nguyên bắt 2026-09-05).
 * Từ giờ spec khai MỘT chỗ tại đây; view.ts và PdModal chỉ gọi applier, thêm field mới là cả
 * dashboard lẫn modal tự ăn theo. */

/** Ngữ cảnh một lần áp: Vai trò đã phân giải (null = Theme cũ, CSS palette theo data-theme lo). */
interface SurfaceCtx { mode: "light" | "dark"; r: ResolvedRoles | null }

const THEME_SURFACE_ATTRS: Record<string, (t: DashboardThemeConfig, c: SurfaceCtx) => string> = {
  "data-theme": (t) => t.id,
  "data-mode": (_t, c) => c.mode,
  "data-roles": (_t, c) => (c.r ? "on" : ""),
  "data-density": (t) => t.density,
  "data-font": (t) => t.font,
  "data-card-style": (t) => t.cardStyle,
  "data-radius": (t) => t.radius,
  "data-head-case": (t) => t.headCase ?? "",
  "data-bg": (t) => (bgStyle(t.background) ? "on" : "off"),
};
/** Token Obsidian tự tham chiếu (var(--text-normal) cho --text-normal) sẽ vô hiệu → bỏ qua, để Obsidian tự đổi. */
const roleText = (c: SurfaceCtx, k: "text" | "muted" | "faint", obs: string): string => {
  const v = c.r?.roles[k] ?? "";
  return v === `var(${obs})` ? "" : v;
};
const THEME_SURFACE_VARS: Record<string, (t: DashboardThemeConfig, c: SurfaceCtx) => string> = {
  "--pd-accent": (t, c) => c.r?.roles.accent ?? t.accent,
  "--pd-surface": (t, c) => c.r?.roles.bg ?? t.surface,
  "--pd-theme-radius": (t) => t.radius,
  // Vai trò màu (rỗng với Theme cũ → applier gỡ ghi đè, CSS palette cũ chạy như trước).
  "--pd-main-bg": (_t, c) => c.r?.roles.bg ?? "",
  "--pd-card-bg": (_t, c) => c.r?.roles.card ?? "",
  "--pd-card-2": (_t, c) => (c.r ? `color-mix(in srgb, ${c.r.roles.card} 94%, ${c.r.roles.text})` : ""),
  "--pd-card-border": (_t, c) => c.r?.roles.line ?? "",
  "--pd-hair": (_t, c) => c.r?.roles.line ?? "",
  "--pd-faint": (_t, c) => c.r?.roles.faint ?? "",
  "--pd-glass-base": (_t, c) => c.r?.roles.bg ?? "",
  "--text-normal": (_t, c) => roleText(c, "text", "--text-normal"),
  "--text-muted": (_t, c) => roleText(c, "muted", "--text-muted"),
  "--text-faint": (_t, c) => roleText(c, "faint", "--text-faint"),
  "color-scheme": (_t, c) => (c.r ? c.mode : ""),
  ...Object.fromEntries(
    ROLE_KEYS.filter((k) => /^(t[1-5]|over|ok|warn|bad|c[1-5])$/.test(k)).map((k) => [`--pd-${k}`, (_t: DashboardThemeConfig, c: SurfaceCtx) => c.r?.roles[k] ?? ""])
  ),
  // Rỗng = gỡ ghi đè (applier removeProperty) → theo data-font / Obsidian.
  "--font-interface": (t) => fontStack(t.bodyFont),
  "--pd-head": (t) => fontStack(t.headFont),
  "--pd-card-alpha": (t) => String(bgStyle(t.background)?.cardOpacity ?? ""),
  "--pd-card-blur": (t) => { const b = bgStyle(t.background); return b ? `${b.cardBlur}px` : ""; },
};

/** Bơm bề mặt theme từ object cấu hình lên element gốc (.pd-root). */
export function applyThemeSurface(el: HTMLElement, theme: DashboardThemeConfig, obsidianIsDark: boolean): void {
  // Theme theo Vai trò: Mode = bản của Theme (khoá khi chỉ có một bản). Theme cũ giữ cách cũ.
  const r = resolveThemeRoles(theme.id, theme.mode, obsidianIsDark);
  // Tuỳ chỉnh: sáng/tối theo chính màu nền đã chọn, không theo Obsidian.
  const mode = r ? r.mode : theme.id === "custom" ? customMode(theme.surface) : resolveThemeMode(theme.mode, obsidianIsDark);
  const ctx: SurfaceCtx = { mode, r };
  for (const [attr, pick] of Object.entries(THEME_SURFACE_ATTRS)) el.setAttribute(attr, pick(theme, ctx));
  for (const [prop, pick] of Object.entries(THEME_SURFACE_VARS)) {
    const v = pick(theme, ctx);
    if (v) el.style.setProperty(prop, v);
    else el.style.removeProperty(prop);
  }
}

/** Sao bề mặt theme từ .pd-root đang mở sang element khác (.pd-scope của modal).
 *  Copy DOM→DOM thay vì nhận theme object: modal không cần biết store/dashboard nào đang active. */
export function copyThemeSurface(src: HTMLElement, dst: HTMLElement): void {
  for (const attr of Object.keys(THEME_SURFACE_ATTRS)) {
    const v = src.getAttribute(attr);
    if (v) dst.setAttribute(attr, v);
  }
  for (const prop of Object.keys(THEME_SURFACE_VARS)) {
    const v = src.style.getPropertyValue(prop);
    if (v) dst.style.setProperty(prop, v);
  }
}

/** Popup mount THẲNG ra document.body (icon picker, date-range) nằm NGOÀI .pd-root/.pd-scope nên
 *  token --pd-* không phân giải (border/accent rỗng, nền rơi về Obsidian). Gắn .pd-scope + copy bề
 *  mặt theme từ scope gần anchor nhất (modal đang mở hoặc dashboard) để popup ăn đúng theme. */
export function scopePopupToTheme(popup: HTMLElement, anchor: HTMLElement): void {
  const src =
    anchor.closest<HTMLElement>(".pd-scope, .pd-root") ||
    activeDocument.querySelector<HTMLElement>(".pd-root");
  popup.addClass("pd-scope");
  if (src) copyThemeSurface(src, popup);
}
