import { App } from "obsidian";
import { DataSourceAdapter, DataviewSource, RawRecord } from "./source-types";
import { vt } from "../i18n";

/** Trang Dataview (chỉ phần adapter đọc); Dataview không có kiểu nên mọi field là `unknown`. */
interface DvFile {
  path?: string;
  name?: string;
  frontmatter?: unknown;
  tags?: unknown;
}
interface DvApi {
  pages(source: string): Iterable<{ file?: DvFile }>;
}

/** Lấy Dataview API nếu plugin đã cài + bật. */
function getDv(app: App): DvApi | null {
  const p = (app as App & { plugins?: { plugins?: Record<string, { api?: DvApi } | undefined> } }).plugins?.plugins?.["dataview"];
  return p?.api ?? null;
}

/** Nguồn: Dataview `pages(source)` — gated, không cài thì isAvailable=false. */
export const dataviewAdapter: DataSourceAdapter = {
  kind: "dataview",
  label: "Dataview",
  isAvailable: (app) => !!getDv(app),
  async query(app, source) {
    const s = source as DataviewSource;
    const dv = getDv(app);
    if (!dv) throw new Error(vt("Dataview chưa cài/bật"));
    const out: RawRecord[] = [];
    for (const p of dv.pages(s.query || "")) {
      const file = p.file;
      const tagsRaw: unknown = (file?.tags as { values?: unknown } | undefined)?.values ?? file?.tags ?? [];
      out.push({
        path: file?.path,
        title: file?.name || file?.path,
        frontmatter: (file?.frontmatter as Record<string, unknown>) || {},
        tags: (Array.isArray(tagsRaw) ? tagsRaw : []).map((t: unknown) => String(t).replace(/^#/, "")),
        links: [],
      });
    }
    return out;
  },
};
