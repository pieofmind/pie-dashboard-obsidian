import { App, TFile } from "obsidian";
import { LIFE_DATA, lifeConfig } from "../data/life-data-spec";
import { animPaused } from "../prefs";
import type { WidgetDef, WidgetField } from "../registry";
import { deriveSourceTag, SOURCE_FIELD, hasBinding } from "../registry";
import type { CollectionItem } from "../data/source-types";
import { goalRowsFromItems } from "../data/goal-radar-map";
import { toLocalYmd, offsetLocalYmd } from "../data/local-date";
import { hueRole } from "./chart-models";
import { chip, h, icon, lifeCard, mono, str } from "./life-kit";
import { str as toText } from "../data/json-read";
import { loadBound } from "./bound-rows";
import { vt, weekdayShort } from "../i18n";

const INSET = "var(--pd-card-2)";

/** Resolve ảnh vault (giống pattern resolveVaultImage trong registry.ts) — dùng riêng cho tile-row. */
function resolveVaultImage(app: App, src: string): string {
  const clean = src.replace(/^\[\[|\]\]$/g, "").trim();
  const linked = app.metadataCache.getFirstLinkpathDest(clean, "");
  if (linked) return app.vault.getResourcePath(linked);
  const byPath = app.vault.getAbstractFileByPath(clean);
  if (byPath instanceof TFile) return app.vault.getResourcePath(byPath);
  return src;
}

function isUrl(src: string): boolean {
  return /^https?:\/\//.test(src);
}

/* ============================================================
   E5 — Student pack (3 widget nâng cấp template Student Life OS)
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Student
   Life OS.html — Goal Tracker box (sidebar), Reminder / Events
   (tr-row), Academic-Calendar (7 cột ngày). Widget tự chứa,
   không phụ thuộc chart-pack/time-pack (đúng convention từng
   file pack độc lập).
   ============================================================ */

/** Field set chung khi widget có thể bind 1 nguồn vault (y hệt chart-pack). */
function sourceFields(): WidgetField[] {
  return [
    SOURCE_FIELD,
  ];
}

function safeJsonArray(input: string): unknown[] {
  try {
    const parsed = JSON.parse(input) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const sampleDateStr = offsetLocalYmd;

/* ---------- goal-tracker ---------- */

interface GoalRow {
  label: string;
  percent: number;
  /** Có cả hai → hiện "đạt/đích" như prototype (14/24); thiếu → hiện "%". */
  value?: number;
  target?: number;
}

/** Mẫu wGoals của prototype (hiện khi CHƯA cấu hình goalsJson lẫn nguồn). */
const DEFAULT_GOALS: GoalRow[] = [
  { label: vt("Đọc 24 cuốn sách"), value: 14, target: 24 },
  { label: vt("Chạy 500 km"), value: 342, target: 500 },
  { label: vt("Tiết kiệm 100tr"), value: 68, target: 100 },
  { label: vt("Học xong 6 khóa"), value: 3, target: 6 },
].map((g) => ({ ...g, percent: Math.min(g.value / g.target, 1) * 100 }));

/** % thời gian đã qua của năm hiện tại (dòng "Đã qua 63% thời gian của năm" của prototype — tính thật). */
function yearElapsedPercent(now = new Date()): number {
  const start = new Date(now.getFullYear(), 0, 1).getTime();
  const end = new Date(now.getFullYear() + 1, 0, 1).getTime();
  return Math.round(((now.getTime() - start) / (end - start)) * 100);
}

function parseGoals(input: unknown): GoalRow[] {
  const raw = Array.isArray(input) ? input : typeof input === "string" && input.trim() ? safeJsonArray(input) : [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({ label: toText(r.label), percent: Math.max(0, Math.min(100, Number(r.percent) || 0)) }))
    .filter((r) => r.label);
}

/** E5.1 — Goal Tracker: port y hệt wGoals (Widget Gallery Personal Life) — hàng nhãn + đạt/đích + thanh 9px. */
export const goalTrackerWidget: WidgetDef = {
  type: "goal-tracker",
  title: "Goal Tracker",
  icon: "target",
  desc: vt("Tiến độ mục tiêu theo mốc (vd. quý) — nhãn + % + progress bar"),
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["goal-tracker"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: vt("Mục tiêu năm 2026") },
    {
      key: "goalsJson",
      label: vt("Các mục tiêu"),
      type: "percent-items",
      itemFields: [
        { key: "label", label: vt("Nhãn"), type: "text" },
        { key: "percent", label: vt("Phần trăm"), type: "percent" },
      ],
    },
    // #48 — property giá trị % nằm ở Ô dữ liệu (Chỉ số).
    { key: "yearLine", label: vt("Hiện dòng \"Đã qua …% thời gian của năm\""), type: "toggle" },
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("goal-tracker", inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Mục tiêu năm {v0}", { v0: new Date().getFullYear() })),
      icon: "target",
      type: c.yearLine === false || c.yearLine === "false" ? "Goals" : "Yearly goals",
      sub: c.title ? "" : vt("Tiến độ các mục tiêu lớn trong năm"),
      cls: "pdw-lp-goals",
    });

    const paint = (rows: GoalRow[]) => {
      body.empty();
      // Mục tiêu không theo năm (khoá học, dự án) thì dòng này sai nghĩa → tắt bằng `yearLine: false`.
      if (c.yearLine !== false && c.yearLine !== "false") {
        const elapsed = h(body, "div", "font-size:11px;color:var(--pd-muted);margin-bottom:14px");
        elapsed.appendText(vt("Đã qua "));
        h(elapsed, "b", "color:var(--pd-text)", `${yearElapsedPercent()}%`);
        elapsed.appendText(vt(" thời gian của năm"));
      }
      rows.slice(0, 6).forEach((g, i) => {
        const row = h(body, "div", "margin-bottom:14px");
        const top = h(row, "div", "display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px");
        h(top, "span", "font-weight:500", g.label);
        const progress = g.value !== undefined && g.target !== undefined ? `${g.value}/${g.target}` : `${Math.round(g.percent)}%`;
        mono(h(top, "b", "color:var(--pd-muted)", progress));
        const track = h(row, "div", "height:9px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
        h(track, "div", `height:100%;width:${Math.max(0, Math.min(100, g.percent)).toFixed(0)}%;background:var(--pd-accent);border-radius:99px`);
      });
    };

    // S23.1 (AC3) — 3 nhánh, ĐÚNG thứ tự reminder-events: JSON tĩnh thắng trước (back-compat) →
    // chưa cấu hình nguồn → DEFAULT → mới tới bind (đảo thứ tự là widget cũ có goalsJson bị nguồn
    // ghi đè, vỡ dashboard đang chạy).
    const configured = parseGoals(c.goalsJson);
    if (configured.length) {
      paint(configured);
      return;
    }
    if (!ctx.data || !hasBinding(c)) {
      paint(DEFAULT_GOALS);
      return;
    }
    const valueProp = toText(c.valueProp || "").trim() || "progress";
    return loadBound(body, "goal-tracker", c, ctx, (items) => {
      // S23.1 (AC6, AD-12 R14): item thiếu valueProp → goalRowsFromItems() đã bỏ qua, không vẽ 0%.
      const rows = goalRowsFromItems(items, valueProp);
      // Đã gắn nguồn mà chưa có mục tiêu nào có valueProp → trạng thái trống (không vẽ số mẫu giả).
      if (!rows.length) {
        body.empty();
        h(body, "div", "font-size:12px;color:var(--pd-muted);padding:18px 0;text-align:center", vt("Chưa có mục tiêu nào có property \"{valueProp}\"", { valueProp }));
        return;
      }
      paint(rows);
    });
  },
};

/* ---------- reminder-events ---------- */

interface EventRow {
  text: string;
  date?: string;
}

const DEFAULT_EVENTS: EventRow[] = [
  { text: vt("Nộp bài OOP"), date: sampleDateStr(2) },
  { text: "Meetup with friends", date: sampleDateStr(11) },
  { text: "Night out with friends", date: sampleDateStr(15) },
  { text: "Joy's birthday", date: sampleDateStr(16) },
];

function parseEvents(input: unknown): EventRow[] {
  const raw = Array.isArray(input) ? input : typeof input === "string" && input.trim() ? safeJsonArray(input) : [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({ text: toText(r.text).trim(), date: r.date ? toText(r.date) : undefined }))
    .filter((r) => r.text);
}

/** E5.2 — Reminder / Events: JSON tĩnh eventsJson HOẶC bind collection (title+date), dòng phân cách dotted. */
export const reminderEventsWidget: WidgetDef = {
  type: "reminder-events",
  // #48 — vẽ từng bản ghi của Entity đã Bind: nhóm Bản ghi của bộ đổi (như life-bills).
  switchGroup: "records",
  title: "Reminder / Events",
  icon: "bell",
  desc: vt("Danh sách nhắc việc / sự kiện — nhập tay hoặc bind 1 nguồn vault"),
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: "Reminder / Events" },
    {
      key: "eventsJson",
      label: vt("Danh sách nhắc việc / sự kiện"),
      type: "date-items",
      itemFields: [
        { key: "text", label: vt("Nội dung"), type: "text" },
        { key: "date", label: vt("Ngày"), type: "date" },
      ],
    },
    { key: "dateProp", label: vt("Property ngày (khi bind collection)"), type: "property-suggest", placeholder: "date" },
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    // Thiết kế wReminder (gallery Workspace): card + ô thêm mới + chuông màu theo độ gấp + chip số ngày.
    const body = lifeCard(el, { title: toText(c.title || "Reminder / Events"), icon: "bell", type: vt("Nhắc việc"), sub: vt("Nhắc việc + sự kiện sắp tới, gần nhất lên đầu"), cls: "pdw-reminder" });
    const list = h(body, "div");

    const paint = (rows: EventRow[]) => {
      list.empty();
      if (!rows.length) {
        h(list, "div", "font-size:12px;color:var(--pd-muted);padding:18px 0;text-align:center", vt("Chưa có nhắc việc"));
        return;
      }
      const today = toLocalYmd(new Date());
      const dated = rows.map((ev) => ({ ev, day: /^\d{4}-\d{2}-\d{2}/.test(ev.date ?? "") ? ev.date!.slice(0, 10) : null }));
      // Gần nhất lên đầu; mục không có ngày xuống cuối.
      dated.sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999"));
      dated.slice(0, 8).forEach(({ ev, day }, i) => {
        const left = day === null ? null : Math.round((Date.parse(day) - Date.parse(today)) / 864e5);
        const tone = left === null ? "var(--pd-muted)" : left <= 3 ? "var(--pd-bad)" : left <= 7 ? "var(--pd-warn)" : "var(--pd-ok)";
        const row = h(list, "div", `display:flex;align-items:center;gap:10px;padding:8px 0;${i ? "border-top:1px solid var(--pd-hair)" : ""}`);
        icon(row, "bell", 15, `color:${tone}`);
        h(row, "span", "flex:1;font-size:12.5px", ev.text);
        if (day) mono(h(row, "span", "font-size:10.5px;color:var(--pd-faint)", `${day.slice(8, 10)}/${day.slice(5, 7)}`));
        else if (ev.date) mono(h(row, "span", "font-size:10.5px;color:var(--pd-faint)", ev.date));
        const cell = h(row, "span", "min-width:58px;flex:none;display:flex;justify-content:flex-end");
        if (left !== null) chip(cell, left === 0 ? vt("Hôm nay") : left < 0 ? vt("Quá {v0} ngày", { v0: -left }) : vt("{left} ngày", { left }), tone, "white-space:nowrap");
      });
    };

    const configured = parseEvents(c.eventsJson);
    if (configured.length) {
      paint(configured);
      return;
    }
    if (!ctx.data || !hasBinding(c)) {
      paint(DEFAULT_EVENTS);
      return;
    }
    // Đã gắn nguồn: lỗi tải → khung lỗi thật, không rơi về DEFAULT_EVENTS.
    return loadBound(list, "reminder-events", c, ctx, (items) => {
      const rows: EventRow[] = items.map((it) => ({ text: it.title, date: it.date }));
      paint(rows.length ? rows : DEFAULT_EVENTS);
    });
  },
};

/* ---------- tile-row ---------- */

interface TileItem {
  label: string;
  icon?: string;
  img?: string;
  hue?: string;
}

const DEFAULT_TILES: TileItem[] = [
  { label: "Assignments", icon: "clipboard", hue: "teal" },
  { label: "Resources", icon: "folder", hue: "amber" },
  { label: "Notes", icon: "pen-line", hue: "purple" },
  { label: "Exams", icon: "book-open", hue: "blue" },
];

/** Hue trang trí → Phân loại; hue lạ → màu nhấn. */
const tone = (hue?: string) => hueRole(hue);

function parseTiles(input: unknown): TileItem[] {
  const raw = Array.isArray(input) ? input : typeof input === "string" && input.trim() ? safeJsonArray(input) : [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({
      label: toText(r.label),
      icon: r.icon ? toText(r.icon) : undefined,
      img: r.img ? toText(r.img) : undefined,
      hue: r.hue ? toText(r.hue) : undefined,
    }))
    .filter((r) => r.label);
}

/** E5f — Tile-row: N ô ảnh chia đều 1 hàng bằng grid nội bộ (khớp mockup .tiles) — thay thế pattern
 *  cũ "4 widget image cạnh nhau" vốn lệch ngang vì w=3/2/3/2 không chia đều 10 cột lưới ngoài. */
export const tileRowWidget: WidgetDef = {
  type: "tile-row",
  title: vt("Hàng ô ảnh (Tile-row)"),
  icon: "layout-grid",
  desc: vt("N ô ảnh chia đều nhau trong 1 widget — icon+nhãn / ảnh / chân New page"),
  defaultSize: { w: 10, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề card (để trống = không có đầu card)"), type: "text" },
    {
      key: "tilesJson",
      label: vt("Các ô ảnh"),
      type: "media-items",
      itemFields: [
        { key: "label", label: vt("Nhãn"), type: "text" },
        { key: "icon", label: "Icon", type: "icon" },
        { key: "img", label: vt("Ảnh"), type: "vault-image" },
        { key: "hue", label: vt("Tông màu"), type: "hue" },
      ],
    },
    { key: "footer", label: vt("Chân mỗi ô"), type: "text", placeholder: "New page" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    // Thiết kế wTileRow: card thường; tiêu đề card chỉ hiện khi đặt `title` (template cũ không có).
    const body = c.title
      ? lifeCard(el, { title: toText(c.title), icon: "layout-grid", type: vt("Ô nhanh"), sub: "", cls: "pdw-tilerow" })
      : (el.addClass("pdw", "pdw-lp", "pdw-tilerow"), el);
    const configured = parseTiles(c.tilesJson);
    const tiles = configured.length ? configured : DEFAULT_TILES;
    const footerText = typeof c.footer === "string" && c.footer.trim() ? c.footer.trim() : "New page";
    const grid = h(body, "div", `display:grid;grid-template-columns:repeat(${Math.max(1, tiles.length)},minmax(0,1fr));gap:10px${c.title ? ";margin-top:12px" : ""}`);
    tiles.forEach((t) => {
      const col = tone(t.hue);
      const tile = h(grid, "div");
      const head = h(tile, "div", "display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;margin-bottom:7px");
      if (t.icon) icon(head, t.icon, 15, `color:${col}`);
      head.appendText(t.label);
      const media = h(tile, "div", `position:relative;overflow:hidden;height:84px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:linear-gradient(140deg,color-mix(in srgb,${col} 22%,var(--pd-card-2)),color-mix(in srgb,${col} 48%,var(--pd-card-2)));display:grid;place-items:center;color:${col}`);
      const mediaIcon = () => {
        if (t.icon) icon(media, t.icon, 15, "transform:scale(1.8);opacity:.75");
      };
      if (t.img) {
        const img = h(media, "img", "position:absolute;inset:0;width:100%;height:100%;object-fit:cover");
        // Ảnh hỏng → như ô không có ảnh (nền gradient + icon).
        img.onerror = () => {
          img.remove();
          mediaIcon();
        };
        img.src = isUrl(t.img) ? t.img : resolveVaultImage(ctx.app, t.img);
      } else {
        mediaIcon();
      }
      const foot = h(tile, "div", "display:flex;align-items:center;gap:5px;font-size:11px;color:var(--pd-faint);margin-top:7px");
      icon(foot, "plus");
      foot.appendText(footerText);
    });
  },
};

/* ---------- academic-calendar ---------- */

const DOW_LABELS = [0, 1, 2, 3, 4, 5, 6].map(weekdayShort);

/** Thứ 2 (00:00) của tuần chứa `d`. */
function startOfWeek(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  const dow = (out.getDay() + 6) % 7; // 0 = Thứ 2
  out.setDate(out.getDate() - dow);
  return out;
}

// S20.1 — DÙNG lịch địa phương: cột lịch dựng bằng nửa đêm local, quy về UTC là lệch 1 ngày.
const ymd = toLocalYmd;

function statusTone(status: string | undefined): string {
  const s = String(status || "").toLowerCase();
  if (/(complet|done|hoàn thành|xong)/.test(s)) return "var(--pd-ok)";
  if (/(progress|đang)/.test(s)) return "var(--pd-accent)";
  return "var(--pd-muted)";
}

/** "16 – 22/11/2026" (khác tháng: "28/11 – 04/12/2026") như thiết kế. */
function fmtRange(monday: Date, sunday: Date): string {
  const dd = (d: Date) => String(d.getDate()).padStart(2, "0");
  const mm = (d: Date) => String(d.getMonth() + 1).padStart(2, "0");
  const left = monday.getMonth() === sunday.getMonth() ? dd(monday) : `${dd(monday)}/${mm(monday)}`;
  return `${left} – ${dd(sunday)}/${mm(sunday)}/${sunday.getFullYear()}`;
}

/** Dữ liệu mẫu khớp mockup academicHTML() — dùng khi chưa cấu hình/không có nguồn khớp tuần. */
function sampleAcademicItems(): CollectionItem[] {
  const monday = startOfWeek(new Date());
  const mk = (dayOffset: number, title: string, course: string, status: string): CollectionItem => {
    const d = new Date(monday);
    d.setDate(d.getDate() + dayOffset);
    return {
      id: `sample-acal-${dayOffset}-${title}`,
      sourceKind: "property",
      title,
      properties: { course },
      tags: [],
      links: [],
      date: ymd(d),
      status,
    };
  };
  return [
    mk(0, "Assignment 1", "Computer Science", vt("Chưa làm")),
    mk(0, "Assignment 2", "Computer Science", vt("Xong")),
    mk(2, "Assignment 3", "OOP", vt("Xong")),
    mk(3, "Assignment 4", "Data Structure", vt("Xong")),
    mk(3, "Assignment 5", "Data Structure", vt("Xong")),
    mk(4, "Assignment 6", "Data Structure", vt("Chưa làm")),
    mk(5, "Assignment 7", "Data Structure", vt("Đang làm")),
  ];
}

/** E5.3 — Academic Calendar: lịch TUẦN 7 cột (Thứ 2 → CN), đổi tuần bằng ‹ › (state transient, AD-2). */
export const academicCalendarWidget: WidgetDef = {
  type: "academic-calendar",
  // #48 — vẽ từng bản ghi của Entity đã Bind: nhóm Bản ghi của bộ đổi (như life-bills).
  switchGroup: "records",
  title: "Academic Calendar",
  icon: "calendar-days",
  desc: vt("Lịch tuần 7 cột — assignment/exam theo ngày, bind 1 nguồn vault (dateProp)"),
  defaultSize: { w: 12, h: 4 },
  category: "data",
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: "Academic-Calendar" },
    // S26c — icon section + chip nguồn (đồng bộ collection widget) — Nguyên: "widget này k có icon và chip à?".
    { key: "icon", label: vt("Icon (đầu tiêu đề)"), type: "icon-pick" },
    { key: "sourceTag", label: vt("Chip nguồn — để trống là tự lấy từ Entity"), type: "text" },
    { key: "dateProp", label: vt("Property ngày"), type: "property-suggest", placeholder: "due" },
    { key: "courseProp", label: vt("Property phụ (khoá học)"), type: "property-suggest", placeholder: "course" },
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    // Thiết kế wAcademicCal: card + dải tuần + nút ‹ › + 7 cột + chân nguồn (database + mono).
    const body = lifeCard(el, { title: toText(c.title || "Academic calendar"), icon: (c.icon as string) || "calendar-days", type: vt("Lịch tuần"), sub: vt("Bài tập theo hạn nộp trong tuần · chip trạng thái"), cls: "pdw-acal" });
    const manualTag = (c.sourceTag as string) || "";
    const dateProp = toText(c.dateProp || "");

    const head = h(body, "div", "display:flex;align-items:center;justify-content:space-between;margin-bottom:10px");
    const range = mono(h(head, "span", "font-size:11.5px;color:var(--pd-muted)"));
    const nav = h(head, "span", "display:flex;gap:4px;color:var(--pd-muted)");
    const navBtn = (ic: string, label: string) => {
      const b = h(nav, "button", "width:24px;height:22px;display:grid;place-items:center;padding:0;border:1px solid var(--pd-card-border);border-radius:calc(6 * var(--pd-ru));background:transparent;box-shadow:none;color:inherit;cursor:pointer");
      b.setAttribute("aria-label", label);
      icon(b, ic);
      return b;
    };
    const prevBtn = navBtn("chevron-left", vt("Tuần trước"));
    const nextBtn = navBtn("chevron-right", vt("Tuần sau"));

    const grid = h(body, "div", "display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px");
    // Chân nguồn: chip tự suy từ Entity (deriveSourceTag) hoặc sourceTag gõ tay; chưa gắn nguồn thì ẩn.
    const foot = h(body, "div", "align-items:center;gap:6px;margin-top:12px;font-size:10.5px;color:var(--pd-faint)", undefined, "pdw-acal-src pd-u-hidden");
    const setSource = (tag: string) => {
      if (!tag) return;
      foot.empty();
      icon(foot, "database");
      mono(h(foot, "span", "", dateProp ? `${tag} · property ${dateProp}` : tag));
      foot.removeClass("pd-u-hidden");
    };
    setSource(manualTag);
    const courseProp = toText(c.courseProp || "course");
    const MLAB = "font-size:9.5px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;color:var(--pd-faint)";

    // AD-2: weekOffset là state transient trong closure — KHÔNG persist qua ctx.updateConfig.
    let weekOffset = 0;
    let items: CollectionItem[] = [];

    const draw = () => {
      const base = new Date();
      base.setDate(base.getDate() + weekOffset * 7);
      const monday = startOfWeek(base);
      const today = ymd(new Date());
      range.setText(fmtRange(monday, new Date(monday.getTime() + 6 * 86400000)));

      const byDay = new Map<string, CollectionItem[]>();
      for (const it of items) {
        if (!it.date) continue; // item không có ngày → bỏ qua
        const key = it.date.slice(0, 10);
        if (!byDay.has(key)) byDay.set(key, []);
        byDay.get(key)!.push(it);
      }

      grid.empty();
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(d.getDate() + i);
        const key = ymd(d);
        const isToday = key === today;
        const col = h(grid, "div", "min-width:0;display:flex;flex-direction:column;gap:6px");
        const dow = h(col, "div", "display:flex;flex-direction:column;align-items:center;gap:3px;padding-bottom:6px;border-bottom:1px solid var(--pd-hair)");
        h(dow, "span", `${MLAB}${isToday ? ";color:var(--pd-accent)" : ""}`, DOW_LABELS[i]);
        mono(h(dow, "span", `font-size:13px;min-width:24px;text-align:center;${isToday ? "background:var(--pd-accent);color:#fff;border-radius:99px;font-weight:700" : "color:var(--pd-muted)"}`, String(d.getDate())));
        const dayItems = byDay.get(key) || [];
        if (!dayItems.length) h(col, "div", "font-size:10px;color:var(--pd-faint);text-align:center;padding:10px 0", "—");
        dayItems.forEach((it) => {
          const card = h(col, "div", `padding:7px 8px;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm)`);
          h(card, "div", "font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", it.title);
          const courseRaw = it.properties[courseProp];
          const course = Array.isArray(courseRaw) ? courseRaw.join(",") : toText(courseRaw);
          if (course) h(card, "div", "font-size:9.5px;color:var(--pd-faint);margin:2px 0 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", course);
          if (it.status) chip(card, it.status, statusTone(it.status), `white-space:nowrap${course ? "" : ";margin-top:5px"}`);
        });
      }
    };

    prevBtn.onclick = () => {
      weekOffset -= 1;
      draw();
    };
    nextBtn.onclick = () => {
      weekOffset += 1;
      draw();
    };

    if (!ctx.data || !hasBinding(c)) {
      items = sampleAcademicItems();
      draw();
      return;
    }
    // Đã gắn nguồn: lỗi tải → khung lỗi thật, không rơi về sampleAcademicItems().
    return loadBound(grid, "academic-calendar", c, ctx, (loaded) => {
      const dated = loaded.filter((it) => !!it.date);
      items = dated.length ? dated : sampleAcademicItems();
      draw();
    }, {
      fallbackView: "calendar",
      onBound: ({ source }) => { if (!manualTag) setSource(deriveSourceTag(source)); }, // chip tự suy từ Entity đang bind
    });
  },
};

/* ---------- period-progress (Year / Month / Week) ---------- */

const PERIOD_LABELS: Record<string, string> = { year: "Year", month: "Month", week: "Week", day: "Day" };

function periodFraction(key: string, d: Date): number {
  const dayF = (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
  if (key === "day") return dayF;
  if (key === "week") return (((d.getDay() + 6) % 7) + dayF) / 7;
  if (key === "month") {
    const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return (d.getDate() - 1 + dayF) / dim;
  }
  // year
  const y = d.getFullYear();
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const doy = (d.getTime() - new Date(y, 0, 0).getTime()) / 86400000;
  return doy / (leap ? 366 : 365);
}

/** E5b — Progress kỳ: thanh bar 15px (bar trái flex + nhãn phải), live 1s. Khớp mockup sb-prog. */
export const periodProgressWidget: WidgetDef = {
  type: "period-progress",
  title: vt("Tiến độ kỳ (Year/Month/Week)"),
  icon: "hourglass",
  desc: vt("Thanh % Year / Month / Week — bar trái, nhãn phải, live theo giây"),
  defaultSize: { w: 2, h: 2 },
  category: "personal",
  fields: [{ key: "rows", label: vt("Hàng (year,month,week,day)"), type: "text", placeholder: "year,month,week" }],
  render(el, inst) {
    const c = inst.config;
    el.addClass("pdw", "pdw-period");
    const raw: string[] = typeof c.rows === "string" && c.rows.trim()
      ? c.rows.split(",").map((s: string) => s.trim().toLowerCase()).filter(Boolean)
      : Array.isArray(c.rows) ? c.rows.map((s: string) => String(s).toLowerCase()) : [];
    const order: string[] = (raw.length ? raw : ["year", "month", "week"]).filter((k: string) => k in PERIOD_LABELS);
    const rows = order.map((key: string) => {
      const row = el.createDiv({ cls: "pdw-period-row" });
      const track = row.createDiv({ cls: "pdw-period-bar" });
      const bar = track.createDiv({ cls: "pdw-period-fill" });
      const lbl = row.createSpan({ cls: "pdw-period-l" });
      return { key, bar, lbl, name: PERIOD_LABELS[key] };
    });
    const tick = () => {
      const d = new Date();
      rows.forEach(({ key, bar, lbl, name }) => {
        const pct = Math.min(100, Math.max(0, periodFraction(key, d) * 100));
        const decimals = key === "month" || key === "year" ? 0 : 0;
        bar.style.width = pct.toFixed(1) + "%";
        lbl.setText(`${name}: ${pct.toFixed(decimals)}%`);
      });
    };
    tick();
    const id = window.setInterval(() => animPaused(el) || tick(), 1000);
    return () => window.clearInterval(id);
  },
};

export const studentPackWidgets: WidgetDef[] = [
  goalTrackerWidget,
  reminderEventsWidget,
  tileRowWidget,
  academicCalendarWidget,
  periodProgressWidget,
];
