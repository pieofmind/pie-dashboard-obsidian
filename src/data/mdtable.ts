import { TFile } from "obsidian";
import { parseMarkdownTable, tabularToRaw } from "./tabular";
import { MdtableSource, DataSourceAdapter } from "./source-types";
import { vt } from "../i18n";

/**
 * CN2 — nguồn: đọc bảng Markdown ĐẦU TIÊN trong 1 file .md của vault → RawRecord[] (family "fact"
 * tự suy qua TABLE_SHAPED_KINDS, entity-schema.ts). Mirror csvAdapter (CN1) — parse + map dùng
 * CHUNG hạ tầng tabular.ts. KHÔNG cài `describeResource` → schema rơi về suy kiểu (AD-11), giống
 * csvAdapter.
 */
export const mdtableAdapter: DataSourceAdapter = {
  kind: "mdtable",
  label: vt("Bảng Markdown"),
  isAvailable: () => true, // file .md đọc được bất kể API, giống csvAdapter
  async query(app, source) {
    const s = source as MdtableSource;
    const file = app.vault.getAbstractFileByPath(s.file);
    if (!(file instanceof TFile)) throw new Error(vt("Không thấy file .md: ") + s.file);
    const text = await app.vault.cachedRead(file);
    return tabularToRaw(parseMarkdownTable(text), undefined, s.raw !== true);
  },
};
