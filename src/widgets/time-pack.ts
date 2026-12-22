import type { WidgetDef } from "../registry";
import { animPaused } from "../prefs";
import { h, lifeCard, mono, str } from "./life-kit";
import { str as toText } from "../data/json-read";
import { locale, vt } from "../i18n";

/* ============================================================
   S2.3 — Time pack (4 widget đồng hồ/thời gian)
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Personal Life).html — wCountdown/wStopwatch/
   wWorldClock/wLifeProgress. Markup + style chép y prototype
   qua life-kit (khung card icon + tiêu đề + tag loại + mô tả).
   Timer + cleanup trả về từ render() theo convention brownfield.
   ============================================================ */

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

const INSET = "var(--pd-card-2)";
/** BTN / BTN2 của prototype (nút chính / nút phụ). */
const BTN = "font:inherit;font-size:12.5px;font-weight:600;padding:9px 18px;border-radius:var(--pd-radius-sm);border:none;background:var(--pd-accent);color:#fff;cursor:pointer;height:auto";
const BTN2 = "font:inherit;font-size:12.5px;font-weight:600;padding:9px 16px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:transparent;color:var(--pd-muted);cursor:pointer;height:auto;box-shadow:none";

/** T1. Đếm ngược tới một mốc ngày cấu hình. */
export const countdownWidget: WidgetDef = {
  type: "countdown",
  title: vt("Đếm ngược sự kiện"),
  icon: "hourglass",
  desc: vt("Thời gian còn lại tới mốc quan trọng"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "label", label: vt("Tên sự kiện"), type: "text", placeholder: vt("Năm mới 2027") },
    { key: "targetDate", label: vt("Ngày mục tiêu (YYYY-MM-DD)"), type: "text", placeholder: "2026-12-31" },
  ],
  render(el, inst) {
    const c = inst.config;
    const label = (c.label as string) || vt("Năm mới {v0}", { v0: new Date().getFullYear() + 1 });
    const rawTarget = toText(c.targetDate || "").trim();
    let target = rawTarget ? new Date(rawTarget) : null;
    if (!target || Number.isNaN(target.getTime())) {
      target = new Date(new Date().getFullYear() + 1, 0, 1);
    }
    const body = lifeCard(el, { title: str(c.title, vt("Đếm ngược sự kiện")), icon: "hourglass", type: vt("Đếm ngược"), sub: vt("Thời gian còn lại tới mốc quan trọng"), cls: "pdw-lp-countdown" });
    const head = h(body, "div", "font-size:12.5px;color:var(--pd-muted);margin-bottom:12px");
    head.appendText(vt("Đến "));
    h(head, "b", "color:var(--pd-text)", label);
    head.appendText(` · ${pad2(target.getDate())}/${pad2(target.getMonth() + 1)}/${target.getFullYear()}`);
    const row = h(body, "div", "display:flex;gap:9px");
    const box = (l: string) => {
      const b = h(row, "div", `flex:1;text-align:center;background:${INSET};border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);padding:12px 4px`);
      const n = mono(h(b, "div", "font-size:26px;font-weight:800", "00"));
      h(b, "div", "font-size:9.5px;color:var(--pd-muted);text-transform:uppercase;letter-spacing:.06em;margin-top:2px", l);
      return n;
    };
    const dEl = box(vt("Ngày"));
    const hEl = box(vt("Giờ"));
    const mEl = box(vt("Phút"));
    const sEl = box(vt("Giây"));

    const tick = () => {
      try {
        const diff = Math.max(0, target.getTime() - Date.now());
        if (diff <= 0) {
          row.empty();
          h(row, "div", "flex:1;text-align:center;font-size:14px;font-weight:700", vt("Đã tới!"));
          return;
        }
        const totalSec = Math.floor(diff / 1000);
        dEl.setText(pad2(Math.floor(totalSec / 86400)));
        hEl.setText(pad2(Math.floor((totalSec % 86400) / 3600)));
        mEl.setText(pad2(Math.floor((totalSec % 3600) / 60)));
        sEl.setText(pad2(totalSec % 60));
      } catch (e) {
        console.error(vt("[PieDashboard] countdown tick lỗi"), e);
      }
    };
    tick();
    const id = window.setInterval(() => animPaused(el) || tick(), 1000);
    return () => window.clearInterval(id);
  },
};

/** T2. Bấm giờ (stopwatch) — start/pause/reset thật, hiển thị mm:ss.d như prototype. */
export const stopwatchWidget: WidgetDef = {
  type: "stopwatch",
  title: vt("Bấm giờ"),
  icon: "timer",
  desc: vt("Đo thời gian thực tế cho một tác vụ"),
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, { key: "label", label: vt("Nhãn"), type: "text", placeholder: vt("Tác vụ") }],
  render(el, inst) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, vt("Bấm giờ")), icon: "timer", type: vt("Bấm giờ"), sub: c.label ? toText(c.label) : vt("Đo thời gian thực tế cho một tác vụ"), cls: "pdw-lp-stopwatch" });
    const wrap = h(body, "div", "display:flex;flex-direction:column;align-items:center;gap:16px;padding:6px 0");
    const timeEl = mono(h(wrap, "div", "font-size:46px;font-weight:800;letter-spacing:-1px", "00:00.0"));
    const row = h(wrap, "div", "display:flex;gap:9px");
    const startBtn = h(row, "button", BTN, vt("Bắt đầu"));
    const resetBtn = h(row, "button", BTN2, vt("Đặt lại"));

    let running = false;
    let elapsedMs = 0;
    let lastStart = 0;
    let timer: number | null = null;

    const paint = () => {
      const total = running ? elapsedMs + (Date.now() - lastStart) : elapsedMs;
      timeEl.setText(pad2(Math.floor(total / 60000)) + ":" + pad2(Math.floor(total / 1000) % 60) + "." + (Math.floor(total / 100) % 10));
    };
    const stop = () => {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
    };

    startBtn.onclick = () => {
      try {
        if (running) {
          elapsedMs += Date.now() - lastStart;
          running = false;
          stop();
          startBtn.setText(vt("Tiếp tục"));
        } else {
          lastStart = Date.now();
          running = true;
          timer = window.setInterval(() => animPaused(el) || paint(), 100);
          startBtn.setText(vt("Dừng"));
        }
        paint();
      } catch (e) {
        console.error(vt("[PieDashboard] stopwatch start/pause lỗi"), e);
      }
    };
    resetBtn.onclick = () => {
      try {
        running = false;
        stop();
        elapsedMs = 0;
        startBtn.setText(vt("Bắt đầu"));
        paint();
      } catch (e) {
        console.error(vt("[PieDashboard] stopwatch reset lỗi"), e);
      }
    };
    return stop;
  },
};

/** 5 thành phố mặc định của prototype — [nhãn, IANA tz]. */
const DEFAULT_ZONES: Array<[string, string]> = [
  [vt("Hà Nội"), "Asia/Ho_Chi_Minh"],
  ["Tokyo", "Asia/Tokyo"],
  ["London", "Europe/London"],
  ["New York", "America/New_York"],
  ["San Francisco", "America/Los_Angeles"],
];

/** T3. Đồng hồ thế giới — mặc định 5 thành phố; cấu hình 2-3 múi giờ thì dùng danh sách đó. */
export const worldClockWidget: WidgetDef = {
  type: "world-clock",
  title: vt("Đồng hồ thế giới"),
  icon: "globe",
  desc: vt("Giờ tại nhiều thành phố cùng lúc"),
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "city1", label: vt("Thành phố 1"), type: "text", placeholder: vt("Hà Nội") },
    { key: "tz1", label: "Timezone 1 (IANA)", type: "text", placeholder: "Asia/Ho_Chi_Minh" },
    { key: "city2", label: vt("Thành phố 2"), type: "text", placeholder: "Tokyo" },
    { key: "tz2", label: "Timezone 2 (IANA)", type: "text", placeholder: "Asia/Tokyo" },
    { key: "city3", label: vt("Thành phố 3 (tuỳ chọn)"), type: "text", placeholder: "London" },
    { key: "tz3", label: vt("Timezone 3 (tuỳ chọn)"), type: "text", placeholder: "Europe/London" },
  ],
  render(el, inst) {
    const c = inst.config;
    const has = (k: string) => toText(c[k] || "").trim() !== "";
    let zones: Array<[string, string]> = DEFAULT_ZONES;
    if (["city1", "tz1", "city2", "tz2", "city3", "tz3"].some(has)) {
      zones = [
        [(c.city1 || DEFAULT_ZONES[0][0]) as string, (c.tz1 || DEFAULT_ZONES[0][1]) as string],
        [(c.city2 || DEFAULT_ZONES[1][0]) as string, (c.tz2 || DEFAULT_ZONES[1][1]) as string],
      ];
      if (has("city3") || has("tz3")) zones.push([(c.city3 || DEFAULT_ZONES[2][0]) as string, (c.tz3 || DEFAULT_ZONES[2][1]) as string]);
    }
    const body = lifeCard(el, { title: str(c.title, vt("Đồng hồ thế giới")), icon: "globe", type: vt("Giờ thế giới"), sub: vt("Giờ tại nhiều thành phố cùng lúc"), cls: "pdw-lp-wclock" });
    const rows = zones.map(([city, tz], i) => {
      const row = h(body, "div", `display:flex;align-items:center;gap:11px;padding:8px 0;${i < zones.length - 1 ? "border-bottom:1px solid var(--pd-hair)" : ""}`);
      h(row, "span", "flex:1;font-size:12.5px", city);
      const time = mono(h(row, "span", "font-size:15px;font-weight:700", "--:--"));
      const day = mono(h(row, "span", "font-size:10px;color:var(--pd-faint);width:38px;text-align:right", ""));
      return { tz, time, day };
    });

    const tick = () => {
      const now = new Date();
      rows.forEach(({ tz, time, day }) => {
        try {
          time.setText(new Intl.DateTimeFormat(locale(), { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(now));
          day.setText(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now));
        } catch (e) {
          time.setText("—");
          console.error(vt("[PieDashboard] world-clock timezone không hợp lệ:"), tz, e);
        }
      });
    };
    tick();
    const id = window.setInterval(() => animPaused(el) || tick(), 1000);
    return () => window.clearInterval(id);
  },
};

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** T4. Tiến trình thời gian — % đã trôi qua của ngày/tuần/tháng/năm. */
export const lifeProgressWidget: WidgetDef = {
  type: "life-progress",
  title: vt("Tiến trình thời gian"),
  icon: "hourglass",
  desc: vt("% thời gian đã trôi qua của ngày/tuần/tháng/năm"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  hugContent: true,
  render(el) {
    const body = lifeCard(el, { title: vt("Tiến trình thời gian"), icon: "hourglass", type: vt("Tiến trình đời"), sub: vt("% thời gian đã trôi qua của ngày/tuần/tháng/năm"), cls: "pdw-lp-lifeprog" });
    const rowDefs: Array<[string, string]> = [
      ["day", vt("Hôm nay")],
      ["week", vt("Tuần này")],
      ["month", vt("Tháng này")],
      ["year", vt("Năm nay")],
    ];
    const rows = rowDefs.map(([key, label]) => {
      const row = h(body, "div", "margin-bottom:13px");
      const top = h(row, "div", "display:flex;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:5px");
      h(top, "span", "white-space:nowrap", label);
      const val = mono(h(top, "b", "color:var(--pd-muted);flex:0 0 auto", "0%"));
      const track = h(row, "div", "height:9px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
      const bar = h(track, "div", "height:100%;width:0%;background:var(--pd-accent);border-radius:99px;transition:width .4s");
      return { key, val, bar };
    });

    const tick = () => {
      try {
        const d = new Date();
        const dayF = (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
        const dow = (d.getDay() + 6) % 7;
        const weekF = (dow + dayF) / 7;
        const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        const monthF = (d.getDate() - 1 + dayF) / dim;
        const doy = (d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 86400000;
        const yearF = doy / (isLeapYear(d.getFullYear()) ? 366 : 365);
        const fractions: Record<string, number> = { day: dayF, week: weekF, month: monthF, year: yearF };
        rows.forEach(({ key, val, bar }) => {
          const pct = Math.min(100, Math.max(0, (fractions[key] || 0) * 100));
          const decimals = key === "month" || key === "year" ? 1 : 0;
          val.setText(pct.toFixed(decimals) + "%");
          bar.style.width = pct.toFixed(1) + "%";
        });
      } catch (e) {
        console.error(vt("[PieDashboard] life-progress tick lỗi"), e);
      }
    };
    tick();
    const id = window.setInterval(() => animPaused(el) || tick(), 1000);
    return () => window.clearInterval(id);
  },
};

export const timePackWidgets: WidgetDef[] = [
  countdownWidget,
  stopwatchWidget,
  worldClockWidget,
  lifeProgressWidget,
];
