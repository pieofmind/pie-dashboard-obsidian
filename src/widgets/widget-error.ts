// S15.5 (AD-3) — Fallback UI DÙNG CHUNG khi widget ĐÃ cấu hình nguồn nhưng tải LỖI.
// Class `.pd-widget-error` sống ở src/styles.css (token --pd-*). Đây là bộ lọc cuối cùng: mọi
// widget tải dữ liệu qua ctx.data.load() mà bắt lỗi PHẢI gọi renderWidgetError() thay vì tự vẽ
// fallback riêng — cấm rơi về số mẫu (cùng họ lỗi đã vá ở S15.1: "gộp ra rỗng → số tĩnh"; ở đây
// là "lỗi → số mẫu"). KHÔNG import "obsidian" — el.createDiv/.empty() có nhờ ambient type augmentation
// của gói obsidian trong chương trình TS, không cần import runtime.
import { AdapterUnavailableError, EntityTooLargeError, MissingCollectionError, RemoteFetchError, RollupBuildingError, RollupUnsupportedError, UnresolvedPlaceholderError } from "../data/errors";
import { RelationJoinError } from "../data/relations";
import { renderRollupNeed, renderRollupWait } from "./rollup-cards";
import { renderTooLarge } from "./too-large-card";
import { CHANGE_ENTITY_EVENT } from "../data/large-data";
import { vt } from "../i18n";

/** Nút "Cài dữ liệu mẫu" cho Source còn `{{folder:KEY}}` — main.ts đăng ký (cần app + store); null = không có nút. */
export type PlaceholderFix = (placeholders: string[]) => { label: string; run: () => void } | null;
let placeholderFix: PlaceholderFix | null = null;
export function setPlaceholderFix(fn: PlaceholderFix | null): void {
  placeholderFix = fn;
}

/** Gắn nút sửa (nếu có) vào `el` cho danh sách placeholder. Dùng chung cho widget lỗi và Quản lý dữ liệu. */
export function addPlaceholderFixButton(el: HTMLElement, placeholders: string[]): void {
  const fix = placeholderFix?.(placeholders);
  if (!fix) return;
  const btn = el.createDiv().createEl("button", { cls: "mod-cta", text: fix.label });
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    btn.disabled = true;
    fix.run();
  });
}

/**
 * Nút "Sửa widget" mở cài đặt của chính widget. Widget không cầm `openConfig` thì phát sự kiện cho view mở;
 * ngoài lưới dashboard (xem trước trong hộp cài đặt) không ai nghe nên không vẽ nút.
 */
export function addEditButton(box: HTMLElement, openConfig?: () => void): void {
  const run = openConfig ?? (box.closest?.(".grid-stack-item") ? () => void box.dispatchEvent(new CustomEvent(CHANGE_ENTITY_EVENT, { bubbles: true })) : undefined);
  if (!run) return;
  const btn = box.createEl("button", { cls: "pd-fix-btn", text: vt("Sửa widget") });
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    run();
  });
}

const REASON_MAX = 200;

/** Lý do gốc cho người dùng đọc: bỏ đường dẫn và tham số của URL (có thể mang token), cắt ngắn. */
export function errorReason(err: unknown): string {
  const text = (err instanceof Error ? err.message : typeof err === "string" ? err : "").trim();
  const safe = text.replace(/(https?:\/\/)(?:[^\s/@]*@)?([^\s/?#"']+)[^\s"']*/gi, "$1$2");
  return safe.length > REASON_MAX ? `${safe.slice(0, REASON_MAX)}…` : safe;
}

/** Log CÓ tiền tố chuẩn của plugin — không nuốt lỗi im lặng (AD-3). */
export function logWidgetLoadError(context: string, err: unknown): void {
  console.error(vt("[PieDashboard] {context}: tải dữ liệu lỗi", { context }), err);
}

/**
 * Vẽ trạng thái lỗi DÙNG CHUNG vào `target` (thay toàn bộ nội dung hiện có) + log lỗi.
 * `context` = tên ngắn của widget/section, chỉ dùng cho log console (không hiện trên UI).
 */
export function renderWidgetError(target: HTMLElement, err: unknown, context: string, opts?: { openConfig?: () => void }): void {
  target.empty();
  // #80 — bảng tổng hợp đang dựng / phép cần dòng thô: trạng thái có chủ đích, không phải lỗi để log.
  if (err instanceof RollupBuildingError) return renderRollupWait(target, err);
  if (err instanceof RollupUnsupportedError) return renderRollupNeed(target, err, opts?.openConfig);
  if (err instanceof EntityTooLargeError) return renderTooLarge(target, err, opts?.openConfig); // #81
  logWidgetLoadError(context, err);
  if (err instanceof RemoteFetchError) return renderLoadFail(target, err);
  const known = err instanceof UnresolvedPlaceholderError || err instanceof MissingCollectionError || err instanceof RelationJoinError;
  const box = target.createDiv({
    cls: "pd-widget-error",
    text:
      // #63 màn 14 — Entity đã xoá: nói rõ thay vì "lỗi tải" chung. #61 — biểu thức sai / không nối
      // được (RelationJoinError) cũng nói rõ: thông điệp đã là tiếng Việt đọc được.
      known
        ? err.message
        : err instanceof AdapterUnavailableError
          ? vt("Nguồn dữ liệu chưa khả dụng.")
          : vt("Lỗi tải dữ liệu — kiểm tra lại nguồn trong phần Sửa."),
  });
  const reason = known ? "" : errorReason(err);
  if (reason) box.createDiv({ cls: "pd-error-reason", text: reason });
  if (err instanceof UnresolvedPlaceholderError) addPlaceholderFixButton(box, err.placeholders);
  addEditButton(box, opts?.openConfig);
}

/** Lucide "wifi-off" vẽ tay: file này không import "obsidian" (setIcon) để test chạy trần trong Node. */
const WIFI_OFF_PATHS = [
  "M12 20h.01",
  "M8.5 16.429a5 5 0 0 1 7 0",
  "M5 12.859a10 10 0 0 1 5.17-2.69",
  "M19 12.859a10 10 0 0 0-2.007-1.523",
  "M2 8.82a15 15 0 0 1 4.177-2.643",
  "M22 8.82a15 15 0 0 0-11.288-3.764",
  "m2 2 20 20",
];

/** #78 — prototype màn 21 (thẻ "Doanh số Sale"): nguồn ngoài lỗi mà chưa có số đã lưu → "Chưa tải được nguồn" + Thử lại. */
function renderLoadFail(target: HTMLElement, err: RemoteFetchError): void {
  const box = target.createDiv({ cls: "pd-load-fail" });
  const svg = box.createSvg("svg", {
    cls: "pd-load-fail-icon svg-icon lucide-wifi-off",
    attr: { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" },
  });
  for (const d of WIFI_OFF_PATHS) svg.createSvg("path", { attr: { d } });
  box.createEl("b", { cls: "pd-load-fail-title", text: vt("Chưa tải được nguồn") });
  box.createSpan({ cls: "pd-load-fail-msg", text: err.message });
  const reason = errorReason(err.cause);
  if (reason) box.createSpan({ cls: "pd-load-fail-msg pd-error-reason", text: reason });
  const btn = box.createEl("button", { cls: "pd-load-fail-btn", text: vt("Thử lại") });
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    btn.disabled = true;
    err.retry();
  });
}

/**
 * Vẽ một widget có lưới an toàn: render ném lỗi (cấu hình hỏng, plugin ngoài đổi API…) thì CHỈ
 * widget đó hiện ô lỗi, các widget khác và cả dashboard vẫn chạy. Trả cleanup của render (nếu có).
 */
export function renderSafely<T>(
  type: string,
  body: HTMLElement,
  render: () => T
): T | undefined {
  try {
    return render();
  } catch (err) {
    console.error(vt("[PieDashboard] widget \"{type}\": vẽ lỗi", { type }), err);
    body.empty();
    body.createDiv({ cls: "pd-widget-error", text: vt("Widget này gặp lỗi khi vẽ — bấm Sửa để kiểm tra cấu hình.") });
    return undefined;
  }
}
