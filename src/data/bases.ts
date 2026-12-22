import { TFile, parseYaml } from "obsidian";
import { fileToRaw } from "./native";
import { BasesSource, DataSourceAdapter, RawRecord } from "./source-types";
import { at } from "./json-read";
import { vt } from "../i18n";

function inFolder(path: string, folder?: string): boolean {
  if (!folder) return true;
  const norm = folder.replace(/\/$/, "");
  return path === norm || path.startsWith(norm + "/");
}

/**
 * Nguồn: đọc 1 file .base (interop). Parse filters.and dạng đơn giản
 * (`file.inFolder("X")` + `prop == "val"`) — đủ cho phần lớn .base như Dashboard Projects.
 * Biểu thức phức tạp bị bỏ qua (best-effort, không crash).
 */
export const basesAdapter: DataSourceAdapter = {
  kind: "bases",
  label: "Obsidian Bases",
  isAvailable: () => true, // .base là file YAML đọc được bất kể API
  async query(app, source) {
    const s = source as BasesSource;
    const file = app.vault.getAbstractFileByPath(s.file);
    if (!(file instanceof TFile)) throw new Error(vt("Không thấy file .base: ") + s.file);
    const def: unknown = parseYaml(await app.vault.cachedRead(file)) || {};
    const clauses = (at(def, "filters", "and") || []) as unknown[];

    let folder: string | undefined;
    const eqProps: Array<[string, string]> = [];
    for (const cl of clauses) {
      if (typeof cl !== "string") continue;
      let m: RegExpMatchArray | null;
      if ((m = cl.match(/file\.inFolder\(["']([^"']+)["']\)/))) {
        folder = m[1];
      } else if ((m = cl.match(/^\s*([A-Za-z0-9_.]+)\s*==\s*["']?([^"']+?)["']?\s*$/))) {
        eqProps.push([m[1], m[2]]);
      }
    }

    const out: RawRecord[] = [];
    for (const f of app.vault.getMarkdownFiles()) {
      if (!inFolder(f.path, folder)) continue;
      const fm = (app.metadataCache.getFileCache(f)?.frontmatter as Record<string, unknown>) || {};
      if (eqProps.every(([k, v]) => String(fm[k]) === String(v))) out.push(fileToRaw(app, f, fm));
    }
    return out;
  },
};
