import { vt } from "../i18n";
// #21 — Trạng thái 4 mức (vượt · tốt · cảnh báo · xấu) trên Measure của Entity (ADR-0003, ADR-0011). Hàm thuần.
// Ngưỡng nằm trên Measure nên mọi widget dùng Measure đó tô CÙNG một mức; widget được ghi đè.
export type StatusLevel = "over" | "ok" | "warn" | "bad";
/** dir "up": càng cao càng tốt — value ≥ over → vượt, ≥ ok → tốt, ≥ warn → cảnh báo, còn lại xấu.
 *  dir "down": càng thấp càng tốt — value ≤ over → vượt, ≤ ok → tốt, ≤ warn → cảnh báo, còn lại xấu. `over` tuỳ chọn. */
export interface StatusScale { dir: "up" | "down"; over?: number; ok: number; warn: number }

export const STATUS_LABEL: Record<StatusLevel, string> = { over: vt("Vượt"), ok: vt("Tốt"), warn: vt("Cảnh báo"), bad: vt("Xấu") };

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Đọc ngưỡng từ dữ liệu lưu/nhập (không tin cậy): sai hình dạng hoặc thứ tự ngưỡng ngược hướng → undefined. */
export function parseStatusScale(raw: unknown): StatusScale | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const dir = r.dir === "down" ? "down" : r.dir === "up" ? "up" : undefined;
  const ok = num(r.ok), warn = num(r.warn), over = r.over === undefined ? undefined : num(r.over);
  if (!dir || ok === undefined || warn === undefined || (r.over !== undefined && over === undefined)) return undefined;
  const sign = dir === "up" ? 1 : -1;
  if (sign * (ok - warn) < 0 || (over !== undefined && sign * (over - ok) < 0)) return undefined;
  return over === undefined ? { dir, ok, warn } : { dir, over, ok, warn };
}

/** Mức của một giá trị; không phải số hữu hạn → undefined (không tô). */
export function statusLevel(value: unknown, scale: StatusScale | undefined): StatusLevel | undefined {
  const v = typeof value === "string" && value.trim() !== "" ? Number(value.replace(",", ".")) : value;
  if (!scale || typeof v !== "number" || !Number.isFinite(v)) return undefined;
  const s = scale.dir === "up" ? 1 : -1;
  if (scale.over !== undefined && s * (v - scale.over) >= 0) return "over";
  if (s * (v - scale.ok) >= 0) return "ok";
  if (s * (v - scale.warn) >= 0) return "warn";
  return "bad";
}

/** Widget ghi đè thắng Measure của Entity (ADR-0003: widget chọn field, nhưng được ghi đè ngưỡng hiển thị). */
export const resolveStatusScale = (entity: StatusScale | undefined, widgetOverride: unknown): StatusScale | undefined =>
  parseStatusScale(widgetOverride) ?? entity;
