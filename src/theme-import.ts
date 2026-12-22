// #20 — Nhập design system: đọc file token JSON chuẩn DTCG → đoán vai trò → Theme của bạn. Hàm thuần.
// File là dữ liệu KHÔNG tin cậy: không chạy JS, không đọc CSS/Tailwind, không AI; chỉ nhận màu hex, giới hạn cỡ/độ sâu.
import { cleanThemeName, fillVariant, normHex, type ParseResult, type ThemeVariantMode } from "./theme-file";
import type { RoleKey } from "./theme-roles";
import { vt } from "./i18n";

export interface Token { path: string; hex: string }
export type RoleMapping = Partial<Record<RoleKey, string>>; // vai trò → path của token
export const MAX_NODES = 5000;
const MAX_DEPTH = 12;
const MAX_ALIAS = 8;

/** Vai trò bắt buộc để lưu được (còn lại Pie tự bù). */
export const REQUIRED: Array<[RoleKey, string]> = [["accent", vt("Nhấn")], ["bg", vt("Nền")], ["card", vt("Mặt thẻ")], ["text", vt("Chữ")]];

/** DTCG: $value là chuỗi hay (bản mới) object có `hex`. */
const rawValue = (v: unknown): string | undefined => (typeof v === "string" ? v : v && typeof (v as { hex?: unknown }).hex === "string" ? (v as { hex: string }).hex : undefined);

/** Lấy mọi token màu (giải alias `{a.b.c}`, chặn alias vòng và quá sâu). Không phải JSON/không có màu → error. */
export function parseTokens(text: string): { tokens: Token[]; error?: string } {
  let root: unknown;
  try { root = JSON.parse(text); } catch { return { tokens: [], error: vt("Không phải JSON hợp lệ.") }; }
  const raw = new Map<string, string>();
  let nodes = 0;
  const walk = (o: unknown, path: string[], depth: number): void => {
    if (!o || typeof o !== "object" || Array.isArray(o) || depth > MAX_DEPTH || ++nodes > MAX_NODES) return;
    const rec = o as Record<string, unknown>;
    if ("$value" in rec) { const v = rawValue(rec.$value); if (v !== undefined) raw.set(path.join("."), v); return; }
    for (const [k, x] of Object.entries(rec)) if (!k.startsWith("$")) walk(x, [...path, k], depth + 1);
  };
  walk(root, [], 0);
  const resolve = (v: string, seen: string[]): string | undefined => {
    const m = /^\{(.+)\}$/.exec(v.trim());
    if (!m) return v;
    if (seen.length >= MAX_ALIAS || seen.includes(m[1])) return undefined; // alias vòng / quá sâu
    const next = raw.get(m[1]);
    return next === undefined ? undefined : resolve(next, [...seen, m[1]]);
  };
  const tokens: Token[] = [];
  for (const [path, v] of raw) { const r = resolve(v, [path]); const hex = r === undefined ? null : normHex(r); if (hex) tokens.push({ path, hex }); }
  return tokens.length ? { tokens } : { tokens, error: vt("Không tìm thấy màu hex nào trong file.") };
}

const RULES: Array<[RegExp, RoleKey | ((m: RegExpMatchArray) => RoleKey)]> = [
  [/scale\.([1-5])$/, (m) => `t${m[1]}` as RoleKey], [/category\.([1-5])$/, (m) => `c${m[1]}` as RoleKey],
  [/(^|\.)(accent|primary-color|brand-primary)$/, "accent"],
  [/(^|\.)(background|bg|canvas|page)$/, "bg"], [/(^|\.)(surface|card|panel)$/, "card"],
  [/border|divider|stroke|(^|\.)line$/, "line"],
  [/faint|disabled|placeholder/, "faint"], [/muted|secondary|subtle/, "muted"],
  [/(^|\.)(text|fg|foreground|ink)(\.primary)?$/, "text"],
  [/success|positive|(^|\.)ok$/, "ok"], [/warn|caution/, "warn"], [/danger|error|negative/, "bad"], [/(^|\.)(over|exceed)$/, "over"],
];
const lum = (h: string): number => { const n = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) / 255; };

/** Đoán vai trò theo tên token; nhóm có ≥ 5 bậc số (50–900) → 5 bậc cho Thang theo Mode (nền tối: bậc sáng hơn). */
export function guessRoles(tokens: readonly Token[]): RoleMapping {
  const map: RoleMapping = {};
  for (const t of tokens) for (const [re, role] of RULES) {
    const m = t.path.match(re);
    if (!m) continue;
    const r = typeof role === "function" ? role(m) : role;
    if (!map[r]) map[r] = t.path;
    break;
  }
  if (!map.t1) {
    const groups = new Map<string, Array<[number, string]>>();
    for (const t of tokens) { const m = /^(.*)\.(\d+)$/.exec(t.path); if (m) groups.set(m[1], [...(groups.get(m[1]) ?? []), [+m[2], t.path]]); }
    const g = [...groups.values()].find((x) => x.length >= 5)?.sort((a, b) => a[0] - b[0]);
    if (g) {
      const bg = tokens.find((t) => t.path === map.bg)?.hex ?? "#ffffff";
      const pick = lum(bg) < 0.4 ? [0.25, 0.4, 0.55, 0.7, 0.85] : [0.75, 0.6, 0.45, 0.3, 0.1];
      pick.forEach((p, i) => (map[`t${i + 1}` as RoleKey] = g[Math.round(p * (g.length - 1))][1]));
    }
  }
  return map;
}

/** Vai trò bắt buộc còn thiếu (nhãn tiếng Việt) — rỗng thì lưu được. */
export const missingRequired = (map: RoleMapping): string[] => REQUIRED.filter(([k]) => !map[k]).map(([, l]) => l);

/** Gán vai trò → Theme (một bản; Mode tự khoá theo Nền: nền tối → bản tối). Thiếu bắt buộc/tên rỗng → từ chối. */
export function buildImportedTheme(name: string, tokens: readonly Token[], map: RoleMapping): ParseResult {
  const clean = cleanThemeName(name);
  if (!clean) return { ok: false, error: vt("Đặt tên cho Theme.") };
  const miss = missingRequired(map);
  if (miss.length) return { ok: false, error: vt("Thiếu vai trò bắt buộc: {v0}.", { v0: miss.join(", ") }) };
  const byPath = new Map(tokens.map((t) => [t.path, t.hex]));
  const picked: Partial<Record<RoleKey, string>> = {};
  for (const [k, p] of Object.entries(map)) { const h = p ? byPath.get(p) : undefined; if (h) picked[k as RoleKey] = h; }
  if (REQUIRED.some(([k]) => !picked[k])) return { ok: false, error: vt("Token đã chọn không còn trong file.") };
  const mode: ThemeVariantMode = lum(picked.bg!) < 0.4 ? "dark" : "light";
  return { ok: true, theme: { name: clean, variants: { [mode]: fillVariant(picked) } } };
}
