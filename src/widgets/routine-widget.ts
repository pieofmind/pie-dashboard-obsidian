import type { WidgetDef } from "../registry";
import { animPaused } from "../prefs";
import type { WidgetInstance } from "../types";
import { loadBound } from "./bound-rows";
import { routineTextFromItems } from "../data/manual-data-migration";
import { h, lifeCard, titleOr } from "./life-kit";
import { SAMPLE_ROUTINE, currentRoutineIndex, parseRoutine } from "./routine-model";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/** Lịch trong ngày: chip giờ + việc; việc đang diễn ra tô màu nhấn, việc đã qua làm mờ. */
export const routineWidget: WidgetDef = {
  type: "routine",
  // #48 — vẽ từng bản ghi của Entity đã Bind: nhóm Bản ghi của bộ đổi (như life-bills).
  switchGroup: "records",
  title: vt("Lịch trong ngày"),
  icon: "alarm-clock",
  desc: vt("Giờ + việc trong ngày, tô sáng việc đang diễn ra"),
  defaultSize: { w: 3, h: 5 },
  category: "personal",
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: vt("Lịch trong ngày") },
    { key: "items", label: vt("Các mục (mỗi dòng: HH:MM việc)"), type: "textarea", placeholder: vt("06:00 Thức dậy\n06:30 Tập thể dục"), dependsOn: { key: "collectionId", values: [""] } }, // #40 — đã Bind bảng thì sửa trong bảng
  ],
  render(el, inst, ctx) {
    if (!inst.config?.collectionId) return draw(el, inst, toText(inst.config?.items).trim() || SAMPLE_ROUTINE);
    // #40 — giờ + việc đọc từ bảng markdown đã Bind.
    let stop: (() => void) | void;
    const unbind = loadBound(el, "routine", inst.config, ctx, (items) => {
      stop?.();
      el.empty();
      stop = draw(el, inst, routineTextFromItems(items));
    }, { fallbackView: "table" });
    return () => {
      stop?.();
      unbind?.();
    };
  },
};

function draw(el: HTMLElement, inst: WidgetInstance, text: string): (() => void) | void {
    const rows = parseRoutine(text);
    const body = lifeCard(el, { title: titleOr(inst, vt("Lịch trong ngày")), icon: "alarm-clock", type: vt("Thói quen ngày"), sub: "", cls: "pdw-routine" });
    if (!rows.length) {
      h(body, "div", "font-size:12px;color:var(--pd-muted)", vt("Chưa có mục nào. Mỗi dòng: HH:MM việc"));
      return;
    }
    const list = h(body, "div", "display:flex;flex-direction:column;gap:6px;margin-top:10px");
    const els = rows.map((r) => {
      const row = h(list, "div", "display:flex;align-items:center;gap:10px", undefined, "pdw-routine-row");
      h(row, "span", "", r.time, "pdw-routine-time");
      h(row, "span", "min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap", r.label, "pdw-routine-label");
      return row;
    });
    const paint = () => {
      const cur = currentRoutineIndex(rows, new Date());
      els.forEach((row, i) => {
        row.toggleClass("is-now", i === cur);
        row.toggleClass("is-past", i < cur);
      });
    };
    paint();
    const iv = window.setInterval(() => animPaused(el) || paint(), 30000);
    return () => window.clearInterval(iv);
}
