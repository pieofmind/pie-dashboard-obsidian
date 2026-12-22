import { TFile } from "obsidian";
import { parseCsv, tabularToRaw } from "./tabular";
import { CsvSource, DataSourceAdapter } from "./source-types";
import { vt } from "../i18n";

/**
 * CN1 — nguồn: đọc 1 file .csv trong vault → RawRecord[] (family "fact" tự suy qua
 * TABLE_SHAPED_KINDS, entity-schema.ts). Parse + map dùng CHUNG hạ tầng tabular.ts (mdtable/xlsx
 * sau đổ vào cùng khuôn). KHÔNG cài `describeResource` → schema rơi về suy kiểu (AD-11), tương
 * thích ngược (giống các adapter tệp vault khác chưa khai schema).
 */
export const csvAdapter: DataSourceAdapter = {
  kind: "csv",
  label: vt("File CSV"),
  isAvailable: () => true, // file .csv đọc được bất kể API, giống basesAdapter
  async query(app, source) {
    const s = source as CsvSource;
    const file = app.vault.getAbstractFileByPath(s.file);
    if (!(file instanceof TFile)) throw new Error(vt("Không thấy file .csv: ") + s.file);
    const text = await app.vault.cachedRead(file);
    return tabularToRaw(parseCsv(text));
  },
};
