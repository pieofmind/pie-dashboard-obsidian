import { App, Modal } from "obsidian";
import { copyThemeSurface } from "./themes";

/** Hàng cuối của dãy Setting / field liền nhau (bo góc dưới), thẻ nguồn có bộ chọn View ngay sau (bỏ bo góc dưới). */
function markSiblings(root: HTMLElement): void {
  const next = (el: Element, sel: string) => el.nextElementSibling?.matches(sel) ?? false;
  root.querySelectorAll(".setting-item").forEach((el) => el.toggleClass("pd-setting-end", !next(el, ".setting-item")));
  root.querySelectorAll(".pd-cfg-field").forEach((el) => el.toggleClass("pd-field-end", !next(el, ".pd-cfg-field")));
  root.querySelectorAll(".pd-source-summary").forEach((el) => el.toggleClass("pd-before-picker", next(el, ".pd-view-picker")));
}

/**
 * Base cho MỌI modal của plugin.
 *
 * Vì sao cần: token `--pd-*` chỉ định nghĩa trên `.pd-root` (gốc view dashboard), còn Obsidian
 * mount modal vào `document.body > .modal-container` — NGOÀI `.pd-root`. Trong modal, mọi
 * `var(--pd-*)` không phân giải được nên khai báo bị bỏ ở computed-value time và rơi về mặc định
 * Obsidian. Đo trên Obsidian thật 2026-07-24: 53 rule modal chết lặng, panel cấu hình mất sạch
 * nền/viền/khoảng cách.
 *
 * Cách chữa: gắn `pd-scope` + sao TOÀN BỘ bề mặt theme (data-attr LẪN biến inline như --pd-accent)
 * từ `.pd-root` sang modal qua `copyThemeSurface` — spec khai một chỗ ở themes.ts, chung với
 * `applyThemeSurface` mà view.ts dùng. Bản cũ chỉ copy danh sách attr cục bộ nên bỏ sót accent
 * inline, modal lệch màu theme dashboard (Nguyên bắt 2026-09-05).
 *
 * Stamp trong CONSTRUCTOR, không phải `onOpen()`: subclass override `onOpen()` mà quên gọi
 * `super.onOpen()` là mất scope — lỗi im lặng, chỉ lộ ra khi nhìn kỹ giao diện. Constructor thì
 * subclass không thể bỏ qua.
 */
export class PdModal extends Modal {
  constructor(app: App) {
    super(app);
    const src = window.document.querySelector<HTMLElement>(".pd-root");
    // `modalEl` là `.modal`, tổ tiên của contentEl — đủ phủ toàn bộ nội dung modal.
    this.modalEl.addClass("pd-scope");
    // Thay `:has(+ X)` (bot duyệt Obsidian cấm): đánh dấu lại mỗi khi nội dung modal đổi, trước lần vẽ kế tiếp.
    // Gate chạy modal trong DOM giả của Node (không có MutationObserver) → bỏ qua, chỉ là trang trí.
    if (typeof MutationObserver === "function") new MutationObserver(() => markSiblings(this.modalEl)).observe(this.modalEl, { childList: true, subtree: true });
    if (!src) return; // không có dashboard nào đang mở → để mặc định, còn hơn hardcode sai theme
    copyThemeSurface(src, this.modalEl);
  }
}
