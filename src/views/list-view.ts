import { App } from "obsidian";
import { CollectionItem, CollectionViewConfig } from "../data/source-types";
import { toLocalYmd } from "../data/local-date";
import { openItem } from "./open-item";
import { shortDate } from "./property-renderers";
import { isLate, stateIcon, taskState } from "./task-tones";
import { vt } from "../i18n";

const DATE_KEYS = new Set(["due", "date", "scheduled", "start"]);
const dueOf = (it: CollectionItem) => (it.properties.due as string | undefined) ?? it.date;

/**
 * Danh sách: không chấm màu, không chip trạng thái lặp từng dòng.
 * Việc (có trạng thái): chia nhóm Đang làm / Đã trễ / Sắp tới, vòng tick (nửa = đang làm), hạn bên phải (trễ = đỏ).
 */
export function renderList(el: HTMLElement, items: CollectionItem[], view: CollectionViewConfig, app: App): void {
  const box = el.createDiv({ cls: "pdw-list-items pdw-coll-list" });
  const today = toLocalYmd(new Date());
  const isTask = (it: CollectionItem) => it.sourceKind === "task" || it.status !== undefined || it.properties.status !== undefined;
  const statusOf = (it: CollectionItem) => it.status ?? it.properties.status;
  const extraKeys = (view.visibleProps ?? []).filter((k) => !DATE_KEYS.has(k) && k !== "status" && k !== view.statusProp && k !== view.dateProp);

  const row = (it: CollectionItem) => {
    const task = isTask(it);
    const r = box.createDiv({ cls: "pdw-list-row pdw-coll-row" + (task ? " is-task" : "") });
    r.createSpan({ cls: "pdw-list-text", text: it.title });
    if (task) stateIcon(r, taskState(statusOf(it)));
    const extra = extraKeys.map((k) => it.properties[k]).filter((v) => v !== undefined && v !== null && v !== "").map(String).join(" · ");
    if (extra) r.createSpan({ cls: "pdw-coll-meta", text: extra });
    const due = dueOf(it);
    if (due) {
      const late = task && taskState(statusOf(it)) !== "doing" && isLate(due, today);
      r.createSpan({ cls: "pdw-coll-due" + (late ? " is-late" : ""), text: `${late ? vt("trễ từ") : task ? vt("hạn") : ""} ${shortDate(due)}`.trim() });
    }
    if (it.path) {
      r.addClass("is-clickable");
      r.onclick = () => openItem(app, it.path);
    }
  };

  if (!items.some(isTask)) { items.forEach(row); return; }
  const byDue = (a: CollectionItem, b: CollectionItem) => String(dueOf(a) ?? "9999").localeCompare(String(dueOf(b) ?? "9999"));
  const doing = items.filter((it) => taskState(statusOf(it)) === "doing").sort(byDue);
  const rest = items.filter((it) => !doing.includes(it));
  const late = rest.filter((it) => isLate(dueOf(it), today)).sort(byDue);
  const next = rest.filter((it) => !late.includes(it)).sort(byDue);
  const groups: Array<[string, CollectionItem[]]> = [[vt("Đang làm"), doing], [vt("Đã trễ"), late], [vt("Sắp tới"), next]];
  const shown = groups.filter(([, g]) => g.length);
  for (const [name, g] of shown) {
    if (shown.length > 1) {
      const h = box.createDiv({ cls: "pdw-coll-grp" });
      h.appendText(name);
      h.createSpan({ cls: "pdw-coll-grp-n", text: String(g.length) });
    }
    g.forEach(row);
  }
}
