import { App } from "obsidian";
import { CollectionItem, CollectionViewConfig } from "../data/source-types";
import { openItem } from "./open-item";
import { h, icon, mono } from "../widgets/life-kit";
import { roleVar } from "../widgets/chart-models";
import { vt, weekdayShort } from "../i18n";

const DOW = [0, 1, 2, 3, 4, 5, 6].map(weekdayShort);
const MLAB = "font-size:9.5px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;color:var(--pd-faint)";
// done → ok, trễ/rủi ro → bad (nghĩa thật); chờ duyệt → warn; còn lại → Nhấn.
const TONE: Record<string, string> = { blue: roleVar("accent"), green: "var(--pd-ok)", amber: "var(--pd-warn)", red: "var(--pd-bad)" };

function eventTime(value: string | undefined): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

function eventTone(status: string | undefined): "blue" | "green" | "amber" | "red" {
  const s = String(status || "").toLowerCase();
  if (/(done|complete|won|approved)/.test(s)) return "green";
  if (/(risk|late|blocked|high|urgent)/.test(s)) return "red";
  if (/(review|pending|medium|proposal|warning)/.test(s)) return "amber";
  return "blue";
}

/** Calendar sống như wCollCalendar: lưới tháng (tuần từ T2) + "Sắp tới" từ ngày chọn trở đi. */
export function renderCalendar(
  el: HTMLElement,
  items: CollectionItem[],
  _view: CollectionViewConfig,
  app: App
): void {
  const today = new Date();
  const state = { year: today.getFullYear(), month: today.getMonth(), selectedDay: today.getDate() };

  const wrap = h(el, "div", "display:block;height:auto", undefined, "pdw-calx");
  const board = h(wrap, "div", "display:block", undefined, "pdw-calx-board");
  const agenda = h(wrap, "div", "display:block;padding:0;border:0;background:none;border-radius:0", undefined, "pdw-calx-agenda");

  const navBtn = (parent: HTMLElement, name: string, label: string, onClick: () => void) => {
    const b = h(parent, "button", "width:auto;height:auto;padding:0;border:0;background:none;box-shadow:none;color:var(--pd-muted);cursor:pointer;display:inline-flex", undefined, "pdw-calx-nav");
    b.setAttribute("aria-label", label);
    icon(b, name);
    b.onclick = onClick;
  };

  const render = () => {
    board.empty();
    agenda.empty();

    const head = h(board, "div", "display:flex;align-items:center;justify-content:space-between;margin-bottom:8px", undefined, "pdw-calx-head");
    h(head, "b", "font-size:13px", vt("Tháng {v0}, {year}", { v0: state.month + 1, year: state.year }), "pdw-calx-title");
    const nav = h(head, "span", "display:flex;align-items:center;gap:4px", undefined, "pdw-calx-headgroup");
    const isCurrent = state.year === today.getFullYear() && state.month === today.getMonth();
    if (!isCurrent) {
      const reset = h(nav, "button", "height:auto;padding:0 6px 0 0;border:0;background:none;box-shadow:none;font-size:10.5px;color:var(--pd-faint);cursor:pointer;margin:0", vt("Hôm nay"), "pdw-calx-today");
      reset.onclick = () => {
        state.year = today.getFullYear();
        state.month = today.getMonth();
        state.selectedDay = today.getDate();
        render();
      };
    }
    navBtn(nav, "chevron-left", vt("Tháng trước"), () => {
      if (state.month === 0) {
        state.month = 11;
        state.year -= 1;
      } else state.month -= 1;
      state.selectedDay = 1;
      render();
    });
    navBtn(nav, "chevron-right", vt("Tháng sau"), () => {
      if (state.month === 11) {
        state.month = 0;
        state.year += 1;
      } else state.month += 1;
      state.selectedDay = 1;
      render();
    });

    const byDay = new Map<number, CollectionItem[]>();
    for (const it of items) {
      if (!it.date) continue;
      const d = new Date(it.date);
      if (isNaN(d.getTime()) || d.getFullYear() !== state.year || d.getMonth() !== state.month) continue;
      const day = d.getDate();
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day)!.push(it);
    }
    for (const entries of byDay.values()) entries.sort((a, b) => eventTime(a.date) - eventTime(b.date));

    const days = new Date(state.year, state.month + 1, 0).getDate();
    if (state.selectedDay > days) state.selectedDay = days;
    const grid = h(board, "div", "display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px", undefined, "pdw-calx-grid");
    DOW.forEach((d) => h(grid, "div", `${MLAB};text-align:center;padding-bottom:4px`, d, "pdw-calx-dow"));

    const startDow = (new Date(state.year, state.month, 1).getDay() + 6) % 7;
    const CELL = "min-height:44px;padding:4px;border-radius:calc(6 * var(--pd-ru));border:var(--pd-cell-border,0);box-shadow:none;gap:0;display:block;overflow:hidden";
    for (let i = 0; i < startDow; i++) h(grid, "div", `${CELL};background:none;opacity:1`, undefined, "pdw-calx-day pdw-calx-day-empty");

    for (let day = 1; day <= days; day++) {
      const dayItems = byDay.get(day) || [];
      const isToday = day === today.getDate() && state.month === today.getMonth() && state.year === today.getFullYear();
      const selected = day === state.selectedDay;
      const cell = h(
        grid,
        "div",
        `${CELL};cursor:pointer;background:${selected && !isToday ? "color-mix(in srgb,var(--pd-accent) 10%,var(--pd-card-2))" : "var(--pd-card-2)"};${isToday ? "outline:1.5px solid var(--pd-accent);outline-offset:-1.5px" : ""}`,
        undefined,
        "pdw-calx-day" + (isToday ? " today" : "") + (selected ? " selected" : "") + (dayItems.length ? " has-events" : "")
      );
      cell.onclick = () => {
        state.selectedDay = day;
        render();
      };
      mono(h(cell, "div", `font-size:9.5px;background:none;padding:0;border-radius:0;color:${isToday ? "var(--pd-accent)" : "var(--pd-faint)"};font-weight:${isToday ? 700 : 400}`, String(day), "pdw-calx-n"));
      dayItems.slice(0, 2).forEach((it) => {
        const tone = TONE[eventTone(it.status)];
        const ev = h(cell, "div", `margin-top:3px;min-height:0;font-size:9px;font-weight:600;line-height:1.45;padding:1px 4px;border-radius:calc(4 * var(--pd-ru));background:color-mix(in srgb,var(--pd-chip-fg,${tone}) var(--pd-chip-mix,16%),transparent);color:var(--pd-chip-fg,${tone});white-space:nowrap;overflow:hidden;text-overflow:ellipsis`, it.title, `pdw-calx-ev pdw-calx-ev-${eventTone(it.status)}`);
        ev.setAttribute("title", it.title);
        ev.onclick = (event) => {
          event.stopPropagation();
          if (it.path) openItem(app, it.path);
        };
      });
      if (dayItems.length > 2) h(cell, "div", "font-size:9px;color:var(--pd-muted);margin-top:2px", `+${dayItems.length - 2}`, "pdw-calx-more");
    }

    // "Sắp tới": sự kiện từ ngày đang chọn tới cuối tháng (bấm ô ngày để dời mốc).
    const upcoming = Array.from(byDay.entries())
      .filter(([d]) => d >= state.selectedDay)
      .sort((a, b) => a[0] - b[0])
      .flatMap(([d, list]) => list.map((it) => ({ d, it })))
      .slice(0, 5);
    h(agenda, "div", `${MLAB};margin:12px 0 2px`, vt("Sắp tới"), "pdw-calx-agenda-label");
    if (!upcoming.length) {
      h(agenda, "div", "font-size:11px;color:var(--pd-faint);padding:7px 0;border-top:1px solid var(--pd-hair)", vt("Không có sự kiện"), "pdw-empty");
      return;
    }
    const list = h(agenda, "div", "display:block", undefined, "pdw-calx-agenda-list");
    upcoming.forEach(({ d, it }) => {
      const tone = TONE[eventTone(it.status)];
      const row = h(list, "div", "display:flex;align-items:center;gap:10px;padding:7px 0;border:0;border-top:1px solid var(--pd-hair);border-radius:0;background:none", undefined, "pdw-calx-agenda-row");
      mono(h(row, "span", "font-size:16px;font-weight:700;width:26px;flex:0 0 auto", String(d), "pdw-calx-agenda-date"));
      h(row, "span", `width:3px;height:22px;border-radius:calc(2 * var(--pd-ru));background:${tone};flex:0 0 auto`, undefined, "pdw-calx-agenda-dot");
      h(row, "span", "font-size:12.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", it.title, "pdw-calx-agenda-title");
      if (it.path) {
        row.addClass("is-clickable");
        row.onclick = () => openItem(app, it.path);
      }
    });
  };

  render();
}
