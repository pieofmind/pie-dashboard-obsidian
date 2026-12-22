import type { DashboardThemeConfig } from "./types";
import { vt } from "./i18n";

/**
 * Vai trò màu (ADR-0011). Widget chỉ gọi màu qua Vai trò, không gọi tên sắc.
 * Theme = họ có 1–2 bản theo Mode; mỗi bản khai giá trị cho các Vai trò dưới đây.
 *   Nền & chữ: bg · card · line · text · muted · faint     Nhấn: accent
 *   Thang dữ liệu: t1 (đậm nhất) … t5 (nhạt nhất)          — thiếu thì sinh từ Nhấn
 *   Trạng thái: over (vượt) · ok (tốt) · warn · bad          Phân loại: c1 … c5 (c5 = "khác", xám)
 */
export const ROLE_KEYS = [
  "bg", "card", "line", "text", "muted", "faint", "accent",
  "t1", "t2", "t3", "t4", "t5",
  "over", "ok", "warn", "bad",
  "c1", "c2", "c3", "c4", "c5",
] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];
export type RoleMap = Record<RoleKey, string>;
type VariantInput = Partial<RoleMap> & Pick<RoleMap, "bg" | "card" | "line" | "text" | "muted" | "faint" | "accent" | "over" | "ok" | "warn" | "bad" | "c1" | "c2" | "c3" | "c4" | "c5">;
export type VariantMode = "light" | "dark" | "auto";

export interface ThemeDef {
  id: string;
  label: string;
  source: string;
  variants: Partial<Record<VariantMode, VariantInput>>;
}

/** Màu theo prototype `theme-roles-v1` (nhánh prototype/theme-roles). Pie lấy từ brand pieofmind.work;
 *  5 bộ cộng đồng (MIT) theo bản chính thức em nhớ — ĐỐI CHIẾU LẠI nguồn trước khi phát hành. */
export const BUILTIN_THEMES: ThemeDef[] = [
  {
    id: "pie", label: "Pie", source: "Brand Pie of Mind",
    variants: {
      dark: { bg: "#121718", card: "#191F20", line: "#283133", text: "#D3DDDE", muted: "#8FA1A4", faint: "#4E5D60", accent: "#2CB5BE",
        t1: "#2CB5BE", t2: "#2896A4", t3: "#1F7480", t4: "#1A5560", t5: "#1E3438",
        over: "#7FE3E8", ok: "#6FD3A8", warn: "#FBBB83", bad: "#FF7881", c1: "#2CB5BE", c2: "#5B7FA6", c3: "#1F7480", c4: "#E8EEEF", c5: "#6B7779" },
      light: { bg: "#F1F5F5", card: "#FFFFFF", line: "#DCE5E6", text: "#142022", muted: "#5C6F72", faint: "#A3B2B4", accent: "#1F8E97",
        over: "#4E7DB0", ok: "#2E8F6A", warn: "#C27A2C", bad: "#D64550", c1: "#1F8E97", c2: "#4E7DB0", c3: "#145A62", c4: "#1B2A2C", c5: "#9AA7A9" },
    },
  },
  {
    // Bám theme Obsidian đang chạy: mọi giá trị là biến Obsidian, đổi theo live.
    id: "obsidian", label: vt("Theo Obsidian"), source: vt("Đọc màu theme Obsidian đang chạy"),
    variants: {
      auto: { bg: "var(--background-primary)", card: "var(--background-secondary)", line: "var(--background-modifier-border)",
        text: "var(--text-normal)", muted: "var(--text-muted)", faint: "var(--text-faint)", accent: "var(--interactive-accent)",
        over: "var(--color-cyan)", ok: "var(--color-green)", warn: "var(--color-yellow)", bad: "var(--color-red)",
        // Phân loại pha từ Nhấn như Pie (nhấn → nhấn trầm → nhấn đậm → mực → xám), không lấy --color-* cầu vồng chói.
        c1: "var(--interactive-accent)",
        c2: "color-mix(in oklab, var(--interactive-accent) 55%, var(--text-muted))",
        c3: "color-mix(in oklab, var(--interactive-accent) 55%, var(--text-normal))",
        c4: "color-mix(in oklab, var(--text-normal) 85%, var(--interactive-accent))",
        c5: "var(--text-faint)" },
    },
  },
  {
    id: "flexoki", label: "Flexoki", source: "Steph Ango · MIT",
    variants: {
      light: { bg: "#F2F0E5", card: "#FFFCF0", line: "#E6E4D9", text: "#100F0F", muted: "#6F6E69", faint: "#9F9D96", accent: "#205EA6",
        over: "#5E409D", ok: "#66800B", warn: "#AD8301", bad: "#AF3029", c1: "#205EA6", c2: "#24837B", c3: "#AD8301", c4: "#BC5215", c5: "#A02F6F" },
      dark: { bg: "#100F0F", card: "#1C1B1A", line: "#282726", text: "#CECDC3", muted: "#878580", faint: "#575653", accent: "#4385BE",
        over: "#8B7EC8", ok: "#879A39", warn: "#D0A215", bad: "#D14D41", c1: "#4385BE", c2: "#3AA99F", c3: "#D0A215", c4: "#DA702C", c5: "#CE5D97" },
    },
  },
  {
    id: "rose-pine", label: "Rosé Pine", // i18n-ignore: tên riêng
    source: vt("rosepinetheme.com · MIT (Dawn sáng, Moon tối)"),
    variants: {
      light: { bg: "#faf4ed", card: "#fffaf3", line: "#f2e9e1", text: "#575279", muted: "#6e6a86", faint: "#9893a5", accent: "#907aa9",
        over: "#286983", ok: "#56949f", warn: "#b8741f", bad: "#b4637a", c1: "#907aa9", c2: "#56949f", c3: "#b8741f", c4: "#d7827e", c5: "#286983" },
      dark: { bg: "#232136", card: "#2a273f", line: "#393552", text: "#e0def4", muted: "#a5a1c0", faint: "#6e6a86", accent: "#c4a7e7",
        over: "#ea9a97", ok: "#9ccfd8", warn: "#f6c177", bad: "#eb6f92", c1: "#c4a7e7", c2: "#9ccfd8", c3: "#f6c177", c4: "#ea9a97", c5: "#3e8fb0" },
    },
  },
  {
    id: "nord", label: "Nord", source: "nordtheme.com · MIT",
    variants: {
      dark: { bg: "#2E3440", card: "#3B4252", line: "#434C5E", text: "#ECEFF4", muted: "#D8DEE9", faint: "#7B88A1", accent: "#88C0D0",
        over: "#B48EAD", ok: "#A3BE8C", warn: "#EBCB8B", bad: "#D57780", c1: "#88C0D0", c2: "#A3BE8C", c3: "#EBCB8B", c4: "#D08770", c5: "#B48EAD" },
    },
  },
  {
    id: "catppuccin", label: "Catppuccin", source: "catppuccin.com · MIT (Mocha)",
    variants: {
      dark: { bg: "#11111b", card: "#1e1e2e", line: "#313244", text: "#cdd6f4", muted: "#a6adc8", faint: "#6c7086", accent: "#cba6f7",
        over: "#89dceb", ok: "#a6e3a1", warn: "#f9e2af", bad: "#f38ba8", c1: "#cba6f7", c2: "#89b4fa", c3: "#94e2d5", c4: "#fab387", c5: "#f5c2e7" },
    },
  },
  {
    id: "kanagawa", label: "Kanagawa", source: "rebelot/kanagawa.nvim · MIT",
    variants: {
      dark: { bg: "#16161D", card: "#1F1F28", line: "#2A2A37", text: "#DCD7BA", muted: "#C8C093", faint: "#727169", accent: "#7E9CD8",
        over: "#957FB8", ok: "#98BB6C", warn: "#E6C384", bad: "#E46876", c1: "#7E9CD8", c2: "#7AA89F", c3: "#E6C384", c4: "#FFA066", c5: "#957FB8" },
    },
  },
  {
    // Gỗ óc chó trên giấy kem. Bản sáng khai sẵn Thang; bản tối sinh từ Nhấn.
    id: "walnut", label: "Walnut", source: vt("Pie · gỗ óc chó (sáng + tối)"),
    variants: {
      light: { bg: "#F7F1E7", card: "#FFFDF9", line: "#EDE2D0", text: "#22170D", muted: "#7A6450", faint: "#B8A690", accent: "#8A5F32",
        t1: "#8A5F32", t2: "#A87A43", t3: "#C29660", t4: "#D6B78C", t5: "#F4EBDD",
        over: "#6E5A9E", ok: "#4F7A4A", warn: "#B8893E", bad: "#A2412E", c1: "#8A5F32", c2: "#4F6B3A", c3: "#966A20", c4: "#8A4F5E", c5: "#5A6A7A" },
      dark: { bg: "#1B1712", card: "#251E16", line: "#3A2F24", text: "#F4EBDD", muted: "#C2A886", faint: "#6E5A44", accent: "#C08A5B",
        over: "#B49AD9", ok: "#8FB07A", warn: "#E2C27F", bad: "#D9806A", c1: "#C08A5B", c2: "#8FB07A", c3: "#E2C27F", c4: "#C98A9A", c5: "#8AA0B0" },
    },
  },
];

/** Theme của bạn (file JSON trong vault) — nạp lúc mở plugin, đổi khi lưu/xoá. Tra sau Theme có sẵn. */
let userThemes: ThemeDef[] = [];
export const setUserThemes = (defs: ThemeDef[]): void => { userThemes = defs; };
export const getUserThemes = (): readonly ThemeDef[] => userThemes;
export const findTheme = (id: string): ThemeDef | undefined => BUILTIN_THEMES.find((t) => t.id === id) ?? userThemes.find((t) => t.id === id);

export interface ResolvedRoles {
  /** Mode THỰC của bản đang dùng — luôn light | dark. */
  mode: "light" | "dark";
  /** true khi Theme chỉ có một bản Mode: ô Chế độ phải khoá. */
  locked: boolean;
  roles: RoleMap;
}

const THANG_MIX = [100, 72, 50, 32, 16]; // % Nhấn trong t1..t5 (phần còn lại là màu thẻ)

/** Dựng Thang dữ liệu từ Nhấn bằng color-mix: giữ được cả khi Nhấn là biến CSS sống. */
function generatedScale(accent: string, card: string): Pick<RoleMap, "t1" | "t2" | "t3" | "t4" | "t5"> {
  const t = (p: number) => (p === 100 ? accent : `color-mix(in oklab, ${accent} ${p}%, ${card})`);
  return { t1: t(THANG_MIX[0]), t2: t(THANG_MIX[1]), t3: t(THANG_MIX[2]), t4: t(THANG_MIX[3]), t5: t(THANG_MIX[4]) };
}

/**
 * Phân giải Theme + Mode thành đủ 21 Vai trò. Hàm thuần.
 * `requested`: light | dark | auto (mọi giá trị khác, kể cả "system" cũ, coi là auto = theo Obsidian).
 * `accentOverride`: Nhấn người dùng chọn riêng cho dashboard — kéo cả Thang theo.
 * id lạ → null (không đoán).
 */
export function resolveThemeRoles(id: string, requested: string | undefined, obsidianIsDark: boolean, accentOverride?: string): ResolvedRoles | null {
  const def = findTheme(id);
  if (!def) return null;
  const want: "light" | "dark" = requested === "light" || requested === "dark" ? requested : obsidianIsDark ? "dark" : "light";
  let variant: VariantInput;
  let mode: "light" | "dark";
  let locked = false;
  if (def.variants.auto) {
    variant = def.variants.auto;
    mode = want; // bản "auto" gồm biến Obsidian, tự đổi theo Obsidian; Mode chỉ báo cho CSS đền bù
  } else if (def.variants.light && def.variants.dark) {
    mode = want;
    variant = def.variants[want]!;
  } else {
    mode = def.variants.dark ? "dark" : "light";
    variant = def.variants[mode]!;
    locked = true;
  }
  const accent = accentOverride || variant.accent;
  const hasScale = !accentOverride && (["t1", "t2", "t3", "t4", "t5"] as const).every((k) => variant[k]);
  const scale = hasScale ? ({ t1: variant.t1!, t2: variant.t2!, t3: variant.t3!, t4: variant.t4!, t5: variant.t5! }) : generatedScale(accent, variant.card);
  return { mode, locked, roles: { ...variant, accent, ...scale } };
}

/** Nhấn mặc định của Theme (dùng làm preset): bản tối nếu có, không thì bản đầu. */
export function defaultVariant(id: string): VariantInput | undefined {
  const v = findTheme(id)?.variants;
  return v ? (v.dark ?? v.auto ?? v.light) : undefined;
}

/** Theme cũ → Theme mới gần nhất (ADR-0011). `custom` là màu người dùng tự chọn nên giữ nguyên. */
const LEGACY_TO_NEAREST: Record<string, string> = {
  cozy: "kanagawa",
  "cozy-dark": "kanagawa",
  academia: "flexoki",
  "academia-dark": "flexoki",
  "soft-pink": "rose-pine",
  "enterprise-clean": "obsidian",
  operations: "pie",
  "operations-dark": "pie",
};

/**
 * Chuyển theme.id cũ sang Theme mới gần nhất khi ĐỌC (không ghi đè dữ liệu, không bump phiên bản).
 * Chỉ đổi phần màu (id, nhãn, Nhấn, nền); Kiểu dáng (font, thẻ, mật độ, bo góc, nền ảnh, chế độ) giữ nguyên.
 */
export function normalizeLegacyTheme(theme: DashboardThemeConfig | undefined): DashboardThemeConfig | undefined {
  if (!theme) return theme;
  const to = LEGACY_TO_NEAREST[theme.id];
  if (!to) return theme;
  const def = BUILTIN_THEMES.find((t) => t.id === to)!;
  const v = defaultVariant(to)!;
  return { ...theme, id: to as DashboardThemeConfig["id"], label: def.label, accent: v.accent, surface: v.bg };
}

/**
 * Áp một Theme có sẵn lên cấu hình theme của dashboard (hoặc Theme mặc định): đổi PHẦN MÀU
 * (id, nhãn, Nhấn, nền), giữ Kiểu dáng (font, thẻ, mật độ, bo góc, nền ảnh, chế độ). id lạ → trả nguyên.
 * Dùng chung cho popover Giao diện và hộp thoại Quản lý Theme.
 */
export function withBuiltinTheme(base: DashboardThemeConfig, id: string): DashboardThemeConfig {
  const def = findTheme(id);
  const v = def && defaultVariant(id);
  if (!def || !v) return base;
  return { ...base, id: id as DashboardThemeConfig["id"], label: def.label, accent: v.accent, surface: v.bg };
}
