import type { WidgetInstance } from "./types";
import { getPrefs } from "./prefs";

/** Hẹp hơn ngưỡng "Màn hẹp" (prefs, mặc định 600px) → một cột. 0 = view đang ẩn, chưa đo được → không coi là hẹp. */
export function isNarrowWidth(px: number, narrowPx?: number): boolean {
  return px > 0 && px < (typeof narrowPx === "number" ? narrowPx : getPrefs().narrowPx);
}

/** Bố cục một cột chỉ để VẼ: giữ thứ tự đọc (trên→dưới, trái→phải), không bao giờ lưu. */
export function stackForNarrow(widgets: WidgetInstance[]): WidgetInstance[] {
  let y = 0;
  return [...widgets]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((w) => {
      const out = { ...w, x: 0, w: 1, y };
      y += w.h;
      return out;
    });
}

const COLS = 12;
const SLIM_W = 3;

export type LayoutMode = "full" | "medium" | "narrow";

/** Cách vẽ theo bề ngang thật; 0 = chưa đo được → bố cục gốc. */
export function layoutModeFor(px: number, thresholds?: { narrowPx: number; mediumPx: number }): LayoutMode {
  // Gọi qua Array.map thì tham số 2 là chỉ số → chỉ nhận object ngưỡng thật.
  const t = thresholds && typeof thresholds === "object" ? thresholds : getPrefs();
  if (isNarrowWidth(px, t.narrowPx)) return "narrow";
  return px > 0 && px < t.mediumPx ? "medium" : "full";
}

/**
 * Bố cục cỡ vừa chỉ để VẼ: thẻ ≤3 cột rộng gấp đôi, rồi xếp lại theo thứ tự đọc thành hàng 12 cột.
 * Không bao giờ lưu.
 */
export function widenForMedium(widgets: WidgetInstance[]): WidgetInstance[] {
  let x = 0;
  let y = 0;
  let rowH = 0;
  return [...widgets]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((w) => {
      const width = w.w <= SLIM_W ? w.w * 2 : w.w;
      if (x + width > COLS) {
        y += rowH;
        x = 0;
        rowH = 0;
      }
      const out = { ...w, x, y, w: width };
      x += width;
      rowH = Math.max(rowH, w.h);
      return out;
    });
}
