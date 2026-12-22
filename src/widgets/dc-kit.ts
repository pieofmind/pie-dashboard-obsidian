import type { WidgetField } from "../registry";
import { itemDay, readNum } from "../data/day-series";
import { sourceFields } from "./life-tracker-pack";
import { vt } from "../i18n";

/* ============================================================
   Data & Charts kit — khung chung cho 45 widget gallery
   "Pie Dashboard - Widget Gallery (Data & Charts).html".
   Hợp đồng dữ liệu CHUNG (mọi vault, mọi người dùng):
   - Chưa gắn nguồn → vẽ đúng số mẫu của prototype.
   - Gắn nguồn → mỗi note = 1 bản ghi; tên property cấu hình trong
     widget (nhãn/nhóm, giá trị, ngày, mục tiêu…). Rỗng → dòng trống.
   - Tải lỗi → .pd-widget-error (bindItems lo, CẤM rơi về số mẫu).
   Pack dùng: bindItems/empty (life-tracker-pack) + helper dưới đây.
   ============================================================ */

export { bindItems, empty } from "./life-tracker-pack";
export { itemDay, readNum };

export const INSET = "var(--pd-card-2)";
/** Nhãn mono nhỏ (9.5px, in hoa) của prototype. */
export const MLAB = "font-size:9.5px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;color:var(--pd-faint)";

/** Field nguồn chung + field riêng của widget (đặt trước). `withDate=false` bỏ ô property ngày. */
export function dcFields(extra: WidgetField[], withDate = true): WidgetField[] {
  return [{ key: "title", label: vt("Tiêu đề (trống = tiêu đề mặc định)"), type: "text" }, { key: "quiet", label: vt("Gọn: ẩn nhãn loại và dòng mô tả"), type: "toggle" }, ...extra, ...sourceFields().filter((f) => withDate || f.key !== "dateProp")];
}
/** Ô property chuẩn (gợi ý tên property trong vault). */
export const propField = (key: string, label: string, placeholder: string): WidgetField => ({ key, label, type: "property-suggest", placeholder });

/** SVG viewBox w×h với style inline. */
export function svgIn(parent: HTMLElement, w: number, hgt: number, style = "width:100%;height:auto;overflow:visible"): SVGSVGElement {
  const s = parent.createSvg("svg", { attr: { viewBox: `0 0 ${w} ${hgt}` } });
  s.setAttribute("style", style);
  return s;
}
/** Phần tử SVG con với thuộc tính; `text` → textContent (không innerHTML). */
export function svgEl(parent: SVGElement, tag: keyof SVGElementTagNameMap, attr: Record<string, string | number>, text?: string): SVGElement {
  const e = parent.createSvg(tag, { attr });
  if (text !== undefined) e.textContent = text;
  return e;
}

export { readLabel, readLabels, groupValues, propList, fmtGrouped } from "./dc-pure";
export type { Agg } from "./dc-pure";

