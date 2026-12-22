// Widget Lịch: 4 chế độ xem Tháng / Tuần / Ngày / Danh sách, ‹ Hôm nay ›, sự kiện từ nguồn dữ liệu (như Hearth).
// Tuần/Ngày: lưới giờ, sự kiện có giờ đặt theo giờ, vạch đỏ giờ hiện tại. Bấm sự kiện → mở note.
import { setIcon, type App } from "obsidian";
import { type WidgetDef } from "../registry";
import { todayLocalYmd } from "../data/local-date";
import { lifeCard, str } from "./life-kit";
import { sourceFields } from "./life-tracker-pack";
import { openItem } from "../views/open-item";
import * as C from "./calendar-models";
import { loadBound } from "./bound-rows";
import { vt } from "../i18n";

const HOUR_PX = 44;
const cursorById = new Map<string, string>(); // ngày đang xem của từng widget (giữ qua lần vẽ lại)

/** Sự kiện cũ dạng config.events = { "<ngày trong tháng>": [{ text }] } của bản lịch tĩnh. */
function legacyEvents(c: Record<string, unknown>, today: string): C.CalEvent[] {
  const ev = (c.events || {}) as Record<string, Array<{ text: string }>>;
  return Object.entries(ev).flatMap(([d, list]) => (list || []).map((e) => ({ date: `${today.slice(0, 8)}${String(d).padStart(2, "0")}`, title: e.text })));
}

function eventChip(parent: HTMLElement, ev: C.CalEvent, app: App, cls = "pdw-calw-ev"): HTMLElement {
  const el = parent.createDiv({ cls });
  if (ev.start !== undefined) el.createSpan({ cls: "pdw-calw-ev-t", text: C.fmtTime(ev.start) });
  el.createSpan({ cls: "pdw-calw-ev-n", text: ev.title });
  el.setAttribute("title", ev.title);
  if (ev.path) { el.addClass("is-clickable"); el.onclick = (e) => { e.stopPropagation(); openItem(app, ev.path); }; }
  return el;
}

function paintMonth(box: HTMLElement, cursor: string, today: string, byDay: Map<string, C.CalEvent[]>, app: App, pick: (d: string) => void): void {
  const head = box.createDiv({ cls: "pdw-calw-wk" });
  C.WEEKDAYS.forEach((d) => head.createSpan({ text: d }));
  const weeks = C.monthGrid(cursor);
  const grid = box.createDiv({ cls: "pdw-calw-month" });
  grid.style.gridTemplateRows = `repeat(${weeks.length}, minmax(0, 1fr))`;
  const month = cursor.slice(0, 7);
  for (const day of weeks.flat()) {
    const cell = grid.createDiv({ cls: "pdw-calw-cell" + (day.slice(0, 7) !== month ? " is-out" : "") + (day === today ? " is-today" : "") });
    cell.createSpan({ cls: "pdw-calw-dn", text: String(Number(day.slice(8))) });
    const evs = byDay.get(day) ?? [];
    evs.slice(0, 3).forEach((ev) => eventChip(cell, ev, app));
    if (evs.length > 3) cell.createDiv({ cls: "pdw-calw-more", text: `+${evs.length - 3}` });
    cell.onclick = () => pick(day);
  }
}

function paintTimeGrid(box: HTMLElement, days: string[], today: string, byDay: Map<string, C.CalEvent[]>, app: App): void {
  const head = box.createDiv({ cls: "pdw-calw-tg-head" });
  head.createSpan();
  days.forEach((d) => {
    const h = head.createDiv({ cls: "pdw-calw-tg-day" + (d === today ? " is-today" : "") });
    h.createSpan({ text: C.WEEKDAYS[C.weekdayIdx(d)] });
    h.createSpan({ cls: "pdw-calw-tg-num", text: String(Number(d.slice(8))) });
  });
  const allDay = days.map((d) => (byDay.get(d) ?? []).filter((e) => e.start === undefined));
  if (allDay.some((l) => l.length)) {
    const strip = box.createDiv({ cls: "pdw-calw-tg-allday" });
    strip.createSpan({ cls: "pdw-calw-tg-lbl", text: vt("Cả ngày") });
    allDay.forEach((l) => { const col = strip.createDiv(); l.forEach((ev) => eventChip(col, ev, app)); });
  }
  const scroll = box.createDiv({ cls: "pdw-calw-tg-scroll" });
  const body = scroll.createDiv({ cls: "pdw-calw-tg-body" });
  body.style.height = `${24 * HOUR_PX}px`;
  const hours = body.createDiv({ cls: "pdw-calw-tg-hours" });
  for (let h = 0; h < 24; h++) hours.createDiv({ text: `${h}:00` }).style.top = `${h * HOUR_PX}px`;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  days.forEach((d) => {
    const col = body.createDiv({ cls: "pdw-calw-tg-col" + (d === today ? " is-today" : "") });
    for (const ev of (byDay.get(d) ?? []).filter((e) => e.start !== undefined)) {
      const el = eventChip(col, ev, app, "pdw-calw-ev pdw-calw-block");
      el.style.top = `${(ev.start! / 60) * HOUR_PX}px`;
      el.style.height = `${Math.max(22, (((ev.end ?? ev.start! + 60) - ev.start!) / 60) * HOUR_PX - 2)}px`;
    }
    if (d === today) col.createDiv({ cls: "pdw-calw-now" }).style.top = `${(nowMin / 60) * HOUR_PX}px`;
  });
  // Mở ở quanh giờ hiện tại (hoặc 7h) thay vì nửa đêm.
  window.requestAnimationFrame(() => { scroll.scrollTop = Math.max(0, ((days.includes(today) ? nowMin / 60 - 2 : 7) * HOUR_PX)); });
}

function paintList(box: HTMLElement, cursor: string, today: string, byDay: Map<string, C.CalEvent[]>, app: App): void {
  const list = box.createDiv({ cls: "pdw-calw-list" });
  let any = false;
  for (let i = 0; i < C.LIST_DAYS; i++) {
    const d = C.addDays(cursor, i);
    const evs = byDay.get(d) ?? [];
    if (!evs.length) continue;
    any = true;
    const grp = list.createDiv({ cls: "pdw-calw-lgrp" });
    grp.createDiv({ cls: "pdw-calw-lday" + (d === today ? " is-today" : ""), text: `${C.WEEKDAYS[C.weekdayIdx(d)]} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}` });
    evs.forEach((ev) => eventChip(grp, ev, app, "pdw-calw-ev pdw-calw-lrow"));
  }
  if (!any) {
    const empty = list.createDiv({ cls: "pdw-calw-empty" });
    setIcon(empty.createSpan(), "calendar-check");
    empty.createSpan({ text: vt("Không có gì trong {LIST_DAYS} ngày tới", { LIST_DAYS: C.LIST_DAYS }) });
  }
}

export const fullCalendarWidget: WidgetDef = {
  type: "calendar",
  // #48 — vẽ từng bản ghi của Entity đã Bind: nhóm Bản ghi của bộ đổi (như life-bills).
  switchGroup: "records",
  title: vt("Lịch"),
  icon: "calendar",
  desc: vt("Lịch có 4 chế độ xem Tháng / Tuần / Ngày / Danh sách; sự kiện lấy từ nguồn (property ngày, giờ bắt đầu/kết thúc)"),
  defaultSize: { w: 8, h: 6 },
  category: "personal",
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: vt("Lịch") },
    { key: "calView", label: vt("Chế độ xem mặc định"), type: "select", options: C.CAL_VIEWS.map(([k]) => k) },
    ...sourceFields(),
    { key: "startProp", label: vt("Property giờ bắt đầu (vd 09:30)"), type: "property-suggest", placeholder: "start" },
    { key: "endProp", label: vt("Property giờ kết thúc"), type: "property-suggest", placeholder: "end" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const today = todayLocalYmd();
    let view: C.CalView = C.CAL_VIEWS.some(([k]) => k === c.calView) ? (c.calView as C.CalView) : "month";
    let cursor = cursorById.get(inst.id) ?? today;
    let events: C.CalEvent[] = legacyEvents(c, today);
    const body = lifeCard(el, { title: str(c.title, vt("Lịch")), icon: "calendar", type: vt("Lịch"), sub: "", cls: "pdw-calw" });
    const bar = body.createDiv({ cls: "pdw-calw-bar" });
    const nav = bar.createDiv({ cls: "pdw-calw-nav" });
    const prev = nav.createEl("button", { cls: "pdw-calw-btn is-icon", attr: { "aria-label": vt("Trước") } });
    setIcon(prev, "chevron-left");
    const todayBtn = nav.createEl("button", { cls: "pdw-calw-btn", text: vt("Hôm nay") });
    const next = nav.createEl("button", { cls: "pdw-calw-btn is-icon", attr: { "aria-label": vt("Sau") } });
    setIcon(next, "chevron-right");
    const label = bar.createDiv({ cls: "pdw-calw-label" });
    const seg = bar.createDiv({ cls: "pdw-calw-seg" });
    const box = body.createDiv({ cls: "pdw-calw-box" });

    const paint = () => {
      cursorById.set(inst.id, cursor);
      label.setText(C.rangeLabel(view, cursor));
      seg.empty();
      C.CAL_VIEWS.forEach(([k, name]) => {
        const b = seg.createEl("button", { cls: "pdw-calw-btn" + (k === view ? " is-on" : ""), text: name });
        b.onclick = () => { view = k; paint(); };
      });
      box.empty();
      box.setAttribute("data-view", view);
      const byDay = new Map<string, C.CalEvent[]>();
      for (const ev of events) byDay.set(ev.date, [...(byDay.get(ev.date) ?? []), ev]);
      if (view === "month") paintMonth(box, cursor, today, byDay, ctx.app, (d) => { cursor = d; view = "day"; paint(); });
      else if (view === "list") paintList(box, cursor, today, byDay, ctx.app);
      else paintTimeGrid(box, view === "week" ? C.weekOf(cursor) : [cursor], today, byDay, ctx.app);
    };
    prev.onclick = () => { cursor = C.step(view, cursor, -1); paint(); };
    next.onclick = () => { cursor = C.step(view, cursor, 1); paint(); };
    todayBtn.onclick = () => { cursor = today; paint(); };
    paint();

    if (!ctx.data || !(typeof c.collectionId === "string" && c.collectionId)) return undefined;
    const dateProp = str(c.dateProp, "date");
    return loadBound(box, "calendar", c, ctx, (items) => {
      events = C.itemsToEvents(items, { dateProp, startProp: str(c.startProp, "") || undefined, endProp: str(c.endProp, "") || undefined });
      paint();
    }, { view: (v) => ({ ...v, dateProp }) });
  },
};
