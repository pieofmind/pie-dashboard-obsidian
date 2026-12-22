// #35 (ADR-0003/0012) — định dạng số: hàm thuần, KHÔNG DOM. Kiểu khai trên Field của Entity, widget ghi đè.
// Thứ tự ưu tiên: widget → Field → mặc định (formatMeasure: gọn cho số lớn, đầy đủ cho số đếm nhỏ). Không đoán theo tên cột.
import { formatEn, formatMeasure } from "./format-number";
import { vt, unitH, unitM } from "../i18n";

export const NUMBER_FORMATS = ["compact", "full", "percent", "currency", "decimal", "duration"] as const;
export type NumberFormatKind = (typeof NUMBER_FORMATS)[number];

export const NUMBER_FORMAT_LABEL: Record<NumberFormatKind, string> = {
  compact: vt("Gọn"),
  full: vt("Đầy đủ"),
  percent: vt("Phần trăm"),
  currency: vt("Tiền"),
  decimal: vt("Thập phân"),
  duration: vt("Thời lượng"),
};

/** Giá trị ô "Định dạng số" của widget nghĩa là "theo Field" (chưa ghi đè). */
export const FOLLOW_FIELD = "theo-field";

const CURRENCY_UNITS = new Set(["₫", "đ", "vnd", "vnđ"]); // i18n-ignore: đơn vị khớp dữ liệu
/** Đơn vị thời gian → số phút trên 1 đơn vị. */
const MINUTES_PER: Record<string, number> = { phút: 1, min: 1, giây: 1 / 60, s: 1 / 60, sec: 1 / 60, giờ: 60, h: 60 };

const norm = (u: string | undefined) => (u ?? "").trim().toLowerCase();

export function isNumberFormatKind(v: unknown): v is NumberFormatKind {
  return typeof v === "string" && (NUMBER_FORMATS as readonly string[]).includes(v);
}

/** Vì sao kiểu này không hợp đơn vị của Field (undefined = hợp). */
export function formatIncompatReason(kind: NumberFormatKind, unit: string | undefined): string | undefined {
  const u = norm(unit);
  if (kind === "percent" && u !== "%") return vt("chỉ hợp đơn vị %");
  if (kind === "currency" && !CURRENCY_UNITS.has(u)) return vt("chỉ hợp đơn vị tiền (₫)");
  if (kind === "duration" && !(u in MINUTES_PER)) return vt("chỉ hợp đơn vị thời gian (giây, phút, giờ)");
  return undefined;
}


/** In `n` theo kiểu `kind`; `unit` chỉ dùng cho thời lượng (đổi về phút). */
export function formatNumber(n: number | null | undefined, kind: NumberFormatKind, unit?: string): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  switch (kind) {
    case "compact":
      return formatMeasure(n);
    case "full":
      return formatEn(n, 0, 6);
    case "percent":
      return formatEn(n * 100, 0, 1) + "%";
    case "currency":
      return formatEn(Math.round(n), 0, 0) + " ₫";
    case "decimal":
      return formatEn(n, 2, 2);
    case "duration": {
      const total = Math.round(Math.abs(n) * (MINUTES_PER[norm(unit)] ?? 1));
      const h = Math.floor(total / 60);
      const m = total % 60;
      return (n < 0 ? "-" : "") + (h ? `${h}${unitH()} ${String(m).padStart(2, "0")}${unitM()}` : `${m}${unitM()}`);
    }
  }
}

/** Widget ghi đè → Field → undefined (mặc định). Kiểu không hợp đơn vị bị bỏ qua, rơi xuống nguồn kế. */
export function resolveNumberFormat(widget: unknown, field: unknown, unit: string | undefined): NumberFormatKind | undefined {
  for (const v of [widget, field]) {
    if (isNumberFormatKind(v) && !formatIncompatReason(v, unit)) return v;
  }
  return undefined;
}

/** Chưa có kiểu → mặc định theo độ lớn (formatMeasure). */
export function formatWith(kind: NumberFormatKind | undefined, n: number | null | undefined, unit?: string): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return formatNumber(n, kind ?? "compact", unit);
}
