import { App } from "obsidian";
import { CollectionItem, CollectionViewConfig } from "../data/source-types";
import { toLocalYmd } from "../data/local-date";
import { openItem } from "./open-item";
import { shortDate } from "./property-renderers";
import { STATE_COLOR, STATE_LABEL, isLate, laneLabel, ownerColor, ownerInitial, ownersOf, laneState, stateIcon, taskState } from "./task-tones";

function groupKey(it: CollectionItem, view: CollectionViewConfig): string {
  const prop = view.groupProp || view.statusProp || "status";
  const raw = prop === "status" ? it.status : it.properties[prop];
  if (raw === undefined || raw === null || raw === "") return "No status";
  return `${raw as string}`;
}

/** Cột trạng thái quen thuộc xếp theo luồng việc; còn lại giữ thứ tự xuất hiện (lane theo đúng thứ tự trong file). */
function sortGroups(groups: Map<string, CollectionItem[]>): string[] {
  const preferred = ["Backlog", "Not started", "Todo", "To do", "Open", "In progress", "Doing", "Review", "Done", "Completed"];
  const keys = Array.from(groups.keys());
  return keys.sort((a, b) => {
    const ai = preferred.indexOf(a);
    const bi = preferred.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
    return keys.indexOf(a) - keys.indexOf(b);
  });
}

/** Kanban: cột màu thường; màu chỉ ở chân thẻ (người phụ trách + trạng thái, cùng màu Pie Tasks). */
export function renderBoard(el: HTMLElement, items: CollectionItem[], view: CollectionViewConfig, app: App): void {
  const groups = new Map<string, CollectionItem[]>();
  for (const it of items) {
    const key = groupKey(it, view);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(it);
  }
  const today = toLocalYmd(new Date());
  const board = el.createDiv({ cls: "pdw-board" });
  for (const key of sortGroups(groups)) {
    const list = groups.get(key)!;
    const col = board.createDiv({ cls: "pdw-board-col" });
    const head = col.createDiv({ cls: "pdw-board-head" });
    const [name, ...rest] = laneLabel(key).split(/\s+-\s+/);
    stateIcon(head.createSpan({ cls: "pdw-board-title", text: name }), laneState(name));
    head.createSpan({ cls: "pdw-board-count", text: String(list.length) });
    if (rest.length) col.createDiv({ cls: "pdw-board-sub", text: rest.join(" · ") });

    const cards = col.createDiv({ cls: "pdw-board-cards" });
    for (const it of list) {
      const card = cards.createDiv({ cls: "pdw-board-card" });
      card.createDiv({ cls: "pdw-board-card-title", text: it.title });
      const ft = card.createDiv({ cls: "pdw-board-ft" });
      for (const who of ownersOf(it.properties.assignee ?? it.properties.owner).slice(0, 3)) {
        const av = ft.createSpan({ cls: "pdw-board-av", text: ownerInitial(who), attr: { title: who, "aria-label": who } });
        av.style.background = ownerColor(who);
      }
      const status = it.status ?? it.properties.status;
      const due = (it.properties.due as string | undefined) ?? it.date;
      // Như Pie Tasks: luôn hiện nhãn trạng thái; trễ hạn thì thêm nhãn "Quá hạn" riêng.
      const chip = (k: keyof typeof STATE_LABEL) => {
        const c = ft.createSpan({ cls: "pdw-board-state", text: STATE_LABEL[k] });
        c.style.setProperty("--sc", STATE_COLOR[k]);
        stateIcon(c, k);
      };
      if (status !== undefined) chip(taskState(status));
      if (isLate(due, today) && taskState(status) !== "completed") chip("over");
      if (due) ft.createSpan({ cls: "pdw-board-due" + (isLate(due, today) ? " is-late" : ""), text: shortDate(due) });
      if (!ft.childElementCount) ft.remove();
      if (it.path) {
        card.addClass("is-clickable");
        card.onclick = () => openItem(app, it.path);
      }
    }
  }
}
