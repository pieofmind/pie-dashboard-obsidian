// #81 — prototype màn 21, thẻ a6: Entity trên 100,000 dòng → "Entity quá lớn để tải về" + hai nút. Plugin không kéo
// dòng thô; nút phát sự kiện lên view (file này không import "obsidian", không giữ app/store — chạy trần trong test).
import type { EntityTooLargeError } from "../data/errors";
import { CHANGE_ENTITY_EVENT, LARGE_DATA_HELP_EVENT } from "../data/large-data";
import { drawIcon } from "./rollup-cards";
import { vt } from "../i18n";

/** Vẽ khối. `openConfig` (widget có) mở thẳng cài đặt widget; không có thì view bắt sự kiện CHANGE_ENTITY_EVENT. */
export function renderTooLarge(target: HTMLElement, err: EntityTooLargeError, openConfig?: () => void): void {
  const box = target.createDiv({ cls: "pd-too-large" });
  drawIcon(box, "pd-too-large-icon", "layers");
  box.createEl("b", { cls: "pd-too-large-title", text: vt("Entity quá lớn để tải về") });
  box.createSpan({ cls: "pd-too-large-msg", text: err.message });
  const acts = box.createSpan({ cls: "pd-too-large-acts" });
  const button = (text: string, run: () => void): void => {
    const btn = acts.createEl("button", { cls: "pd-too-large-btn", text });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      run();
    });
  };
  const emit = (type: string) => () => void target.dispatchEvent(new CustomEvent(type, { bubbles: true }));
  button(vt("Cách tạo bảng tổng hợp ở nguồn"), emit(LARGE_DATA_HELP_EVENT));
  button(vt("Đổi Entity…"), openConfig ?? emit(CHANGE_ENTITY_EVENT));
}
