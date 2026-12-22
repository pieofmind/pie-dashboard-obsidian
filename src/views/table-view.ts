import { App } from "obsidian";
import { CollectionItem, CollectionViewConfig } from "../data/source-types";
import { openItem } from "./open-item";
import { inferredType, renderPropertyValue } from "./property-renderers";
import { h } from "../widgets/life-kit";
import { cellRole, columnRange } from "../data/cond-format";
import { roleVar } from "../widgets/chart-models";
import { vt } from "../i18n";

const COL_BLOCKLIST = new Set(["position", "aliases", "cssclasses", "tags", "title"]);

function inferCols(items: CollectionItem[]): string[] {
  const keys = new Set<string>();
  items.slice(0, 12).forEach((it) =>
    Object.keys(it.properties).forEach((k) => {
      if (!COL_BLOCKLIST.has(k)) keys.add(k);
    })
  );
  return Array.from(keys).slice(0, 4);
}

/** Render CollectionItem[] thành bảng (cột = visibleProps hoặc suy ra). */
export function renderTable(
  el: HTMLElement,
  items: CollectionItem[],
  view: CollectionViewConfig,
  app: App
): void {
  const cols = view.visibleProps?.length ? view.visibleProps : inferCols(items);
  // Ngày canh phải như cột "Hạn" của wCollTable.
  const right = new Set(cols.filter((c) => { const v = items.find((it) => it.properties[c] != null)?.properties[c]; return inferredType(c, v, view) === "date"; }));
  const wrap = el.createDiv({ cls: "pdw-tt-wrap" });
  const tbl = h(wrap, "table", "width:100%;border-collapse:collapse;line-height:inherit;font-size:12px", undefined, "pdw-tt-table pdw-coll-table");
  const trh = h(tbl.createEl("thead"), "tr", "color:var(--pd-faint);font-family:var(--font-mono);font-size:9px;text-transform:uppercase;letter-spacing:.06em");
  const th = (t: string, align = "left") => h(trh, "th", `text-align:${align};padding:0 10px 9px 0;font-weight:500;border:0;color:inherit;font-size:inherit;letter-spacing:inherit`, t);
  th(view.propLabels?.title ?? vt("Tên"));
  cols.forEach((c) => th(view.propLabels?.[c] ?? c, right.has(c) ? "right" : "left"));
  // #65 — khoảng giá trị cho cột có Thang màu theo giá trị (heatmap), tính trên các hàng đang hiện.
  const ranges = Object.fromEntries(cols.filter((c) => view.propRules?.[c]?.some((r) => r.op === "scale")).map((c) => [c, columnRange(items.map((it) => it.properties[c]))]));
  const tb = tbl.createEl("tbody");
  const TD = "padding:9px 10px 9px 0;border:0;vertical-align:middle";
  for (const it of items) {
    const tr = h(tb, "tr", "border-top:1px solid var(--pd-hair)");
    const td0 = h(tr, "td", `${TD};font-weight:600`, undefined, "t");
    const link = h(td0, "span", "color:var(--pd-accent)", it.title, "pdw-coll-link");
    if (it.path) {
      link.addClass("is-clickable");
      link.onclick = () => openItem(app, it.path);
    }
    cols.forEach((c) => {
      const td = h(tr, "td", `${TD};color:var(--pd-muted)${right.has(c) ? ";text-align:right" : ""}`);
      renderPropertyValue(td, c, it.properties[c], view);
      if (view.propRules?.[c]) td.addClass("pd-cf-col");
      const role = cellRole(it.properties[c], view.propRules?.[c], ranges[c]);
      if (role) {
        td.addClass("pd-cf");
        td.style.setProperty("--pd-cf", roleVar(role));
      }
    });
  }
}
