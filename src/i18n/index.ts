import en from "./en.json";

/**
 * i18n kiểu gettext: chuỗi tiếng Việt là khoá. Ở "vi", vt() trả đúng chuỗi truyền vào (chỉ thay {biến}),
 * nên bản tiếng Việt không đổi ký tự nào. Ở "en", tra src/i18n/en.json; thiếu thì trả bản Việt.
 * Module này không import `obsidian` để module thuần dùng được vt() trong gate Node. Ngôn ngữ do ./detect
 * đặt (main.ts import nó ĐẦU TIÊN, trước mọi chuỗi khai ở đầu module); không có detect → vi.
 */
export type Lang = "vi" | "en";
type Vars = Record<string, string | number | null | undefined>; // null/undefined in ra "null"/"undefined" như template literal cũ (bản vi giữ nguyên từng byte)

const EN: Record<string, string> = en;

let current: Lang = "vi";

export function lang(): Lang {
  return current;
}

/** Đặt ngôn ngữ: ./detect gọi lúc nạp plugin; gate/test gọi để thử. */
export function setLang(l: Lang): void {
  current = l;
}

/** Locale cho Intl / toLocale*String. */
export function locale(): string {
  return current === "vi" ? "vi-VN" : "en-US";
}

function fill(s: string, vars?: Vars): string {
  if (!vars) return s;
  // {n:day|days}: số ít khi biến = 1, còn lại số nhiều (chỉ bản en dùng; chuỗi vi không có dạng này).
  return s
    .replace(/\{(\w+):([^|}]*)\|([^}]*)\}/g, (m, k: string, one: string, many: string) => (k in vars ? (Number(vars[k]) === 1 ? one : many) : m))
    .replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** `ctx`: cùng một chữ Việt mà hai nghĩa ở tiếng Anh (vd "Kiểu" = Type / Style) → khoá en là "ctx|chữ Việt". */
export function vt(vi: string, vars?: Vars, ctx?: string): string {
  if (current === "vi") return fill(vi, vars);
  return fill((ctx ? EN[ctx + "|" + vi] : undefined) ?? EN[vi] ?? vi, vars);
}

const VI_WEEKDAY = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

/** Nhãn tháng ngắn: vi "T3", en "Mar". `m` = 1..12. */
export function monthShort(m: number): string {
  return current === "vi" ? `T${m}` : new Date(2000, m - 1, 1).toLocaleString("en-US", { month: "short" });
}

/** Nhãn thứ ngắn, thứ Hai đầu tuần: vi "T2"…"CN", en "Mon"…"Sun". `i` = 0 (thứ Hai)..6 (Chủ nhật). */
export function weekdayShort(i: number): string {
  return vt(VI_WEEKDAY[i], undefined, "weekday");
}

interface DayOpts { year?: boolean; /** Chỉ bản vi: "08/03" (mặc định) hay "8/3". */ pad?: boolean }

const asDay = (d: Date | string): Date => (typeof d === "string" ? new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) : d);

/** Ngày gọn: vi "08/03[/2027]", en "Mar 8[, 2027]" — en dùng tên tháng vì 08/03 người Mỹ đọc là 3 tháng 8. Chuỗi vào là "YYYY-MM-DD…". */
export function dayMonth(day: Date | string, { year = false, pad = true }: DayOpts = {}): string {
  const d = asDay(day);
  if (current === "en") return `${monthShort(d.getMonth() + 1)} ${d.getDate()}${year ? `, ${d.getFullYear()}` : ""}`;
  const p = (n: number) => String(n).padStart(pad ? 2 : 1, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}${year ? `/${d.getFullYear()}` : ""}`;
}

/** Khoảng ngày trong một tuần/tháng: vi "08 – 14/03/2027", en "Mar 8 – 14, 2027". */
export function dayRange(from: Date | string, to: Date | string): string {
  const [a, b] = [asDay(from), asDay(to)];
  const sameMonth = a.getMonth() === b.getMonth();
  if (current === "en") return `${dayMonth(a)} – ${sameMonth ? "" : `${monthShort(b.getMonth() + 1)} `}${b.getDate()}, ${b.getFullYear()}`;
  return `${sameMonth ? String(a.getDate()).padStart(2, "0") : dayMonth(a)} – ${dayMonth(b, { year: true })}`;
}

/** Đơn vị giờ/phút viết tắt trong thời lượng ("7g 24p" / "7h 24m"). */
export const unitH = (): string => (current === "vi" ? "g" : "h");
export const unitM = (): string => (current === "vi" ? "p" : "m");
