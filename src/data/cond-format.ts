// #65 (ADR-0011, ADR-0003) — Định dạng có điều kiện: danh sách quy tắc trên Field (widget ghi đè theo từng Field).
// Màu CHỈ là Vai trò: 4 mức Trạng thái (#21) cho quy tắc, Thang dữ liệu t1…t5 cho "Thang màu theo giá trị".
// Không có ô màu tự do: màu lạ (hex, tên sắc) làm quy tắc bị bỏ khi đọc. Hàm thuần.
import { STATUS_LABEL, type StatusLevel } from "./status-scale";
import { vt } from "../i18n";

export const COND_OPS = ["gt", "gte", "lt", "lte", "eq", "neq", "contains", "empty", "scale"] as const;
export type CondOp = (typeof COND_OPS)[number];
export const COND_OP_LABEL: Record<CondOp, string> = {
  gt: vt("Lớn hơn"), gte: vt("Từ (≥)"), lt: vt("Nhỏ hơn"), lte: vt("Đến (≤)"), eq: vt("Bằng"), neq: vt("Khác"), contains: vt("Chứa chữ"), empty: vt("Trống"), scale: vt("Thang màu theo giá trị"),
};
export const COND_COLORS = ["over", "ok", "warn", "bad"] as const satisfies readonly StatusLevel[];
export const COND_COLOR_LABEL: Record<StatusLevel, string> = STATUS_LABEL;

/** Một quy tắc. `prop` chỉ có ở quy tắc ghi đè của widget (trên Field thì Field là chủ). `scale` không mang màu. */
export interface CondRule { prop?: string; op: CondOp; value?: number | string; color?: StatusLevel }
export interface ValueRange { min: number; max: number }

const NUM_OPS = new Set<CondOp>(["gt", "gte", "lt", "lte"]);

/** Số từ ô (số, hoặc chuỗi "72,9" như ngưỡng Trạng thái); không phải số hữu hạn → undefined. */
function toNum(v: unknown): number | undefined {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

const isEmpty = (v: unknown): boolean => v === undefined || v === null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);
const textOf = (v: unknown): string => (Array.isArray(v) ? v.map(textOf).join(" ") : v === undefined || v === null ? "" : `${v as string}`).toLowerCase();

/** Đọc danh sách quy tắc (không tin cậy). `withProp` = quy tắc của widget, bắt buộc có Field. Quy tắc hỏng bị bỏ. */
export function parseCondRules(raw: unknown, withProp = false): CondRule[] {
  if (!Array.isArray(raw)) return [];
  const out: CondRule[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const op = o.op as CondOp;
    if (!COND_OPS.includes(op)) continue;
    const prop = typeof o.prop === "string" && o.prop.trim() ? o.prop.trim() : undefined;
    if (withProp && !prop) continue;
    const rule: CondRule = withProp ? { prop, op } : { op };
    if (op !== "scale") {
      if (!(COND_COLORS as readonly unknown[]).includes(o.color)) continue;
      const n = toNum(o.value);
      if (NUM_OPS.has(op)) {
        if (n === undefined) continue;
        rule.value = n;
      } else if (op !== "empty") {
        const s = typeof o.value === "string" ? o.value.trim() : n;
        if (s === undefined || s === "") continue;
        rule.value = n ?? s;
      }
      rule.color = o.color as StatusLevel;
    }
    out.push(rule);
  }
  return out;
}

function matches(v: unknown, r: CondRule): boolean {
  if (r.op === "empty") return isEmpty(v);
  if (r.op === "contains") return !isEmpty(v) && textOf(v).includes(String(r.value).toLowerCase());
  if (r.op === "eq" || r.op === "neq") {
    const a = toNum(v), b = toNum(r.value);
    const same = a !== undefined && b !== undefined ? a === b : textOf(v).trim() === String(r.value).toLowerCase().trim();
    return r.op === "eq" ? same : !isEmpty(v) && !same;
  }
  const n = toNum(v), x = r.value as number;
  if (n === undefined) return false;
  return r.op === "gt" ? n > x : r.op === "gte" ? n >= x : r.op === "lt" ? n < x : n <= x;
}

/** Mức Trạng thái của quy tắc ĐẦU TIÊN khớp (bỏ qua thang màu); không khớp → undefined. */
export function matchRule(value: unknown, rules: CondRule[] | undefined): StatusLevel | undefined {
  return rules?.find((r) => r.op !== "scale" && matches(value, r))?.color;
}

/** Khoảng min–max của các ô số trong cột (cho Thang màu theo giá trị). */
export function columnRange(values: unknown[]): ValueRange | undefined {
  const ns = values.map(toNum).filter((n): n is number => n !== undefined);
  return ns.length ? { min: Math.min(...ns), max: Math.max(...ns) } : undefined;
}

/** Vai trò tô ô: quy tắc khớp → mức Trạng thái; không thì có Thang → t1 (cao) … t5 (thấp); không → undefined. */
export function cellRole(value: unknown, rules: CondRule[] | undefined, range: ValueRange | undefined): string | undefined {
  const level = matchRule(value, rules);
  if (level) return level;
  const n = toNum(value);
  if (!range || n === undefined || !rules?.some((r) => r.op === "scale")) return undefined;
  const pos = range.max === range.min ? 0.5 : (n - range.min) / (range.max - range.min);
  return `t${5 - Math.round(Math.max(0, Math.min(1, pos)) * 4)}`;
}

/** Quy tắc theo Field: Field của Entity, widget (`condRules` có `prop`) thay toàn bộ quy tắc của Field đó. */
export function condRuleMap(fields: Array<{ key: string; rules?: unknown }> | undefined, widgetRaw: unknown): Record<string, CondRule[]> | undefined {
  const out: Record<string, CondRule[]> = {};
  for (const f of fields ?? []) {
    const rs = parseCondRules(f.rules);
    if (rs.length) out[f.key] = rs;
  }
  const own: Record<string, CondRule[]> = {};
  for (const { prop, ...r } of parseCondRules(widgetRaw, true)) (own[prop as string] ??= []).push(r);
  Object.assign(out, own);
  return Object.keys(out).length ? out : undefined;
}
