// #80 — ghi chú cuối thẻ khi widget tính từ bảng tổng hợp (prototype màn 21, thẻ a5):
// "Tính từ bảng tổng hợp (72,418 dòng thô, 1,240 dòng gộp). Nhanh hơn: tạo bảng tổng hợp ở nguồn".
import { formatEn } from "../data/format-number";
import type { RollupInfo } from "../data/collection-service";
import { pinLast } from "./rows-note";
import { drawIcon } from "./rollup-cards";
import { vt } from "../i18n";

export function rollupNoteText(info: RollupInfo): string {
  return vt("({v0} dòng thô, {v1} dòng gộp).", { v0: formatEn(info.rawRows), v1: formatEn(info.rollupRows) });
}

/** Vẽ ghi chú, giữ nó ở cuối thân sau mỗi lần widget vẽ lại. `onHint` = bấm "Nhanh hơn: …". Trả hàm gỡ. */
export function renderRollupNote(body: HTMLElement, info: RollupInfo, onHint: () => void): () => void {
  const note = body.createDiv({ cls: "pd-rollup-note" });
  drawIcon(note.createSpan({ cls: "pd-rollup-note-ic" }), "pd-rollup-note-svg", "layers");
  const text = note.createSpan({ cls: "pd-rollup-note-text" });
  text.appendText(vt("Tính từ "));
  text.createEl("b", { text: vt("bảng tổng hợp") });
  text.appendText(` ${rollupNoteText(info)} `);
  const hint = text.createEl("a", { cls: "pd-rollup-note-hint", text: vt("Nhanh hơn: tạo bảng tổng hợp ở nguồn"), attr: { href: "#" } });
  hint.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onHint();
  };
  return pinLast(body, note);
}
