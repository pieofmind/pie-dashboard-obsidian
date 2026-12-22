import { CollectionItem, CollectionViewConfig, DataSourceKind, RawRecord } from "./source-types";
import { vt } from "../i18n";

function basename(path: string): string {
  const b = path.split("/").pop() || path;
  return b.replace(/\.md$/, "");
}

/** RawRecord[] → CollectionItem[]. Chọn cover/date/status theo mapping của view. */
export function normalize(
  records: RawRecord[],
  view: CollectionViewConfig,
  sourceKind: DataSourceKind
): CollectionItem[] {
  return records.map((r) => {
    const fm = r.frontmatter || {};
    const tp = view.titleProp ? fm[view.titleProp] : undefined;
    const title =
      (typeof tp === "string" && tp.trim() ? tp : "") ||
      r.title ||
      (r.path ? basename(r.path) : vt("(không tên)"));
    const coverKey = view.coverProp || "cover";
    const statusKey = view.statusProp || "status";
    return {
      id: r.path || title,
      sourceKind,
      path: r.path,
      title,
      properties: fm,
      tags: r.tags || [],
      links: r.links || [],
      cover: (fm[coverKey] as string) || undefined,
      date: view.dateProp ? (fm[view.dateProp] as string) : undefined,
      status: fm[statusKey] !== undefined ? `${fm[statusKey] as string}` : undefined,
    };
  });
}
