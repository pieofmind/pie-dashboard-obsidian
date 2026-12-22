// #77 — Ghi chú cuối thẻ khi nguồn trả ít dòng hơn tổng (màn 21 prototype, thẻ "Đơn theo ngày"):
// "Đang dùng 10,000/72,418 dòng: Entity đặt giới hạn 10,000. Bỏ giới hạn".
import { setIcon } from "obsidian";
import { formatEn } from "../data/format-number";
import type { RowTruncation } from "../data/row-truncation";
import { vt } from "../i18n";

export function rowsNoteText(t: RowTruncation): { count: string; reason: string } {
  return {
    count: `${formatEn(t.used)}/${formatEn(t.total)}`,
    reason: t.cause === "limit" ? vt("Entity đặt giới hạn {v0}.", { v0: formatEn(t.used) }) : vt("Nguồn chỉ trả về {v0} dòng.", { v0: formatEn(t.used) }),
  };
}

/** Vẽ ghi chú và giữ nó ở cuối thân sau mỗi lần widget tự vẽ lại (nạp dữ liệu xong thường `el.empty()`). Trả hàm gỡ. */
export function renderRowsNote(body: HTMLElement, t: RowTruncation, onClearLimit: () => void): () => void {
  const { count, reason } = rowsNoteText(t);
  const note = body.createDiv({ cls: "pd-rows-note" });
  setIcon(note.createSpan({ cls: "pd-rows-note-ic" }), "alert-circle");
  const text = note.createSpan({ cls: "pd-rows-note-text" });
  text.appendText(vt("Đang dùng "));
  text.createEl("b", { text: count });
  text.appendText(vt(" dòng: {reason}", { reason }));
  if (t.cause === "limit") {
    text.appendText(" ");
    const clear = text.createEl("a", { cls: "pd-rows-note-clear", text: vt("Bỏ giới hạn"), attr: { href: "#" } });
    clear.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClearLimit();
    };
  }
  return pinLast(body, note);
}

/** Giữ `note` ở cuối thân sau mỗi lần widget tự vẽ lại; trả hàm gỡ. Dùng chung với ghi chú bảng tổng hợp (#80). */
export function pinLast(body: HTMLElement, note: HTMLElement): () => void {
  const keepLast = () => {
    if (body.lastElementChild !== note) body.appendChild(note);
  };
  const mo = new MutationObserver(keepLast);
  mo.observe(body, { childList: true });
  return () => {
    mo.disconnect();
    note.remove();
  };
}
