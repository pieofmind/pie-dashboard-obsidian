import type { WidgetCtx, WidgetDef, WidgetField } from "../registry";
import { SOURCE_FIELD, hasBinding } from "../registry";
import type { CollectionItem } from "../data/source-types";
import { todayLocalYmd } from "../data/local-date";
import { deltaChip, chip, h, icon, lifeCard, list, mono, num, str } from "./life-kit";
import * as M from "./life-models";
import { LIFE_DATA, lifeConfig } from "../data/life-data-spec";
import { loadBound } from "./bound-rows";
import { vt, weekdayShort, unitH, unitM } from "../i18n";

/* ============================================================
   Life tracker pack — 10 widget số liệu (Personal Life)
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Personal Life).html — wSleepStages/wWater/wWorkout/
   wHabitGrid/wStreak/wHeatCal/wMoodWeek/wMoodMonth/wCashflow/
   wLangStreak/wScreenTime.
   Hợp đồng dữ liệu (cho MỌI vault): 1 bản ghi = 1 ngày (hoặc 1
   giao dịch) có property ngày; tên property cấu hình trong widget.
   Chưa gắn nguồn → số mẫu prototype; gắn rồi mà rỗng → trạng thái
   trống; tải lỗi → .pd-widget-error (AD-3, cấm rơi về số mẫu).
   ============================================================ */

/** Field chọn nguồn vault (y hệt các pack khác). */
export function sourceFields(): WidgetField[] {
  return [
    SOURCE_FIELD,
    { key: "dateProp", label: vt("Property ngày (thiếu thì lấy ngày trong tên note)"), type: "property-suggest", placeholder: "date" },
  ];
}

/**
 * Chạy 3 nhánh dữ liệu chung: chưa gắn nguồn → `sample()`; gắn rồi → tải bản ghi rồi `data(items, today)`;
 * lỗi tải → hiện lỗi thật. Trả cleanup (huỷ + bỏ nghe vault) cho render().
 */
export function bindItems(
  body: HTMLElement,
  context: string,
  c: Record<string, unknown>,
  ctx: WidgetCtx,
  sample: () => void,
  data: (items: CollectionItem[], today: string) => void
): (() => void) | undefined {
  if (!ctx.data || !hasBinding(c)) {
    sample();
    sampleChip(body);
    return undefined;
  }
  const dateProp = str(c.dateProp, "date");
  return loadBound(body, context, c, ctx, (items) => {
    body.empty();
    // Đã gắn nguồn mà chưa có bản ghi → nói rõ, đừng vẽ số 0 như thể có dữ liệu.
    if (!items.length) return empty(body, vt("Nguồn chưa có bản ghi nào — thêm note vào nguồn là widget có số liệu"));
    data(items, todayLocalYmd());
  }, { view: (v) => ({ ...v, dateProp }) });
}

/** Ô nguồn của widget Life đã khai Ô dữ liệu (#47): Field ngày nằm ở Phương diện nên bỏ ô dateProp. */
const lifeSourceFields = (): WidgetField[] => sourceFields().filter((f) => f.key !== "dateProp");

/** Chip "Mẫu" chuẩn (.pd-chart-sample) đặt trong dòng tiêu đề thẻ Life, cạnh tên — không chồng nhãn loại bên phải. */
function sampleChip(body: HTMLElement): void {
  const title = body.parentElement?.querySelector<HTMLElement>(".pdw-lp-t");
  (title ?? body).createSpan({ cls: "pd-chart-sample pdw-lp-sample", text: vt("Mẫu") });
}

/** Dòng trống khi đã gắn nguồn mà chưa có bản ghi phù hợp. */
export function empty(body: HTMLElement, text: string): void {
  h(body, "div", "font-size:12px;color:var(--pd-muted);padding:18px 0;text-align:center", text, "pd-chart-empty");
}

const dp = (c: Record<string, unknown>) => str(c.dateProp, "date");

/* ---------- 1. Giấc ngủ ---------- */
const STAGE_COLOR: Record<M.SleepStage, string> = { awake: "var(--pd-t5)", rem: "var(--pd-t3)", light: "var(--pd-t2)", deep: "var(--pd-t1)" };
const STAGE_LABEL: Record<M.SleepStage, string> = { awake: vt("Thức"), rem: "REM", light: vt("Nông"), deep: vt("Sâu") };
function paintSleep(body: HTMLElement, m: M.SleepModel): void {
  const top = h(body, "div", "display:flex;align-items:baseline;gap:10px;margin-bottom:12px");
  mono(h(top, "span", "font-size:26px;font-weight:800", `${Math.floor(m.minutes / 60)}${unitH()} ${m.minutes % 60}${unitM()}`));
  h(top, "span", "font-size:11px;color:var(--pd-muted)", m.range);
  const q = { good: [vt("Tốt"), "var(--pd-ok)"], ok: [vt("Khá"), "var(--pd-warn)"], low: [vt("Ít"), "var(--pd-bad)"] }[m.quality];
  chip(top, q[0], q[1], "margin-left:auto");
  const total = m.blocks.reduce((a, b) => a + b.minutes, 0) || 1;
  const hyp = h(body, "div", "display:flex;gap:2px;height:44px;align-items:stretch");
  m.blocks.forEach((b) => h(hyp, "div", `width:${((b.minutes / total) * 100).toFixed(2)}%;background:${STAGE_COLOR[b.stage]};border-radius:calc(3 * var(--pd-ru))`));
  if (!m.share.length) return;
  const legend = h(body, "div", "display:flex;flex-wrap:wrap;gap:12px;margin-top:12px");
  m.share.forEach((s) => {
    const it = h(legend, "span", "display:flex;align-items:center;gap:5px;font-size:10.5px;color:var(--pd-muted)");
    h(it, "i", `width:9px;height:9px;border-radius:calc(2 * var(--pd-ru));background:${STAGE_COLOR[s.stage]}`);
    it.appendText(`${STAGE_LABEL[s.stage]} ${Math.round(s.ratio * 100)}%`);
  });
}
export const sleepStagesWidget: WidgetDef = {
  type: "life-sleep",
  title: vt("Giấc ngủ đêm qua"),
  icon: "moon",
  desc: vt("Dòng thời gian các pha ngủ + tổng thời lượng (property giờ ngủ/giờ dậy mỗi ngày)"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-sleep"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "startProp", label: vt("Property giờ đi ngủ (HH:mm)"), type: "property-suggest", placeholder: "sleep_start" },
    { key: "endProp", label: vt("Property giờ dậy (HH:mm)"), type: "property-suggest", placeholder: "sleep_end" },
    { key: "goalHours", label: vt("Mục tiêu giờ ngủ"), type: "number", placeholder: "7" },
    { key: "seqProp", label: vt("Chuỗi pha ngủ (tuỳ chọn, vd light 18, deep 26)"), type: "property-suggest", placeholder: "sleep_stages", hideWhenUnbound: true },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-sleep", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Giấc ngủ đêm qua")), icon: "moon", type: vt("Giấc ngủ"), sub: vt("Dòng thời gian các pha ngủ + tổng thời lượng"), cls: "pdw-lp-sleep" });
    return bindItems(body, "life-sleep", c, ctx, () => paintSleep(body, M.SAMPLE_SLEEP), (items, today) => {
      const m = M.sleepModel(items, today, {
        dateProp: dp(c),
        startProp: str(c.startProp, "sleep_start"),
        endProp: str(c.endProp, "sleep_end"),
        seqProp: str(c.seqProp, "sleep_stages"),
        stageProps: { deep: str(c.deepProp, "sleep_deep"), rem: str(c.remProp, "sleep_rem"), light: str(c.lightProp, "sleep_light"), awake: str(c.awakeProp, "sleep_awake") },
        goalHours: num(c.goalHours, 7),
      });
      if (m) paintSleep(body, m);
      else empty(body, vt("Chưa có dữ liệu ngủ 7 ngày gần đây"));
    });
  },
};

/* ---------- 2. Uống nước ---------- */
function paintWater(body: HTMLElement, m: M.WaterModel): void {
  const l = (n: number) => (Math.round((n * m.mlPerGlass) / 100) / 10).toFixed(1);
  const top = h(body, "div", "display:flex;align-items:baseline;gap:8px;margin-bottom:14px");
  const big = mono(h(top, "span", "font-size:26px;font-weight:800", l(m.done)));
  h(big, "span", "font-size:12px;color:var(--pd-muted)", `/${l(m.goal)} L`);
  chip(top, `${m.done}/${m.goal} ly`, "var(--pd-accent)", "margin-left:auto");
  const glasses = h(body, "div", "display:flex;gap:7px;align-items:flex-end");
  for (let i = 0; i < Math.min(m.goal, 12); i++) {
    const on = i < m.done;
    h(glasses, "div", `flex:1;aspect-ratio:.62;border:2px solid ${on ? "var(--pd-accent)" : "var(--pd-hair)"};border-radius:calc(3 * var(--pd-ru)) 3px 6px 6px;background:${on ? "color-mix(in srgb,var(--pd-accent) 30%,transparent)" : "transparent"};position:relative`);
  }
  const bar = h(body, "div", "height:8px;border-radius:99px;background:var(--pd-hair);overflow:hidden;margin-top:16px");
  h(bar, "div", `height:100%;width:${Math.min(100, (m.done / Math.max(1, m.goal)) * 100)}%;background:var(--pd-accent);border-radius:99px`);
}
export const waterWidget: WidgetDef = {
  type: "life-water",
  title: vt("Uống nước"),
  icon: "droplet",
  desc: vt("Số ly đã uống trong ngày so mục tiêu"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-water"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "goal", label: vt("Mục tiêu (ly)"), type: "number", placeholder: "8" },
    { key: "mlPerGlass", label: vt("ml mỗi ly"), type: "number", placeholder: "250" },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-water", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Uống nước")), icon: "droplet", type: vt("Uống nước"), sub: vt("Số ly đã uống trong ngày so mục tiêu"), cls: "pdw-lp-water" });
    const goal = Math.max(1, Math.round(num(c.goal, 8)));
    const ml = Math.max(1, num(c.mlPerGlass, 250));
    return bindItems(body, "life-water", c, ctx, () => paintWater(body, M.SAMPLE_WATER), (items, today) =>
      paintWater(body, M.waterModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "water"), goal, mlPerGlass: ml }))
    );
  },
};

/* ---------- 3. Tập luyện ---------- */
function paintWorkout(body: HTMLElement, m: M.WorkoutModel): void {
  const H = 130;
  const mx = Math.max(80, m.target * 2, ...m.days.map((d) => d.minutes));
  const total = m.days.reduce((a, d) => a + d.minutes, 0);
  const hits = m.days.filter((d) => d.minutes >= m.target).length;
  const top = h(body, "div", "display:flex;align-items:baseline;gap:8px;margin-bottom:12px");
  const big = mono(h(top, "span", "font-size:22px;font-weight:800", String(Math.round(total))));
  h(big, "span", "font-size:11px;color:var(--pd-muted)", vt("phút / tuần"));
  chip(top, vt("{hits}/7 ngày đạt", { hits }), "var(--pd-accent)", "margin-left:auto");
  const cols = h(body, "div", "display:flex;gap:8px;align-items:flex-end");
  m.days.forEach((d) => {
    const col = h(cols, "div", "flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0");
    const bar = h(col, "div", `position:relative;width:22px;height:${H}px;background:var(--pd-hair);border-radius:calc(6 * var(--pd-ru));overflow:visible`);
    h(bar, "div", `position:absolute;left:0;right:0;bottom:0;height:${((d.minutes / mx) * H).toFixed(0)}px;background:${d.minutes >= m.target ? "var(--pd-accent)" : "var(--pd-t4)"};border-radius:calc(6 * var(--pd-ru))`);
    h(bar, "div", `position:absolute;left:-4px;right:-4px;bottom:${((m.target / mx) * H).toFixed(0)}px;height:2px;background:var(--pd-text);border-radius:calc(2 * var(--pd-ru))`);
    h(col, "span", "font-size:10px;color:var(--pd-muted)", d.label);
  });
  const legend = h(body, "div", "display:flex;gap:14px;font-size:10.5px;color:var(--pd-muted);margin-top:12px");
  const a = h(legend, "span");
  h(a, "i", "display:inline-block;width:10px;height:10px;border-radius:calc(2 * var(--pd-ru));background:var(--pd-accent);vertical-align:middle;margin-right:5px");
  a.appendText(vt("Đạt"));
  const b = h(legend, "span");
  h(b, "i", "display:inline-block;width:12px;height:2px;background:var(--pd-text);vertical-align:middle;margin-right:6px");
  b.appendText(vt("Mục tiêu {target}p", { target: m.target }));
}
export const workoutWidget: WidgetDef = {
  type: "life-workout",
  title: vt("Tập luyện tuần này"),
  icon: "dumbbell",
  desc: vt("Phút tập mỗi ngày + vạch mục tiêu"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-workout"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "target", label: vt("Mục tiêu phút/ngày"), type: "number", placeholder: "30" },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-workout", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Tập luyện tuần này")), icon: "dumbbell", type: vt("Tập luyện"), sub: vt("Phút tập mỗi ngày + vạch mục tiêu"), cls: "pdw-lp-workout" });
    return bindItems(body, "life-workout", c, ctx, () => paintWorkout(body, M.SAMPLE_WORKOUT), (items, today) =>
      paintWorkout(body, M.workoutModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "workout"), target: Math.max(1, num(c.target, 30)) }))
    );
  },
};

/* ---------- 3b. Tập trung (wFocus) ---------- */
function paintFocus(body: HTMLElement, m: M.FocusModel): void {
  const R = 48;
  const C = 2 * Math.PI * R;
  const wrap = h(body, "div", "display:flex;align-items:center;gap:18px");
  const svg = wrap.createSvg("svg", { attr: { viewBox: "0 0 128 128" } });
  svg.addClass("pd-u-svg-118", "pd-u-noflex");
  svg.createSvg("circle", { attr: { cx: 64, cy: 64, r: R, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 12 } });
  const ratio = Math.min(1, m.done / Math.max(1, m.goal));
  if (ratio > 0) {
    const len = ratio * C;
    svg.createSvg("circle", { attr: { cx: 64, cy: 64, r: R, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 12, "stroke-linecap": "round", "stroke-dasharray": `${len.toFixed(1)} ${(C - len).toFixed(1)}`, transform: "rotate(-90 64 64)" } });
  }
  svg.createSvg("text", { attr: { x: 64, y: 60, "text-anchor": "middle", "font-size": 24, "font-weight": 800, "font-family": "var(--font-mono)", fill: "var(--pd-text)" } }).setText(M.fmtFocus(m.minutes));
  svg.createSvg("text", { attr: { x: 64, y: 78, "text-anchor": "middle", "font-size": 9, fill: "var(--pd-muted)" } }).setText(vt("tập trung"));
  const info = h(wrap, "div", "flex:1");
  h(info, "div", "font-size:11px;color:var(--pd-muted);margin-bottom:9px", vt("{done}/{goal} phiên Pomodoro", { done: m.done, goal: m.goal }));
  const dots = h(info, "div", "display:flex;flex-wrap:wrap;gap:8px");
  for (let i = 0; i < m.goal; i++) h(dots, "div", `width:14px;height:14px;border-radius:99px;background:${i < m.done ? "var(--pd-accent)" : "var(--pd-hair)"}`);
  const left = Math.max(0, m.goal - m.done);
  const foot = h(info, "div", "font-size:11px;color:var(--pd-muted);margin-top:14px");
  if (left > 0) {
    foot.appendText(vt("Còn "));
    h(foot, "b", "color:var(--pd-text)", vt("{left} phiên", { left }));
    foot.appendText(vt(" để đạt mục tiêu ngày"));
  } else {
    foot.appendText(vt("Đã đạt mục tiêu ngày"));
  }
}
export const focusWidget: WidgetDef = {
  type: "life-focus",
  title: vt("Tập trung hôm nay"),
  icon: "clock",
  desc: vt("Vòng thời gian tập trung + phiên hoàn thành (property phút + số phiên mỗi ngày)"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-focus"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "goal", label: vt("Mục tiêu phiên/ngày"), type: "number", placeholder: "8" },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-focus", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Tập trung hôm nay")), icon: "clock", type: vt("Tập trung"), sub: vt("Vòng thời gian tập trung + phiên hoàn thành"), cls: "pdw-lp-focus" });
    const goal = Math.min(16, Math.max(1, Math.round(num(c.goal, 8))));
    return bindItems(body, "life-focus", c, ctx, () => paintFocus(body, M.SAMPLE_FOCUS), (items, today) =>
      paintFocus(body, M.focusModel(items, today, { dateProp: dp(c), minutesProp: str(c.minutesProp, "focus"), sessionsProp: str(c.sessionsProp, "pomodoros"), goal }))
    );
  },
};

/* ---------- 4. Habit grid ---------- */
// Ô tích tối đa 36px: trước đây 1fr + aspect-ratio:1 → widget rộng thì ô phình theo bề rộng (226px ở 8 cột).
function paintHabits(body: HTMLElement, m: M.HabitGridModel): void {
  const head = h(body, "div", "display:grid;grid-template-columns:minmax(96px,1fr) repeat(7,minmax(0,36px));gap:6px;margin-bottom:8px");
  head.createSpan();
  [0, 1, 2, 3, 4, 5, 6].map(weekdayShort).forEach((d) => h(head, "span", "text-align:center;font-size:9px;color:var(--pd-faint);font-family:var(--font-mono)", d));
  m.rows.forEach((r) => {
    const row = h(body, "div", "display:grid;grid-template-columns:minmax(96px,1fr) repeat(7,minmax(0,36px));gap:6px;align-items:center;margin-bottom:7px");
    h(row, "span", "font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", r.label);
    r.done.forEach((v) => h(row, "div", `aspect-ratio:1;border-radius:calc(6 * var(--pd-ru));display:grid;place-items:center;background:${v ? "var(--pd-accent)" : "var(--pd-hair)"};color:var(--text-on-accent);font-size:11px`, v ? "✓" : ""));
  });
}
export const habitGridWidget: WidgetDef = {
  type: "life-habit-grid",
  title: vt("Bảng theo dõi thói quen"),
  icon: "check-circle",
  desc: vt("Tích hoàn thành theo ngày cho mỗi thói quen (property true/số > 0 mỗi ngày)"),
  defaultSize: { w: 8, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-habit-grid"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-habit-grid", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Bảng theo dõi thói quen")), icon: "check-circle", type: vt("Thói quen"), sub: vt("Tích hoàn thành theo ngày cho mỗi thói quen"), cls: "pdw-lp-habits" });
    return bindItems(body, "life-habit-grid", c, ctx, () => paintHabits(body, M.SAMPLE_HABITS), (items, today) => {
      const habits = M.parsePropLabels(c.habits);
      if (!habits.length) return empty(body, vt("Khai báo thói quen trong Sửa widget (vd meditate:Thiền)"));
      paintHabits(body, M.habitGridModel(items, today, { dateProp: dp(c), habits }));
    });
  },
};

/* ---------- 5. Streak ---------- */
function paintStreak(body: HTMLElement, m: M.StreakModel): void {
  const top = h(body, "div", "display:flex;align-items:center;gap:16px;margin-bottom:14px");
  const badge = h(top, "div", "width:64px;height:64px;border-radius:99px;display:grid;place-items:center;background:color-mix(in srgb,var(--pd-accent) 18%,transparent);flex:0 0 auto");
  icon(badge, "flame");
  const info = h(top, "div");
  const line = h(info, "div", "display:flex;align-items:baseline;gap:6px");
  mono(h(line, "span", "font-size:34px;font-weight:800", String(m.current)));
  h(line, "span", "font-size:13px;color:var(--pd-muted)", vt("ngày liên tục"));
  const rec = h(info, "div", "font-size:11px;color:var(--pd-muted);margin-top:2px");
  rec.appendText(vt("Kỷ lục: "));
  mono(h(rec, "b", "color:var(--pd-text)", vt("{record} ngày", { record: m.record })));
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(14,1fr);gap:5px");
  m.last28.forEach((on, i) => h(grid, "div", `aspect-ratio:1;border-radius:calc(5 * var(--pd-ru));background:${on ? `color-mix(in srgb,var(--pd-accent) ${40 + Math.min(i * 2, 55)}%,var(--pd-hair))` : "var(--pd-hair)"}`));
}
export const streakWidget: WidgetDef = {
  type: "life-streak",
  title: vt("Chuỗi ngày duy trì"),
  icon: "flame",
  desc: vt("Số ngày liên tục + lịch sử gần đây của 1 thói quen"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-streak"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-streak", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Chuỗi ngày duy trì")), icon: "flame", type: vt("Chuỗi ngày"), sub: vt("Số ngày liên tục + lịch sử gần đây"), cls: "pdw-lp-streak" });
    return bindItems(body, "life-streak", c, ctx, () => paintStreak(body, M.SAMPLE_STREAK), (items, today) => {
      const prop = str(c.valueProp, "");
      if (!prop) return empty(body, vt("Chọn property thói quen trong Sửa widget"));
      paintStreak(body, M.streakModel(items, today, { dateProp: dp(c), prop }));
    });
  },
};

/* ---------- 6. Heatmap (lịch duy trì) ---------- */
const heatScale = (v: number) => (v < 0.2 ? "var(--pd-hair)" : `color-mix(in srgb,var(--pd-accent) ${Math.round(v * 100)}%,var(--pd-hair))`);
function paintHeat(box: HTMLElement, m: M.HeatModel, cell: number, showLegend: boolean, showMonths: boolean): void {
  box.empty();
  const { gap, labelW } = M.HEAT;
  const monthH = showMonths ? M.HEAT.monthH : 0;
  const step = cell + gap;
  const svg = box.createSvg("svg", { attr: { width: labelW + m.weeks.length * step, height: monthH + 7 * step } });
  svg.addClass("pd-u-block-center");
  const text = (x: number, y: number, t: string, anchor = "start") =>
    svg.createSvg("text", { attr: { x, y, "text-anchor": anchor, "font-size": 10, fill: "var(--pd-faint)", "font-family": "var(--font-mono)" } }).setText(t);
  if (showMonths) m.months.forEach((mo) => text(labelW + mo.week * step, monthH - 5, mo.label));
  ["", weekdayShort(0), "", weekdayShort(2), "", weekdayShort(4), ""].forEach((l, i) => l && text(labelW - 6, monthH + i * step + cell / 2 + 3.5, l, "end"));
  m.weeks.forEach((col, w) =>
    col.forEach((v, d) => {
      if (v === null) return;
      svg.createSvg("rect", { attr: { x: labelW + w * step, y: monthH + d * step, width: cell, height: cell, fill: heatScale(v), style: "rx:calc(1.5 * var(--pd-ru))" } });
    })
  );
  if (!showLegend) return;
  const legend = h(box, "div", "display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--pd-muted);margin-top:8px;justify-content:flex-end");
  legend.appendText(vt("Ít "));
  [0.1, 0.35, 0.6, 0.85, 1].forEach((v) => h(legend, "i", `width:11px;height:11px;border-radius:calc(1.5 * var(--pd-ru));background:${heatScale(v)}`));
  legend.appendText(vt(" Nhiều"));
}
/** Mẫu có số tuần bất kỳ: lặp lại dữ liệu mẫu 17 tuần. */
function sampleHeat(weeks: number): M.HeatModel {
  const src = M.SAMPLE_HEAT;
  const n = src.weeks.length;
  const cols = Array.from({ length: weeks }, (_, i) => src.weeks[(((i - weeks) % n) + n) % n]); // tuần cuối = tuần mẫu cuối
  return { ...src, weeks: cols, months: src.months.filter((mo) => mo.week < weeks) };
}
export const heatCalendarWidget: WidgetDef = {
  type: "life-heatmap",
  title: vt("Lịch duy trì"),
  icon: "calendar",
  desc: vt("Mật độ hoàn thành theo ngày kiểu lịch (1 property, hoặc đếm số bản ghi mỗi ngày). Ô tự lấp kín widget."),
  defaultSize: { w: 8, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-heatmap"].cap,
  fields: [
    { key: "weeks", label: vt("Số tuần (trống = tự lấp bề ngang)"), type: "number", placeholder: vt("tự động") },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-heatmap", inst.config);
    const fixed = c.weeks ? Math.min(53, Math.max(4, Math.round(num(c.weeks, 17)))) : null;
    const body = lifeCard(el, { title: fixed ? vt("Lịch duy trì {fixed} tuần", { fixed }) : vt("Lịch duy trì"), icon: "calendar", type: "Contribution heatmap", sub: vt("Mật độ hoàn thành theo ngày kiểu lịch"), cls: "pdw-lp-heat" });
    body.addClass("pd-u-grow");
    const box = h(body, "div", "flex:1;min-height:0;overflow:hidden");
    let model: (weeks: number) => M.HeatModel = sampleHeat;
    // Chiều cao còn lại = đáy vùng nội dung của thẻ − đỉnh khung vẽ (khung không tự bị thẻ giới hạn chiều cao).
    const card = el.closest<HTMLElement>(".pd-widget-body") ?? el;
    const draw = () => {
      if (!box.isConnected || !box.clientWidth) return;
      const padB = parseFloat(getComputedStyle(card).paddingBottom) || 0;
      const availH = card.getBoundingClientRect().bottom - padB - box.getBoundingClientRect().top;
      const fit = M.heatFit(box.clientWidth, Math.max(0, availH), fixed);
      paintHeat(box, model(fit.weeks), fit.cell, fit.legend, fit.months);
    };
    // Theo dõi cả thẻ lẫn khung: lần vẽ đầu có thể chạy trước khi lưới đặt chiều cao cuối.
    const ro = new ResizeObserver(() => draw());
    ro.observe(card);
    ro.observe(box);
    window.requestAnimationFrame(draw);
    const stop = bindItems(body, "life-heatmap", c, ctx, () => draw(), (items, today) => {
      model = (weeks) => M.heatModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, ""), weeks });
      body.appendChild(box); // bindItems đã empty() thân thẻ
      draw();
    });
    return () => { ro.disconnect(); stop?.(); };
  },
};

/* ---------- 7. Tâm trạng tuần ---------- */
const MOOD_EMOJI = ["😞", "😔", "😐", "🙂", "😄"];
const MOOD_BAR = ["var(--pd-t5)", "var(--pd-t4)", "var(--pd-t3)", "var(--pd-t2)", "var(--pd-t1)"];
function paintMoodWeek(body: HTMLElement, m: M.MoodWeekModel): void {
  const H = 96;
  const top = h(body, "div", "display:flex;align-items:baseline;gap:8px;margin-bottom:14px");
  mono(h(top, "span", "font-size:20px;font-weight:800", m.average === null ? "–" : String(m.average)));
  h(top, "span", "font-size:11px;color:var(--pd-muted)", vt("điểm tâm trạng TB"));
  const cols = h(body, "div", `display:flex;gap:6px;align-items:flex-end;height:${H + 40}px`);
  m.days.forEach((d) => {
    const col = h(cols, "div", "flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;justify-content:flex-end");
    if (d.level !== null) {
      h(col, "div", "font-size:18px", MOOD_EMOJI[d.level]);
      h(col, "div", `width:60%;height:${(((d.level + 1) / 5) * H).toFixed(0)}px;background:${MOOD_BAR[d.level]};border-radius:calc(4 * var(--pd-ru));min-height:8px`);
    } else {
      h(col, "div", "width:60%;height:8px;background:var(--pd-hair);border-radius:calc(4 * var(--pd-ru));min-height:8px");
    }
    h(col, "span", "font-size:9.5px;color:var(--pd-muted);font-family:var(--font-mono)", d.label);
  });
}
const moodFields = (): WidgetField[] => [
  { key: "scale", label: vt("Thang điểm"), type: "select", options: ["5", "10"] },
  ...lifeSourceFields(),
];
export const moodWeekWidget: WidgetDef = {
  type: "life-mood-week",
  title: vt("Tâm trạng trong tuần"),
  icon: "smile",
  desc: vt("Điểm cảm xúc mỗi ngày qua biểu tượng"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-mood-week"].cap,
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, ...moodFields()],
  render(el, inst, ctx) {
    const c = lifeConfig("life-mood-week", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Tâm trạng trong tuần")), icon: "smile", type: vt("Cảm xúc"), sub: vt("Điểm cảm xúc mỗi ngày qua biểu tượng"), cls: "pdw-lp-moodweek" });
    return bindItems(body, "life-mood-week", c, ctx, () => paintMoodWeek(body, M.SAMPLE_MOOD_WEEK), (items, today) =>
      paintMoodWeek(body, M.moodWeekModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "mood"), scale: num(c.scale, 5) }))
    );
  },
};

/* ---------- 8. Tâm trạng tháng ---------- */
const MOOD_CELL = ["var(--pd-t5)", "var(--pd-t4)", "var(--pd-t3)", "var(--pd-t2)", "var(--pd-t1)"];
function paintMoodMonth(body: HTMLElement, m: M.MoodMonthModel): void {
  const head = h(body, "div", "display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin-bottom:6px");
  [0, 1, 2, 3, 4, 5, 6].map(weekdayShort).forEach((d) => h(head, "span", "text-align:center;font-size:8.5px;color:var(--pd-faint);font-family:var(--font-mono)", d));
  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(7,1fr);gap:5px");
  const cells = Math.ceil((m.offset + m.days.length) / 7) * 7;
  for (let i = 0; i < cells; i++) {
    const day = i - m.offset;
    if (day < 0 || day >= m.days.length) {
      h(grid, "div", "aspect-ratio:1");
      continue;
    }
    const lv = m.days[day];
    h(grid, "div", `aspect-ratio:1;border-radius:calc(5 * var(--pd-ru));background:${lv === null ? "var(--pd-hair)" : MOOD_CELL[lv]};opacity:.85;display:grid;place-items:center;font-size:8px;color:${lv === null ? "var(--pd-faint)" : "rgba(255,255,255,.7)"};font-family:var(--font-mono)`, String(day + 1));
  }
  const legend = h(body, "div", "display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--pd-muted);margin-top:12px;justify-content:flex-end");
  legend.appendText(vt("Tệ "));
  MOOD_CELL.forEach((col) => h(legend, "i", `width:11px;height:11px;border-radius:calc(3 * var(--pd-ru));background:${col}`));
  legend.appendText(vt(" Tuyệt"));
}
export const moodMonthWidget: WidgetDef = {
  type: "life-mood-month",
  title: vt("Tâm trạng cả tháng"),
  icon: "smile",
  desc: vt("Màu ô thể hiện cảm xúc từng ngày"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-mood-month"].cap,
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, ...moodFields()],
  render(el, inst, ctx) {
    const c = lifeConfig("life-mood-month", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Tâm trạng cả tháng")), icon: "smile", type: vt("Lịch cảm xúc"), sub: vt("Màu ô thể hiện cảm xúc từng ngày"), cls: "pdw-lp-moodmonth" });
    return bindItems(body, "life-mood-month", c, ctx, () => paintMoodMonth(body, M.SAMPLE_MOOD_MONTH), (items, today) =>
      paintMoodMonth(body, M.moodMonthModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "mood"), scale: num(c.scale, 5) }))
    );
  },
};

/* ---------- 9. Dòng tiền ---------- */
function paintCashflow(body: HTMLElement, m: M.CashflowModel): void {
  const last = m.months[m.months.length - 1] ?? { income: 0, expense: 0 };
  const top = h(body, "div", "display:flex;gap:20px;margin-bottom:10px");
  const stat = (label: string, value: number, color: string) => {
    const box = h(top, "div");
    h(box, "div", "font-size:10.5px;color:var(--pd-muted)", label);
    mono(h(box, "b", `font-size:17px${color ? `;color:${color}` : ""}`, M.fmtVnd(value)));
  };
  stat(vt("Thu tháng này"), last.income, "var(--pd-t1)");
  stat(vt("Chi tháng này"), last.expense, "var(--pd-t3)");
  stat(vt("Dư"), last.income - last.expense, "");
  const W = 300;
  const H = 150;
  const pB = 22;
  const pT = 10;
  const pL = 8;
  const pR = 8;
  const mx = Math.max(1, ...m.months.flatMap((x) => [x.income, x.expense])) * (24 / 21);
  const gw = (W - pL - pR) / Math.max(1, m.months.length);
  const bw = gw * 0.3;
  const svg = body.createSvg("svg", { attr: { viewBox: `0 0 ${W} ${H}` } });
  svg.addClass("pd-u-svg-fluid");
  m.months.forEach((mo, i) => {
    const cx = pL + (i + 0.5) * gw;
    const bar = (v: number, dx: number, col: string) => {
      const bh = (v / mx) * (H - pB - pT);
      svg.createSvg("rect", { attr: { x: (cx + dx).toFixed(1), y: (H - pB - bh).toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), style: "rx:calc(2.5 * var(--pd-ru))", fill: col } });
    };
    bar(mo.income, -bw - 1.5, "var(--pd-t1)");
    bar(mo.expense, 1.5, "var(--pd-t3)");
    svg.createSvg("text", { attr: { x: cx.toFixed(1), y: H - 8, "text-anchor": "middle", "font-size": 9, fill: "var(--pd-muted)", "font-family": "var(--font-mono)" } }).setText(mo.label);
  });
  const legend = h(body, "div", "display:flex;gap:14px;font-size:10.5px;color:var(--pd-muted);margin-top:2px");
  [[vt("Thu nhập"), "var(--pd-t1)"], [vt("Chi tiêu"), "var(--pd-t3)"]].forEach(([label, col]) => {
    const s = h(legend, "span");
    h(s, "i", `display:inline-block;width:9px;height:9px;border-radius:calc(2 * var(--pd-ru));background:${col};margin-right:4px`);
    s.appendText(label);
  });
}
export const cashflowWidget: WidgetDef = {
  type: "life-cashflow",
  title: vt("Dòng tiền"),
  icon: "dollar-sign",
  desc: vt("So sánh thu nhập và chi tiêu theo tháng (bản ghi giao dịch có số tiền + ngày)"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-cashflow"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "incomeValues", label: vt("Giá trị nghĩa là thu (phân cách phẩy)"), type: "text", placeholder: vt("thu, income") },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-cashflow", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Dòng tiền")), icon: "dollar-sign", type: vt("Dòng tiền"), sub: vt("So sánh thu nhập và chi tiêu theo tháng"), cls: "pdw-lp-cashflow" });
    return bindItems(body, "life-cashflow", c, ctx, () => paintCashflow(body, M.SAMPLE_CASHFLOW), (items, today) => {
      const incomeValues = list(c.incomeValues);
      paintCashflow(body, M.cashflowModel(items, today, {
        dateProp: dp(c),
        amountProp: str(c.amountProp, "amount"),
        typeProp: str(c.typeProp, "type"),
        incomeValues: incomeValues.length ? incomeValues : ["thu", "income"], // i18n-ignore: giá trị khớp dữ liệu
      }));
    });
  },
};

/* ---------- 10. Học ngoại ngữ ---------- */
const FLAME_PATH = "M13.4 2.3c.3 2.4-.9 3.9-2.1 5.3-1.3 1.5-2.6 3-2.6 5.6 0 .9.2 1.7.6 2.4-1-.4-1.8-1.2-2.2-2.3-.5 1-.8 2-.8 3.1a5.7 5.7 0 0 0 11.4 0c0-2.9-1.6-4.6-3-6.3-1.3-1.5-2.4-3-1.3-5.4-.6.2-1.1.6-1.5 1.1.2-1.2 0-2.4-.9-3.5-.3.9-.6 1.4-1.1 2 .2-1.4-.1-2.5-1-3.6z";
function paintLang(body: HTMLElement, m: M.LangModel, levelName: string): void {
  const top = h(body, "div", "display:flex;align-items:center;gap:16px;margin-bottom:16px");
  const xp = h(top, "div", "display:flex;align-items:baseline;gap:6px");
  mono(h(xp, "span", "font-size:30px;font-weight:800", M.fmtThousands(m.xp)));
  h(xp, "span", "font-size:12px;color:var(--pd-muted)", "XP");
  const right = h(top, "div", "margin-left:auto;text-align:right");
  mono(h(right, "div", "font-size:16px;font-weight:800;color:var(--pd-accent)", vt("{streak} ngày", { streak: m.streak })));
  h(right, "div", "font-size:10.5px;color:var(--pd-muted)", vt("chuỗi học"));
  const dots = h(body, "div", "display:flex;gap:6px;margin-bottom:14px");
  m.week.forEach((v, i) => {
    const col = h(dots, "div", "flex:1;display:flex;flex-direction:column;align-items:center;gap:5px");
    const dot = h(col, "div", `width:28px;height:28px;border-radius:99px;display:grid;place-items:center;background:${v ? "color-mix(in srgb,var(--pd-accent) 20%,transparent)" : "var(--pd-hair)"};color:${v ? "var(--pd-accent)" : "var(--pd-faint)"};font-size:14px`);
    if (v) {
      const svg = dot.createSvg("svg", { attr: { viewBox: "0 0 24 24", width: 15, height: 15, fill: "currentColor", stroke: "none" } });
      svg.createSvg("path", { attr: { d: FLAME_PATH } });
    } else {
      dot.setText("·");
    }
    h(col, "span", "font-size:9px;color:var(--pd-faint);font-family:var(--font-mono)", weekdayShort(i));
  });
  const lv = h(body, "div");
  const row = h(lv, "div", "display:flex;justify-content:space-between;font-size:11px;margin-bottom:5px");
  h(row, "span", "color:var(--pd-muted)", vt("Cấp {level}{v1}", { level: m.level, v1: levelName ? ` · ${levelName}` : "" }));
  mono(h(row, "b", "color:var(--pd-muted)", `${m.levelXp}/${m.xpPerLevel}`));
  const bar = h(lv, "div", "height:8px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
  h(bar, "div", `height:100%;width:${Math.round((m.levelXp / m.xpPerLevel) * 100)}%;background:var(--pd-accent);border-radius:99px`);
}
export const langStreakWidget: WidgetDef = {
  type: "life-lang-streak",
  title: vt("Học ngoại ngữ"),
  icon: "languages",
  desc: vt("Điểm XP, chuỗi ngày và cấp độ (property XP mỗi ngày)"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-lang-streak"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "xpPerLevel", label: vt("XP mỗi cấp"), type: "number", placeholder: "1000" },
    { key: "levelName", label: vt("Tên trình độ hiện tại"), type: "text", placeholder: vt("Trung cấp") },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-lang-streak", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Học ngoại ngữ")), icon: "languages", type: vt("Ngoại ngữ"), sub: vt("Điểm XP, chuỗi ngày và cấp độ"), cls: "pdw-lp-lang" });
    return bindItems(body, "life-lang-streak", c, ctx, () => paintLang(body, M.SAMPLE_LANG, vt("Trung cấp")), (items, today) =>
      paintLang(body, M.langModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "xp"), xpPerLevel: Math.max(1, num(c.xpPerLevel, 1000)) }), str(c.levelName, ""))
    );
  },
};

/* ---------- 11. Screen time ---------- */
const SCREEN_COLORS = ["var(--pd-t1)", "var(--pd-t2)", "var(--pd-t3)", "var(--pd-t4)", "var(--pd-t5)"];
const fmtHm = (min: number, space: boolean) => {
  const hh = Math.floor(min / 60);
  const mm = min % 60;
  return space ? `${hh}g ${mm}p` : `${hh}g${mm > 0 ? mm + "p" : ""}`;
};
function paintScreen(body: HTMLElement, m: M.ScreenModel): void {
  const total = m.rows.reduce((a, r) => a + r.minutes, 0);
  const mx = Math.max(1, ...m.rows.map((r) => r.minutes));
  const top = h(body, "div", "display:flex;align-items:baseline;gap:8px;margin-bottom:14px");
  mono(h(top, "span", "font-size:24px;font-weight:800", fmtHm(total, true)));
  h(top, "span", "font-size:11px;color:var(--pd-muted)", vt("/ ngày"));
  if (m.delta !== null) deltaChip(top, `${m.delta > 0 ? "+" : ""}${m.delta}%`, m.delta > 0 ? "up" : "down");
  m.rows.forEach((r, i) => {
    const row = h(body, "div", "display:flex;align-items:center;gap:10px;margin-bottom:10px");
    h(row, "span", "width:96px;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", r.label);
    const track = h(row, "span", "flex:1;height:10px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
    h(track, "span", `display:block;height:100%;width:${((r.minutes / mx) * 100).toFixed(0)}%;background:${SCREEN_COLORS[i % SCREEN_COLORS.length]};border-radius:99px`);
    mono(h(row, "b", "width:52px;text-align:right;font-size:11px", fmtHm(r.minutes, false)));
  });
}
export const screenTimeWidget: WidgetDef = {
  type: "life-screen-time",
  title: vt("Thời gian dùng thiết bị"),
  icon: "smartphone",
  desc: vt("Phân bổ thời gian theo nhóm ứng dụng (property phút mỗi nhóm mỗi ngày)"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-screen-time"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...lifeSourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-screen-time", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Thời gian dùng thiết bị")), icon: "smartphone", type: vt("Thời gian màn hình"), sub: vt("Phân bổ thời gian theo nhóm ứng dụng"), cls: "pdw-lp-screen" });
    return bindItems(body, "life-screen-time", c, ctx, () => paintScreen(body, M.SAMPLE_SCREEN), (items, today) => {
      const categories = M.parsePropLabels(c.categories);
      if (!categories.length) return empty(body, vt("Khai báo nhóm trong Sửa widget (vd screen_social:Mạng xã hội)"));
      paintScreen(body, M.screenModel(items, today, { dateProp: dp(c), categories }));
    });
  },
};

export const lifeTrackerPackWidgets: WidgetDef[] = [
  sleepStagesWidget,
  waterWidget,
  workoutWidget,
  focusWidget,
  habitGridWidget,
  streakWidget,
  heatCalendarWidget,
  moodWeekWidget,
  moodMonthWidget,
  cashflowWidget,
  langStreakWidget,
  screenTimeWidget,
];
