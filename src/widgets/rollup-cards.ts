// #80 — prototype màn 21: hai khối giữa thẻ của Entity dùng bảng tổng hợp.
//  · "Đang chuẩn bị dữ liệu…" + thanh tiến độ "34,000 / 72,418 dòng · vẫn dùng dashboard được trong lúc chờ" (thẻ a4).
//  · "Trung vị cần dòng thô" + "Sửa Chỉ số…" (thẻ a7): phép không tính được từ bảng tổng hợp, không bao giờ ra số sai.
// KHÔNG import "obsidian" (widget-error.ts gọi file này và chạy trần trong test): icon lucide vẽ tay.
import { formatEn } from "../data/format-number";
import type { RollupBuildingError, RollupNeed, RollupProgress, RollupUnsupportedError } from "../data/errors";
import { vt } from "../i18n";

const LAYERS = [
  "m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z",
  "m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65",
  "m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65",
];
const ALERT = ["M12 8v4", "M12 16h.01"];

/** Icon lucide vẽ tay vào `el` (thẻ svg chuẩn `svg-icon`). */
export function drawIcon(el: HTMLElement, cls: string, name: "layers" | "alert-circle"): void {
  const svg = el.createSvg("svg", {
    cls: `${cls} svg-icon lucide-${name}`,
    attr: { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" },
  });
  if (name === "alert-circle") svg.createSvg("circle", { attr: { cx: "12", cy: "12", r: "10" } });
  for (const d of name === "layers" ? LAYERS : ALERT) svg.createSvg("path", { attr: { d } });
}

/** Chữ tiến độ: "34,000 / 72,418 dòng · …" (chưa biết tổng: "34,000 dòng · …"); `ratio` cho thanh, undefined khi chưa biết tổng. */
export function rollupProgressText(p: RollupProgress): { text: string; ratio?: number } {
  const count = p.total !== undefined ? `${formatEn(p.done)} / ${formatEn(p.total)}` : formatEn(p.done);
  return {
    text: vt("{count} dòng · vẫn dùng dashboard được trong lúc chờ", { count }),
    ...(p.total ? { ratio: Math.min(1, p.done / p.total) } : {}),
  };
}

/** Khối "Đang chuẩn bị dữ liệu…": cập nhật tiến độ theo từng trang; tự thôi nghe khi khối rời khỏi trang. */
export function renderRollupWait(target: HTMLElement, err: RollupBuildingError): void {
  const box = target.createDiv({ cls: "pd-rollup-wait" });
  drawIcon(box, "pd-rollup-wait-icon", "layers");
  box.createEl("b", { cls: "pd-rollup-wait-title", text: vt("Đang chuẩn bị dữ liệu…") });
  box.createSpan({ cls: "pd-rollup-wait-msg", text: vt("Dựng bảng tổng hợp từ dữ liệu thô") });
  const fill = box.createDiv({ cls: "pd-rollup-wait-bar" }).createDiv({ cls: "pd-rollup-wait-fill" });
  const count = box.createSpan({ cls: "pd-rollup-wait-count" });
  const paint = (): void => {
    const { text, ratio } = rollupProgressText(err.progress());
    count.setText(text);
    fill.style.width = `${Math.round((ratio ?? 0) * 100)}%`;
  };
  paint();
  const stop = err.onProgress(() => {
    if (box.isConnected === false) return stop();
    paint();
  });
}

/** Tên khối theo phép cần dòng thô. */
export const ROLLUP_NEED_TITLE: Record<RollupNeed, string> = {
  median: vt("Trung vị cần dòng thô"),
  "count-distinct": vt("Đếm không trùng cần dòng thô"),
  last: vt("Gần nhất cần dòng thô"),
  expr: vt("Chỉ số này cần dòng thô"),
  rows: vt("Xem từng dòng cần dòng thô"),
};

/** Khối lỗi "Trung vị cần dòng thô" + "Sửa Chỉ số…" (khi widget cho mở cài đặt). Xem từng dòng: không có Chỉ số để sửa. */
export function renderRollupNeed(target: HTMLElement, err: RollupUnsupportedError, openConfig?: () => void): void {
  const box = target.createDiv({ cls: "pd-rollup-need" });
  drawIcon(box, "pd-rollup-need-icon", "alert-circle");
  box.createEl("b", { cls: "pd-rollup-need-title", text: ROLLUP_NEED_TITLE[err.need] });
  box.createSpan({ cls: "pd-rollup-need-msg", text: err.message });
  if (!openConfig || err.need === "rows") return;
  const btn = box.createEl("button", { cls: "pd-rollup-need-btn", text: vt("Sửa Chỉ số…") });
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    openConfig();
  });
}
