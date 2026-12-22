import { App, TFile } from "obsidian";
import { ApiJsonError, findRowArrays, rowsAt, rowsPathError, type RowArray } from "./apijson";
import { pickTitle } from "./remote-http";
import { markTruncation } from "./row-truncation";
import type { DataSourceAdapter, JsonFileSource, RawRecord } from "./source-types";
import { vt } from "../i18n";

/**
 * #79 — nguồn "Tệp JSON": mảng dòng trong 1 file .json của vault (vd số bán hàng một job ghi ra
 * `Report/sale-data.json`). Bản cục bộ của API JSON: dò mảng, đọc Mảng dòng và chữ lỗi dùng
 * chung apijson.ts. Không phải remote → CollectionService đọc lại khi vault báo file đổi, như CSV.
 */

/** Đọc + parse file. Lỗi là ApiJsonError để wizard và khối lỗi widget hiện đúng tiêu đề + chi tiết. */
async function readVaultJson(app: App, path: string): Promise<{ json: unknown; bytes: number; ms: number }> {
  const started = Date.now();
  const file = app.vault.getAbstractFileByPath(path.trim());
  if (!(file instanceof TFile)) throw new ApiJsonError(vt("Không thấy file"), vt("Không có {path} trong vault. Kiểm lại File .json.", { path }));
  const text = await app.vault.cachedRead(file);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApiJsonError(vt("File không phải JSON"), vt("{path} không đọc được thành JSON. Kiểm lại nội dung file.", { path }));
  }
  return { json, bytes: text.length, ms: Date.now() - started };
}

/** Mọi mảng đối tượng trong file (ô "Chọn mảng dòng" của wizard). */
export async function listJsonFileArrays(app: App, path: string): Promise<RowArray[]> {
  return findRowArrays((await readVaultJson(app, path)).json);
}

/** Đọc file một lần (wizard + adapter dùng chung): dòng ở Mảng dòng + cỡ + thời gian. */
export async function probeJsonFile(
  app: App,
  s: Pick<JsonFileSource, "file" | "rowsPath">
): Promise<{ rows: Record<string, unknown>[]; bytes: number; ms: number }> {
  const res = await readVaultJson(app, s.file);
  const rows = rowsAt(res.json, s.rowsPath ?? "");
  if (!rows) throw rowsPathError(s.rowsPath ?? "", findRowArrays(res.json), "file");
  return { rows, bytes: res.bytes, ms: res.ms };
}

export const jsonFileAdapter: DataSourceAdapter = {
  kind: "jsonfile",
  label: vt("Tệp JSON"),
  isAvailable: () => true, // file .json đọc được bất kể API, giống csvAdapter
  async query(app, source) {
    const s = source as JsonFileSource;
    const { rows } = await probeJsonFile(app, s);
    const toRecords = (list: Record<string, unknown>[]): RawRecord[] =>
      list.map((row) => ({ title: pickTitle(row), frontmatter: row, extra: { file: true } }));
    const limit = s.limit && s.limit > 0 ? s.limit : undefined;
    if (limit && rows.length > limit) return markTruncation(toRecords(rows.slice(0, limit)), limit, rows.length, "limit");
    return toRecords(rows);
  },
};
