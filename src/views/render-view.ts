import { App } from "obsidian";
import { CollectionItem, CollectionViewConfig } from "../data/source-types";
import { renderList } from "./list-view";
import { renderTable } from "./table-view";
import { renderGallery } from "./gallery-view";
import { renderCalendar } from "./calendar-view";
import { renderBoard } from "./board-view";
import { renderTimeline } from "./timeline-view";
import { vt } from "../i18n";

/** Dispatch view type → renderer. */
export function renderView(
  el: HTMLElement,
  items: CollectionItem[],
  view: CollectionViewConfig,
  app: App
): void {
  el.empty();
  if (!items.length) {
    el.createDiv({ cls: "pdw-empty", text: vt("Không có mục nào khớp nguồn") });
    return;
  }
  switch (view.view) {
    case "table":
      renderTable(el, items, view, app);
      break;
    case "gallery":
      renderGallery(el, items, view, app);
      break;
    case "calendar":
      renderCalendar(el, items, view, app);
      break;
    case "board":
      renderBoard(el, items, view, app);
      break;
    case "timeline":
      renderTimeline(el, items, view, app);
      break;
    case "list":
    default:
      renderList(el, items, view, app);
  }
}
