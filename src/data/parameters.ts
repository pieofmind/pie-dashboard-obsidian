// #62 — Parameter: giá trị người xem đặt, dùng trong trường tính toán qua `[@tên]`. THUẦN (không DOM/Obsidian).
// Khai báo nằm trong config Bộ lọc cách "param" (mặc định lưu trong Dashboard → Undo/redo được như mọi widget);
// giá trị đang chọn là Trạng thái tạm của view. Giá trị từ ô nhập / link là input KHÔNG tin cậy: kiểm kiểu,
// khoảng, danh sách ở đây trước khi vào biểu thức (`bindParams` chỉ nhận số hữu hạn / chữ).
import type { ParamValues } from "./expr";

export type ParamType = "number" | "text";
export type ParamControl = "input" | "slider" | "list";

export interface ParamDef {
  name: string;
  type: ParamType;
  control: ParamControl;
  default: number | string;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<number | string>;
}

export const PARAM_MAX_NAME = 60;
export const PARAM_MAX_TEXT = 500;
const MAX_OPTIONS = 100;

/** Số từ config/ô nhập: số hữu hạn hoặc chuỗi số; còn lại undefined. */
const num = (x: unknown): number | undefined => {
  const n = typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const blank = (x: unknown): boolean => x === undefined || x === null || `${x as string}`.trim() === "";

/** Đọc khai báo Parameter từ config Bộ lọc. Sai → thông báo tiếng Việt để control hiện thay cho ô chọn. */
export function readParamDef(config: Record<string, unknown>): { ok: true; def: ParamDef } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const name = typeof config.paramName === "string" ? config.paramName.trim() : "";
  if (!name) return fail("Đặt tên Parameter trong phần Sửa (vd CPL mục tiêu).");
  // [ ] cắt tham chiếu, › là dấu Field qua Quan hệ — tên chứa chúng không tham chiếu được bằng [@tên].
  if (name.length > PARAM_MAX_NAME || /[[\]›]/.test(name)) return fail(`Tên Parameter không được chứa [ ] › và tối đa ${PARAM_MAX_NAME} ký tự.`);
  const type: ParamType = config.paramType === "text" ? "text" : "number";
  const control: ParamControl = config.paramControl === "slider" || config.paramControl === "list" ? config.paramControl : "input";
  const rawOptions = typeof config.paramOptions === "string" ? config.paramOptions.split(",").map((s) => s.trim()).filter(Boolean) : [];
  if (rawOptions.length > MAX_OPTIONS) return fail(`Danh sách tối đa ${MAX_OPTIONS} giá trị.`);
  const options = type === "number" ? rawOptions.map(num) : rawOptions;
  if (options.some((o) => o === undefined || (typeof o === "string" && o.length > PARAM_MAX_TEXT))) return fail("Danh sách có giá trị không phải số.");
  if (control === "list" && !options.length) return fail("Nhập danh sách giá trị, cách nhau bằng dấu phẩy.");
  if (control === "slider" && type !== "number") return fail("Thanh trượt chỉ dùng cho Parameter kiểu Số.");
  const min = type === "number" ? num(config.paramMin) : undefined;
  const max = type === "number" ? num(config.paramMax) : undefined;
  const step = type === "number" ? num(config.paramStep) : undefined;
  if (control === "slider" && (min === undefined || max === undefined)) return fail("Thanh trượt cần Nhỏ nhất và Lớn nhất.");
  if (min !== undefined && max !== undefined && min > max) return fail("Nhỏ nhất phải nhỏ hơn hoặc bằng Lớn nhất.");
  if (step !== undefined && step <= 0) return fail("Bước phải lớn hơn 0.");
  const base: Omit<ParamDef, "default"> = {
    name, type, control,
    ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}), ...(step !== undefined ? { step } : {}),
    ...(options.length ? { options: options as Array<number | string> } : {}),
  };
  const fallback = options[0] ?? (type === "number" ? min ?? 0 : "");
  const def = blank(config.paramDefault) ? fallback : validateParamValue({ ...base, default: fallback }, config.paramDefault);
  if (def === undefined) return fail(type === "number" ? `Giá trị mặc định phải là số${rangeText(base)}.` : "Giá trị mặc định phải nằm trong danh sách.");
  return { ok: true, def: { ...base, default: def } };
}

/** " từ 10 đến 200" — gợi ý khoảng khi nhập sai (số theo một kiểu tiếng Anh, không định dạng nghìn). */
export function rangeText(def: Pick<ParamDef, "min" | "max">): string {
  if (def.min !== undefined && def.max !== undefined) return ` từ ${def.min} đến ${def.max}`;
  if (def.min !== undefined) return ` từ ${def.min} trở lên`;
  if (def.max !== undefined) return ` đến ${def.max}`;
  return "";
}

/** Giá trị người xem đặt / link mang → giá trị hợp lệ của Parameter, hoặc undefined (sai kiểu, ngoài khoảng, ngoài danh sách). */
export function validateParamValue(def: ParamDef, raw: unknown): number | string | undefined {
  if (def.type === "number") {
    if (typeof raw !== "number" && typeof raw !== "string") return undefined;
    const n = num(raw);
    if (n === undefined || (def.min !== undefined && n < def.min) || (def.max !== undefined && n > def.max)) return undefined;
    return !def.options || def.options.includes(n) ? n : undefined;
  }
  if (typeof raw !== "string" || raw.length > PARAM_MAX_TEXT) return undefined;
  return !def.options || def.options.includes(raw) ? raw : undefined;
}

/** Parameter khai trên Dashboard: mọi Bộ lọc cách "param" hợp lệ; trùng tên → Bộ lọc đứng trước thắng. */
export function dashboardParams(widgets: ReadonlyArray<{ type: string; config: Record<string, unknown> }>): Map<string, ParamDef> {
  const out = new Map<string, ParamDef>();
  for (const w of widgets) {
    if (w.type !== "filter" || w.config?.mode !== "param") continue;
    const r = readParamDef(w.config);
    if (r.ok && !out.has(r.def.name)) out.set(r.def.name, r.def);
  }
  return out;
}

/** Giá trị đưa vào biểu thức: giá trị tạm còn hợp lệ, không thì mặc định đã lưu. */
export function paramValues(defs: Map<string, ParamDef>, temp: ReadonlyMap<string, unknown>): ParamValues {
  const out: ParamValues = {};
  for (const [name, def] of defs) out[name] = (temp.has(name) ? validateParamValue(def, temp.get(name)) : undefined) ?? def.default;
  return out;
}
