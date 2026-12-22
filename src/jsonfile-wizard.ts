import type { App } from "obsidian";
import type { JsonFileSource } from "./data/source-types";
import { textInput } from "./config-field-kit";
import { listJsonFileArrays, probeJsonFile } from "./data/jsonfile";
import { renderRowsPicker, renderRowsPreview, type RowsDraft } from "./apijson-wizard";
import { vt } from "./i18n";

/**
 * #79 — bước 2 (Cấu hình) và bước 3 (Xem trước) của hộp "Kết nối nguồn dữ liệu" cho nguồn Tệp JSON: như bước 2/3
 * của API JSON (màn 20) bỏ Kết nối, Đường dẫn và Tham số ngày; ô "File .json" thay chỗ Đường dẫn.
 */

export interface JsonFileDraft extends RowsDraft {
  file: string;
}

export const newJsonFileDraft = (): JsonFileDraft => ({ file: "", rowsPath: "" });

export function jsonFileSource(d: JsonFileDraft): JsonFileSource {
  return { kind: "jsonfile", file: d.file.trim(), rowsPath: d.rowsPath.trim() };
}

/** Tên nguồn gợi ý "tên file › Mảng dòng" (như "Kết nối › Mảng dòng" của API JSON). */
export function jsonFileName(d: JsonFileDraft): string {
  const base = (d.file.trim().split("/").pop() || vt("Tệp JSON")).replace(/\.json$/i, "");
  return d.rowsPath.trim() ? `${base} › ${d.rowsPath.trim()}` : base;
}

export interface JsonFileStep2Ctx {
  app: App;
  draft: JsonFileDraft;
  /** Gắn gợi ý file .json của vault vào ô (PathSuggest của wizard). */
  suggest(input: HTMLInputElement, onPick: (path: string) => void): void;
  setBlocked(blocked: boolean): void;
  onChange(): void;
  rerender(): void;
}

/** Bước 2: File .json · Chọn mảng dòng · Mảng dòng. */
export function renderJsonFileStep2(body: HTMLElement, ctx: JsonFileStep2Ctx): void {
  const d = ctx.draft;
  const wrap = body.createDiv("pd-sw-field");
  wrap.createEl("label", { text: "File .json" });
  const input = textInput(wrap, { value: d.file, placeholder: "Data/sale-data.json", onInput: (v) => (d.file = v) });
  input.addEventListener("change", () => ctx.rerender()); // gõ xong (rời ô / Enter) → đọc file mới
  ctx.suggest(input, (path) => {
    d.file = path;
    ctx.rerender();
  });
  const file = d.file.trim();
  renderRowsPicker(body, {
    draft: d,
    key: file,
    list: () => (file ? listJsonFileArrays(ctx.app, file) : Promise.resolve([])), // chưa chọn file → chưa đọc gì
    host: "file",
    pending: vt("Đang đọc file…"),
    hint: vt("Plugin đọc file một lần rồi liệt kê các mảng tìm được."),
    failPrefix: vt("Không đọc được file."),
    setBlocked: (b) => ctx.setBlocked(b),
    onChange: () => ctx.onChange(),
  });
}

/** Bước 3: đọc file → đếm + schema suy ra + 5 dòng đầu; lỗi thì khối lỗi (không có ghi chú bản lưu đĩa: file đã ở máy). */
export async function renderJsonFileStep3(body: HTMLElement, ctx: { app: App; source: JsonFileSource; setBlocked(blocked: boolean): void }): Promise<void> {
  await renderRowsPreview(body, { load: () => probeJsonFile(ctx.app, ctx.source), source: ctx.source, setBlocked: (b) => ctx.setBlocked(b) });
}
