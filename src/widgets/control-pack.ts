// S11.2 (AD-6) — Widget CONTROL: người xem tự lọc cả dashboard.
//
// Không có state toàn cục mới: control chỉ phát FilterClause qua `ctx.setFilterGroup`, đúng
// đường mà lọc chéo (bấm vào chart) đã dùng. Khác `dispatchFilter` ở chỗ THAY THẾ cả nhóm
// clause của chính nó — dùng toggle thì chọn giá trị thứ hai sẽ AND với giá trị cũ ⇒ 0 dòng.
import { setIcon } from "obsidian";
import type { WidgetDef, WidgetField } from "../registry";
import { SOURCE_FIELD, hasBinding } from "../registry";
import type { CollectionItem, DateRange } from "../data/source-types";
import { dateRangeToClauses } from "../data/query";
import { scopePopupToTheme } from "../themes";
import { DATE_PRESETS, dayStamp, monthGrid, parseDayStamp, rangeLabel, readRange } from "../data/date-range";
import { slicerWidget } from "./dc-6-pack";
import { paramControlWidget } from "./param-control";
import { loadBound } from "./bound-rows";
import { str as toText } from "../data/json-read";
import { vt, weekdayShort } from "../i18n";

/** Field nguồn dùng chung cho control (giống chart: chọn qua wizard "Kết nối nguồn dữ liệu…"). */
function sourceFields(): WidgetField[] {
  return [
    SOURCE_FIELD,
  ];
}

/** Nhãn + phần thân, dùng chung cho mọi control. */
function shell(el: HTMLElement, cls: string, label: string): HTMLElement {
  el.addClass("pdw", cls);
  if (label) el.createDiv({ cls: "pdw-ctl-label", text: label });
  return el.createDiv({ cls: "pdw-ctl-body" });
}

/* ============================================================
   1) Dropdown lọc — chọn 1 giá trị của một field, lọc cả dashboard.
   ============================================================ */

/** Giá trị distinct của `prop` trong items, sort alphabet. Lấy từ NGUỒN (chạy được cả với remote). */
function distinctValues(items: CollectionItem[], prop: string, max = 200): string[] {
  const set = new Set<string>();
  for (const it of items) {
    const raw = prop === "date" ? it.date : prop === "status" ? it.status ?? it.properties[prop] : it.properties[prop];
    if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) continue;
    // Property mảng (tags/multi-select) → mỗi phần tử là một lựa chọn.
    for (const v of Array.isArray(raw) ? raw : [raw]) {
      const s = String(v).trim();
      if (s) set.add(s);
    }
    if (set.size >= max) break;
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export const filterSelectWidget: WidgetDef = {
  type: "filter-select",
  title: vt("Bộ lọc: danh sách"),
  icon: "list-filter",
  desc: vt("Dropdown chọn giá trị — lọc toàn bộ dashboard"),
  defaultSize: { w: 3, h: 1 },
  category: "data",
  fields: [
    { key: "label", label: vt("Nhãn"), type: "text", placeholder: vt("Mảng") },
    { key: "filterProp", label: vt("Lọc theo field"), type: "property-suggest", placeholder: "area" },
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const prop = toText(c.filterProp).trim();
    const body = shell(el, "pdw-ctl", toText(c.label));
    if (!prop) {
      body.createDiv({ cls: "pdw-empty", text: vt("Chọn field để lọc trong phần Sửa.") });
      return;
    }
    const sel = body.createEl("select", { cls: "pdw-ctl-select" });
    sel.createEl("option", { text: vt("Tất cả"), value: "" });
    // Giá trị đang chọn lấy từ clause của CHÍNH widget này → rerender xong vẫn giữ đúng trạng thái.
    const current = toText((ctx.ownFilters ?? []).find((f) => f.property === prop)?.value);

    const paint = (values: string[]) => {
      values.forEach((v) => sel.createEl("option", { text: v, value: v }));
      sel.value = current;
    };
    const onPick = () => {
      const v = sel.value;
      ctx.setFilterGroup?.(ctx.widgetId ?? inst.id, v ? [{ property: prop, op: "eq", value: v }] : []);
    };
    sel.addEventListener("change", onPick);

    if (!ctx.data || !hasBinding(c)) {
      // Chưa cấu hình nguồn → vẫn dùng được nếu giá trị đã chọn trước đó (không mất trạng thái).
      paint(current ? [current] : []);
      return;
    }
    // #32 — nguồn qua Entity như mọi widget. Ô lọc KHÔNG theo bộ lọc dashboard (phải liệt kê mọi giá trị để chọn);
    // #80 — giá trị phân biệt đọc được từ bảng tổng hợp. Lỗi tải → khung lỗi, không âm thầm giữ lựa chọn cũ.
    return loadBound(body, "filter-select", c, ctx, (items) => paint(distinctValues(items, prop)), {
      filters: false, rollup: true, query: () => ({ limit: 500 }), view: () => ({ view: "list" }),
    });
  },
};

/* ============================================================
   2) Phạm vi ngày — preset + "Tất cả", lọc cả dashboard.
   ============================================================ */


export const filterDateRangeWidget: WidgetDef = {
  type: "filter-daterange",
  title: vt("Bộ lọc: phạm vi ngày"),
  icon: "calendar-range",
  desc: vt("Chọn khoảng thời gian — lọc toàn bộ dashboard"),
  defaultSize: { w: 3, h: 1 },
  category: "data",
  fields: [
    { key: "label", label: vt("Nhãn"), type: "text", placeholder: vt("Thời gian") },
    {
      key: "dateProp",
      label: vt("Field ngày (bắt buộc)"),
      type: "property-suggest",
      placeholder: "date_created · deadline · date",
    },
    // Cần nguồn để panel suy được KIỂU + gợi ý ĐÚNG cột ngày của nguồn đó. Không có nó thì
    // ô "Field ngày" chỉ gợi ý property vault — vô dụng khi dashboard chạy trên NocoDB.
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const prop = toText(c.dateProp).trim();
    const body = shell(el, "pdw-ctl", toText(c.label));
    // BẮT BUỘC chọn field, KHÔNG mặc định "date": nguồn remote (NocoDB) không có field ngày
    // chuẩn hoá — mặc định sai sẽ lọc sạch dữ liệu mà không báo gì. Cột thật vd `date_created`.
    if (!prop) {
      body.createDiv({ cls: "pdw-empty", text: vt("Chọn field ngày trong phần Sửa (vd date_created).") });
      return;
    }

    const saved = readRange(c.range);
    const btn = body.createEl("button", { cls: "pdw-ctl-btn" });
    const paintBtn = (r: DateRange | undefined) => {
      btn.empty();
      setIcon(btn.createSpan({ cls: "pdw-ctl-btn-ic" }), "calendar-range");
      btn.createSpan({ text: rangeLabel(r) });
    };
    paintBtn(saved);

    const commit = (r: DateRange) => {
      // Lưu vào config (AD-2: đây là cấu hình bền vững, hợp lệ) + phát filter xuống dashboard.
      ctx.updateConfig?.({ range: r });
      ctx.setFilterGroup?.(ctx.widgetId ?? inst.id, dateRangeToClauses(r, new Date(), prop));
    };
    btn.onclick = () => openRangePopover(btn, saved, commit);

    // Áp lại lựa chọn đã lưu khi MỞ dashboard. `shouldAutoApplyFilter` là false sau khi đã áp
    // hoặc sau khi người dùng bấm "Xoá hết" — nếu không, xoá xong control áp lại ngay.
    if (ctx.shouldAutoApplyFilter && saved && !("all" in saved)) {
      window.setTimeout(() => ctx.setFilterGroup?.(ctx.widgetId ?? inst.id, dateRangeToClauses(saved, new Date(), prop)), 0);
    }
  },
};


const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6].map(weekdayShort);
const MONTH_VN = (y: number, m: number) => `THG ${m} ${y}`;

/**
 * Popover chọn phạm vi: cột preset + lịch 2 tháng + Huỷ/Áp dụng (theo Looker).
 * Bấm ngày lần 1 = mốc đầu, lần 2 = mốc cuối; bấm tiếp bắt đầu lại từ đầu.
 * Chỉ ghi khi bấm "Áp dụng" — bấm nhầm ngày không làm dashboard nhảy lung tung.
 */
function openRangePopover(anchor: HTMLElement, current: DateRange | undefined, onApply: (r: DateRange) => void): void {
  activeDocument.querySelectorAll(".pdw-dr-pop").forEach((e) => e.remove());
  const pop = activeDocument.body.createDiv({ cls: "pdw-dr-pop" });
  scopePopupToTheme(pop, anchor); // popup ngoài .pd-root → copy theme để token --pd-* phân giải
  const rect = anchor.getBoundingClientRect();
  pop.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 380)}px`;
  pop.style.left = `${Math.min(rect.left, window.innerWidth - 560)}px`;

  let draft: DateRange | undefined = current;
  let anchorDay: Date | null = null; // mốc đầu đang chờ mốc cuối
  let view = new Date();
  if (current && "from" in current) view = parseDayStamp(current.from) ?? view;

  const close = () => {
    pop.remove();
    activeDocument.removeEventListener("mousedown", onOutside, true);
  };
  const onOutside = (ev: MouseEvent) => {
    if (!pop.contains(ev.target as Node) && ev.target !== anchor) close();
  };
  activeDocument.addEventListener("mousedown", onOutside, true);

  const main = pop.createDiv({ cls: "pdw-dr-main" });
  const left = main.createDiv({ cls: "pdw-dr-presets" });
  const cals = main.createDiv({ cls: "pdw-dr-cals" });
  const foot = pop.createDiv({ cls: "pdw-dr-foot" });
  const curLabel = foot.createSpan({ cls: "pdw-dr-cur" });

  const draw = () => {
    // Nhãn phải vẽ lại trong draw(), không chỉ một lần lúc mở — nếu không, chọn xong
    // chân popover vẫn ghi "Tất cả" và người dùng không biết mình vừa chọn khoảng nào.
    curLabel.setText(anchorDay ? vt("{v0} → chọn mốc cuối", { v0: rangeLabel({ from: dayStamp(anchorDay), to: dayStamp(anchorDay) }) }) : rangeLabel(draft));
    left.empty();
    let lastGroup = "";
    DATE_PRESETS.forEach((p) => {
      if (p.group !== lastGroup) {
        left.createDiv({ cls: "pdw-dr-group", text: p.group });
        lastGroup = p.group;
      }
      const on = !!draft && JSON.stringify(draft) === JSON.stringify(p.range);
      const item = left.createDiv({ cls: "pdw-dr-preset" + (on ? " is-on" : ""), text: p.label });
      item.onclick = () => {
        draft = p.range;
        anchorDay = null;
        draw();
      };
    });

    cals.empty();
    const nav = (delta: number) => {
      view = new Date(view.getFullYear(), view.getMonth() + delta, 1, 12);
      draw();
    };
    for (let i = 0; i < 2; i++) {
      const d = new Date(view.getFullYear(), view.getMonth() + i, 1, 12);
      const cal = cals.createDiv({ cls: "pdw-dr-cal" });
      const head = cal.createDiv({ cls: "pdw-dr-calhead" });
      const prev = head.createSpan({ cls: "pdw-dr-nav" + (i === 0 ? "" : " is-hidden") });
      setIcon(prev, "chevron-left");
      prev.onclick = () => nav(-1);
      head.createSpan({ cls: "pdw-dr-caltitle", text: MONTH_VN(d.getFullYear(), d.getMonth() + 1) });
      const next = head.createSpan({ cls: "pdw-dr-nav" + (i === 1 ? "" : " is-hidden") });
      setIcon(next, "chevron-right");
      next.onclick = () => nav(1);

      const grid = cal.createDiv({ cls: "pdw-dr-grid" });
      WEEKDAYS.forEach((w) => grid.createDiv({ cls: "pdw-dr-dow", text: w }));
      // Khoảng đang chọn để tô nền: ưu tiên mốc đang kéo dở, không có thì lấy draft tuyệt đối.
      const span =
        anchorDay !== null
          ? { a: dayStamp(anchorDay), b: dayStamp(anchorDay) }
          : draft && "from" in draft
            ? { a: draft.from, b: draft.to }
            : null;
      monthGrid(d.getFullYear(), d.getMonth() + 1).forEach((cell) => {
        if (!cell) return void grid.createDiv({ cls: "pdw-dr-day is-blank" });
        const stamp = dayStamp(cell);
        const inSpan = !!span && stamp >= (span.a < span.b ? span.a : span.b) && stamp <= (span.a < span.b ? span.b : span.a);
        const edge = !!span && (stamp === span.a || stamp === span.b);
        const el2 = grid.createDiv({
          cls: "pdw-dr-day" + (inSpan ? " is-in" : "") + (edge ? " is-edge" : ""),
          text: String(cell.getDate()),
        });
        el2.onclick = () => {
          if (anchorDay === null) {
            anchorDay = cell;
          } else {
            const a = dayStamp(anchorDay);
            const b = stamp;
            draft = a <= b ? { from: a, to: b } : { from: b, to: a };
            anchorDay = null;
          }
          draw();
        };
      });
    }
  };
  draw();

  const cancel = foot.createEl("button", { text: vt("Huỷ") });
  cancel.onclick = close;
  const ok = foot.createEl("button", { cls: "mod-cta", text: vt("Áp dụng") });
  ok.onclick = () => {
    onApply(draft ?? { all: true });
    close();
  };
}

/* ============================================================
   Kiểu Bộ lọc DUY NHẤT (#39) — `config.mode` chọn cách lọc, mỗi cách là render cũ giữ nguyên.
   Bind nguồn qua Entity như mọi widget; KHÔNG khai `data` capability nên không vào bộ đổi loại.
   ============================================================ */
const MODES: Record<string, WidgetDef> = { value: filterSelectWidget, daterange: filterDateRangeWidget, multi: slicerWidget, param: paramControlWidget };
const SOURCE_KEYS = new Set([...sourceFields().map((f) => f.key), "taskPath", "taskStatus"]);

export const filterWidget: WidgetDef = {
  type: "filter",
  title: vt("Bộ lọc"),
  icon: "list-filter",
  desc: vt("Lọc toàn bộ dashboard theo giá trị (danh sách, nhiều lựa chọn), theo khoảng ngày, hoặc đặt Parameter cho trường tính toán"),
  defaultSize: { w: 3, h: 1 },
  category: "data",
  fields: [
    { key: "mode", label: vt("Cách lọc"), type: "select", options: Object.keys(MODES), optionLabels: { value: vt("Chọn giá trị"), daterange: vt("Khoảng ngày"), multi: vt("Chọn nhiều"), param: "Parameter" } },
    ...Object.entries(MODES).flatMap(([mode, def]) =>
      (def.fields ?? []).filter((f) => !SOURCE_KEYS.has(f.key)).map((f) => ({ ...f, dependsOn: { key: "mode", values: [mode] } }))
    ),
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const mode = toText(inst.config.mode ?? "value");
    return (MODES[mode] ?? filterSelectWidget).render(el, inst, ctx);
  },
};

export const controlPack: WidgetDef[] = [filterWidget];
