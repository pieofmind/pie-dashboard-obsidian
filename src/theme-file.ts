// #18 — Theme của bạn = file JSON chuẩn DTCG (ADR-0011). Hàm thuần: xuất/đọc/làm sạch, không chạm vault.
// Dữ liệu vào là KHÔNG tin cậy (file người khác đưa): chỉ nhận màu hex, tên bị lọc, không chạy gì.
import type { RoleKey, RoleMap } from "./theme-roles";
import { vt } from "./i18n";

export type ThemeVariantMode = "light" | "dark";
/** Một bản Mode: 16 Vai trò bắt buộc đủ; Thang t1–t5 thiếu thì Pie sinh từ Nhấn. */
export type UserVariant = Omit<RoleMap, "t1" | "t2" | "t3" | "t4" | "t5"> & Partial<Pick<RoleMap, "t1" | "t2" | "t3" | "t4" | "t5">>;
export interface UserThemeData {
  name: string;
  variants: Partial<Record<ThemeVariantMode, UserVariant>>;
}
export type ParseResult = { ok: true; theme: UserThemeData } | { ok: false; error: string };

/** Vai trò → đường dẫn khoá trong file (bản trong ticket #18). */
export const DTCG_PATH: Record<RoleKey, string[]> = {
  bg: ["background"], card: ["surface"], line: ["border"], accent: ["accent"],
  text: ["text", "primary"], muted: ["text", "muted"], faint: ["text", "faint"],
  over: ["status", "over"], ok: ["status", "success"], warn: ["status", "warning"], bad: ["status", "danger"],
  t1: ["scale", "1"], t2: ["scale", "2"], t3: ["scale", "3"], t4: ["scale", "4"], t5: ["scale", "5"],
  c1: ["category", "1"], c2: ["category", "2"], c3: ["category", "3"], c4: ["category", "4"], c5: ["category", "5"],
};
const ROLES = Object.keys(DTCG_PATH) as RoleKey[];
const SCALE: RoleKey[] = ["t1", "t2", "t3", "t4", "t5"];
export const REQUIRED_ROLES: RoleKey[] = ["bg", "card", "text", "accent"];

/** Chuẩn hoá #rgb/#rrggbb/#rrggbbaa → chữ thường; giá trị khác (rgb(), tên màu, var()) → null. */
export function normHex(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(s)) return s;
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : null;
}

/** Tên Theme là chuỗi người dùng: bỏ ký tự điều khiển, `<>`, dấu đường dẫn; gọn khoảng trắng; ≤ 40 ký tự. */
export function cleanThemeName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  // eslint-disable-next-line no-control-regex -- tên theme không được chứa ký tự điều khiển
  return raw.replace(/[\u0000-\u001f\u007f<>\\/:*?"|`{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

/** id ổn định từ tên (dùng làm tên file và theme.id). Bỏ dấu tiếng Việt. */
export function themeSlug(name: string): string {
  const s = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s || "theme";
}
export const USER_THEME_PREFIX = "user-";
export const userThemeId = (name: string): string => USER_THEME_PREFIX + themeSlug(name);

const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
/** Trộn hai màu hex: p% của a + (100−p)% của b. */
export function mixHex(a: string, b: string, p: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((v, i) => Math.round((v * p + y[i] * (100 - p)) / 100).toString(16).padStart(2, "0")).join("");
}

/** Vai trò thiếu → Pie tự bù từ 4 vai trò bắt buộc (hex thật, để xuất ra vẫn đọc lại được). */
export function fillVariant(p: Partial<Record<RoleKey, string>>): UserVariant {
  const bg = p.bg!, card = p.card!, text = p.text!, accent = p.accent!;
  const fb: Record<string, string> = {
    line: mixHex(text, bg, 14), muted: mixHex(text, bg, 62), faint: mixHex(text, bg, 38),
    over: accent, ok: "#4b915f", warn: "#e0a82e", bad: "#c05656",
    c1: accent, c2: "#4b8fd6", c3: "#2f9c9c", c4: "#d08a5b", c5: mixHex(text, bg, 40),
  };
  const out: Record<string, string> = { bg, card, text, accent };
  for (const k of ROLES) if (k !== "bg" && k !== "card" && k !== "text" && k !== "accent") { const v = p[k] ?? (SCALE.includes(k) ? undefined : fb[k]); if (v) out[k] = v; }
  return out as unknown as UserVariant;
}

const leaf = (v: string) => ({ $value: v, $type: "color" });
/** Xuất một Theme ra object DTCG (JSON.stringify là ra file). */
export function toDtcg(t: UserThemeData): Record<string, unknown> {
  const out: Record<string, unknown> = { name: t.name };
  for (const mode of ["light", "dark"] as const) {
    const v = t.variants[mode];
    if (!v) continue;
    const tree: Record<string, unknown> = {};
    for (const k of ROLES) {
      const val = (v as Record<string, string | undefined>)[k];
      if (!val) continue;
      const path = DTCG_PATH[k];
      if (path.length === 1) tree[path[0]] = leaf(val);
      else ((tree[path[0]] ??= {}) as Record<string, unknown>)[path[1]] = leaf(val);
    }
    out[mode] = tree;
  }
  return out;
}

const dig = (tree: unknown, path: string[]): unknown => {
  let n = tree;
  for (const p of path) { if (!n || typeof n !== "object" || Array.isArray(n)) return undefined; n = (n as Record<string, unknown>)[p]; }
  return n && typeof n === "object" ? (n as Record<string, unknown>).$value : undefined;
};

/** Đọc lại file Theme của bạn (định dạng khoá cố định). Thiếu vai trò bắt buộc / không có bản nào → từ chối. */
export function fromDtcg(json: unknown): ParseResult {
  if (!json || typeof json !== "object" || Array.isArray(json)) return { ok: false, error: vt("File không phải một đối tượng JSON.") };
  const src = json as Record<string, unknown>;
  const name = cleanThemeName(src.name);
  if (!name) return { ok: false, error: vt("Thiếu tên Theme.") };
  const variants: UserThemeData["variants"] = {};
  for (const mode of ["light", "dark"] as const) {
    const tree = src[mode];
    if (tree === undefined) continue;
    const got: Partial<Record<RoleKey, string>> = {};
    for (const k of ROLES) { const h = normHex(dig(tree, DTCG_PATH[k])); if (h) got[k] = h; }
    const miss = REQUIRED_ROLES.filter((k) => !got[k]);
    if (miss.length) return { ok: false, error: vt("Bản {v0} thiếu màu hợp lệ: {v1}.", { v0: mode === "light" ? vt("sáng") : vt("tối"), v1: miss.join(", ") }) };
    variants[mode] = fillVariant(got);
  }
  if (!variants.light && !variants.dark) return { ok: false, error: vt("Không có bản sáng hay tối nào.") };
  return { ok: true, theme: { name, variants } };
}

/** id chưa ai dùng: `base`, rồi `base-2`, `base-3`… */
export function uniqueThemeId(base: string, taken: readonly string[]): string {
  if (!taken.includes(base)) return base;
  let i = 2;
  while (taken.includes(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/** Độ sáng tương đối thô của #rrggbb (0–1): đủ để chọn bản sáng/tối cho Theme cũ. */
const luma = (h: string): number => { const [r, g, b] = rgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

/** #19 — Theme lưu kiểu cũ (gói màu + font + thẻ…) → Theme của bạn: chỉ phần màu (Nhấn + Nền), vai trò còn lại Pie tự bù.
 *  Không chuyển được (màu là biến CSS, không phải hex) → null: giữ nguyên bản cũ, không mất dữ liệu. */
export function legacyToUserTheme(st: { name: string; theme: { accent: string; surface: string } }): UserThemeData | null {
  const accent = normHex(st.theme.accent), bg = normHex(st.theme.surface);
  const name = cleanThemeName(st.name);
  if (!accent || !bg || !name) return null;
  const dark = luma(bg) < 0.5;
  const text = dark ? "#e6e6e6" : "#1a1a1a";
  const v = fillVariant({ bg, card: mixHex(text, bg, 6), text, accent });
  return { name, variants: { [dark ? "dark" : "light"]: v } };
}

/** Những Theme cũ CHƯA có file (trùng tên + Nhấn + Nền = đã chuyển rồi) → chạy hai lần không nhân đôi. */
export function legacyToConvert<T extends { name: string; theme: { accent: string; surface: string } }>(
  saved: readonly T[],
  existing: readonly UserThemeData[]
): Array<{ src: T; data: UserThemeData }> {
  const out: Array<{ src: T; data: UserThemeData }> = [];
  for (const src of saved) {
    const data = legacyToUserTheme(src);
    if (!data) continue;
    const key = (d: UserThemeData) => JSON.stringify([d.name, Object.values(d.variants).map((x) => [x.accent, x.bg])]);
    if (existing.some((e) => key(e) === key(data)) || out.some((o) => key(o.data) === key(data))) continue;
    out.push({ src, data });
  }
  return out;
}
