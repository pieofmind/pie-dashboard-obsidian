// Ảnh nền dashboard + độ trong của thẻ. Hàm thuần (không import "obsidian") để test trong Node.

import { isBgPattern, type BgPattern } from "./bg-patterns";

export interface DashboardBackground {
  /** Ảnh trong vault / URL. Bỏ trống khi dùng nền SVG (`pattern`). */
  src: string;
  /** Nền SVG trang trí (data/bg-patterns.ts); có thì vẽ SVG thay ảnh. */
  pattern?: BgPattern;
  /** "banner" = chỉ dải trên đầu trang, mờ dần; mặc định cả trang. */
  placement?: "full" | "banner";
  opacity?: number;
  blur?: number;
  cardOpacity?: number;
  cardBlur?: number;
}

export const BG_DEFAULTS = { opacity: 0.35, blur: 2, cardOpacity: 0.6, cardBlur: 0 } as const;
/** Nền SVG đã là màu của theme → hiện rõ, không mờ, thẻ đặc. */
export const PATTERN_DEFAULTS = { opacity: 1, blur: 0, cardOpacity: 1, cardBlur: 0 } as const;

export type NormalizedBackground = Required<Pick<DashboardBackground, "src" | "opacity" | "blur" | "cardOpacity" | "cardBlur">> &
  Pick<DashboardBackground, "pattern" | "placement">;

const clamp = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : dflt;
  return Math.min(hi, Math.max(lo, n));
};

/** Cấu hình đã chuẩn hoá; null = không có nền (dashboard giữ nguyên như cũ). */
export function bgStyle(bg: DashboardBackground | undefined | null): NormalizedBackground | null {
  const src = typeof bg?.src === "string" ? bg.src.trim() : "";
  const pattern = isBgPattern(bg?.pattern) ? bg.pattern : undefined;
  if (!src && !pattern) return null;
  const d = pattern ? PATTERN_DEFAULTS : BG_DEFAULTS;
  return {
    src,
    ...(pattern ? { pattern } : {}),
    ...(bg!.placement === "banner" ? { placement: "banner" as const } : {}),
    opacity: clamp(bg!.opacity, 0, 1, d.opacity),
    blur: clamp(bg!.blur, 0, 20, d.blur),
    cardOpacity: clamp(bg!.cardOpacity, 0.2, 1, d.cardOpacity),
    cardBlur: clamp(bg!.cardBlur, 0, 20, d.cardBlur),
  };
}
