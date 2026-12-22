// Widget thời gian: đồng hồ, Pomodoro, lịch, thời khoá biểu — tách từ builtin-widgets.ts (thuần di chuyển).
import { animPaused } from "../prefs";
import type { WidgetDef } from "../registry";
import { formatClock, modeSeconds, photoMode } from "./pomodoro";
import { renderPomodoroPhoto } from "./pomodoro-photo";
import { h as lh, lifeCard, str } from "./life-kit";
import { str as toText } from "../data/json-read";
import { fullCalendarWidget } from "./calendar-widget";
import { periodBars, periodRows, timetable } from "./workspace-render";
import { loadBound } from "./bound-rows";
import { timetableRowsFromItems } from "../data/manual-data-migration";
import { isUrl, resolveVaultImage } from "./builtin-media";
import { vt } from "../i18n";

const CLOCK_PERIOD_LABELS: Record<string, string> = { year: "Year", month: "Month", week: "Week", day: "Day" };

function clockPeriodFraction(key: string, d: Date): number {
  const dayF = (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
  if (key === "day") return dayF;
  if (key === "week") return (((d.getDay() + 6) % 7) + dayF) / 7;
  if (key === "month") {
    const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return (d.getDate() - 1 + dayF) / dim;
  }
  const y = d.getFullYear();
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const doy = (d.getTime() - new Date(y, 0, 0).getTime()) / 86400000;
  return doy / (leap ? 366 : 365);
}

/** Toạ độ trên vòng tròn (0° = 12 giờ) — polar() của prototype. */
function clockPolar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

const VI_WEEKDAYS = [vt("Chủ nhật"), vt("Thứ Hai"), vt("Thứ Ba"), vt("Thứ Tư"), vt("Thứ Năm"), vt("Thứ Sáu"), vt("Thứ Bảy")];

/** Hộp đồng hồ của Student Life OS (.sb-clock-box): KHÔNG có tiêu đề card — chỉ mặt kim, giờ số, ngày, thanh kỳ. */
function sloClockBody(el: HTMLElement): HTMLElement {
  el.addClass("pdw", "pdw-lp", "pdw-lp-clock");
  return lh(el, "div", "display:flex;flex-direction:column", undefined, "pdw-lp-body");
}

export const clockWidget: WidgetDef = {
  type: "clock",
  title: vt("Đồng hồ"),
  icon: "clock",
  desc: vt("Đồng hồ — digital hoặc mặt analog + ngày thật"),
  defaultSize: { w: 3, h: 2 },
  category: "personal",
  hugContent: true,
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "label", label: vt("Nhãn (thay ngày, chế độ digital)"), type: "text" },
    { key: "analog", label: vt("Mặt kim (analog)"), type: "select", options: ["false", "true"] },
    { key: "progressRows", label: vt("Thanh tiến độ kỳ (year,month,week)"), type: "text", placeholder: "year,month,week" },
  ],
  render(el, inst) {
    const c = inst.config;
    // Cột rail: digital gọn + thanh kỳ (wClockRail của gallery Workspace); bật analog → hộp đồng hồ
    // của "Pie Dashboard - Student Life OS.html" (.sb-clock: mặt kim 92px + giờ số + ngày).
    const rail = c.rail === true || c.rail === "true";
    const analog = c.analog === true || c.analog === "true";
    const sloFace = rail && analog;
    const body = sloFace
      ? sloClockBody(el)
      : rail
      ? lifeCard(el, { title: str(c.title, vt("Đồng hồ")), icon: "clock", type: vt("Đồng hồ"), sub: "", cls: "pdw-lp-clock" })
      : analog
      ? lifeCard(el, { title: vt("Đồng hồ kim"), icon: "clock", type: vt("Đồng hồ kim"), sub: vt("Mặt kim quay theo thời gian thực"), cls: "pdw-lp-clock" })
      : lifeCard(el, { title: vt("Đồng hồ"), icon: "clock", type: vt("Đồng hồ số"), sub: vt("Giờ hệ thống cập nhật theo giây"), cls: "pdw-lp-clock" });
    let hands: { h: SVGElement; m: SVGElement; s: SVGElement } | null = null;
    let digT: Text | null = null;
    let digS: HTMLElement | null = null;
    let digD: HTMLElement | null = null;
    let faceHands: { h: HTMLElement; m: HTMLElement; s: HTMLElement } | null = null;
    if (sloFace) {
      const wrap = lh(body, "div", "display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0");
      const face = lh(wrap, "div", "position:relative;flex:0 0 auto;box-sizing:border-box;width:92px;height:92px;border-radius:50%;border:1.5px solid var(--pd-card-border)");
      for (let i = 0; i < 12; i++) {
        const q = i % 3 === 0;
        lh(face, "div", `position:absolute;left:50%;top:4px;width:1.5px;height:${q ? 9 : 6}px;background:var(--pd-${q ? "muted" : "faint"});transform-origin:50% 42px;transform:rotate(${i * 30}deg)`);
      }
      const hand = (w: number, len: number, color: string) =>
        lh(face, "div", `position:absolute;left:50%;bottom:50%;width:${w}px;height:${len}px;margin-left:${-w / 2}px;transform-origin:50% 100%;border-radius:99px;background:${color}`);
      faceHands = { h: hand(3, 26, "var(--pd-text)"), m: hand(2, 34, "var(--pd-text)"), s: hand(1, 38, "var(--pd-accent)") };
      lh(face, "div", "position:absolute;left:50%;top:50%;width:6px;height:6px;border-radius:50%;background:var(--pd-accent);transform:translate(-50%,-50%)");
      const digi = lh(wrap, "div", "font-size:17px;font-weight:700;letter-spacing:.02em;text-align:center;line-height:1.2", undefined, "pdw-lp-mono");
      digT = activeDocument.createTextNode("--:--:--");
      digi.appendChild(digT);
      digD = lh(wrap, "div", "font-size:11px;color:var(--pd-muted);text-align:center;margin-top:1px;white-space:nowrap");
    } else if (analog) {
      const wrap = lh(body, "div", "display:flex;justify-content:center;padding:4px 0");
      const svg = wrap.createSvg("svg", { attr: { viewBox: "0 0 160 160" } });
      svg.addClass("pd-u-svg-158");
      svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 74, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 2 } });
      for (let i = 0; i < 12; i++) {
        const [x1, y1] = clockPolar(80, 80, 66, i * 30);
        const [x2, y2] = clockPolar(80, 80, 58, i * 30);
        svg.createSvg("line", { attr: { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: "var(--pd-faint)", "stroke-width": i % 3 === 0 ? 2.5 : 1 } });
      }
      const hand = (y1: number, y2: number, color: string, w: number) =>
        svg.createSvg("line", { attr: { x1: 80, y1, x2: 80, y2, stroke: color, "stroke-width": w, "stroke-linecap": "round" } });
      hands = { h: hand(80, 42, "var(--pd-text)", 4.5), m: hand(80, 26, "var(--pd-text)", 3), s: hand(88, 22, "var(--pd-accent)", 1.6) };
      svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 4, fill: "var(--pd-accent)" } });
    } else if (rail) {
      const wrap = lh(body, "div", "text-align:center;padding:4px 0 12px;border-bottom:1px solid var(--pd-hair);margin-bottom:12px");
      const big = lh(wrap, "div", "font-size:34px;font-weight:700;letter-spacing:-1px;line-height:1.2", undefined, "pdw-lp-mono");
      digT = activeDocument.createTextNode("--:--");
      big.appendChild(digT);
      digD = lh(wrap, "div", "font-size:11px;color:var(--pd-muted)");
    } else {
      const wrap = lh(body, "div", "text-align:center;padding:8px 0");
      const big = lh(wrap, "div", "font-size:52px;font-weight:800;letter-spacing:-1px;line-height:1", undefined, "pdw-lp-mono");
      digT = activeDocument.createTextNode("--:--");
      big.appendChild(digT);
      digS = lh(big, "span", "font-size:22px;color:var(--pd-muted)", ":--");
      digD = lh(wrap, "div", "font-size:12.5px;color:var(--pd-muted);margin-top:10px");
    }

    // E5d — progressRows opt-in: gộp thanh Year/Month/Week vào cùng card đồng hồ (mockup sb-clock-box).
    const progKeys = toText(c.progressRows || (rail ? "year,month,week" : ""))
      .split(",")
      .map((s: string) => s.trim().toLowerCase())
      .filter((k: string) => k in CLOCK_PERIOD_LABELS);
    const progRows = !progKeys.length
      ? []
      : sloFace
      ? periodBars(lh(body, "div", "display:flex;flex-direction:column;gap:9px;margin-top:6px"), progKeys)
      : periodRows(body.createDiv({ cls: "pdw-clock-prog" }), progKeys);

    const pad = (n: number) => String(n).padStart(2, "0");
    const tick = () => {
      const d = new Date();
      if (hands) {
        const sec = d.getSeconds() + d.getMilliseconds() / 1000;
        const min = d.getMinutes() + sec / 60;
        const hr = (d.getHours() % 12) + min / 60;
        hands.h.setAttribute("transform", `rotate(${hr * 30} 80 80)`);
        hands.m.setAttribute("transform", `rotate(${min * 6} 80 80)`);
        hands.s.setAttribute("transform", `rotate(${sec * 6} 80 80)`);
      } else {
        if (faceHands) {
          // tick() của prototype: kim giờ = h*30 + phút*0.5, kim phút = phút*6, kim giây = giây*6.
          faceHands.h.style.transform = `rotate(${(d.getHours() % 12) * 30 + d.getMinutes() * 0.5}deg)`;
          faceHands.m.style.transform = `rotate(${d.getMinutes() * 6}deg)`;
          faceHands.s.style.transform = `rotate(${d.getSeconds() * 6}deg)`;
        }
        digT!.textContent = pad(d.getHours()) + ":" + pad(d.getMinutes()) + (faceHands ? ":" + pad(d.getSeconds()) : "");
        digS?.setText(":" + pad(d.getSeconds()));
        // Ngày THẬT hôm nay, live theo tick — nhãn cấu hình thay dòng ngày nếu có.
        digD!.setText((c.label as string) || (rail ? `${VI_WEEKDAYS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` : vt("{v0}, {v1} tháng {v2} {v3}", { v0: VI_WEEKDAYS[d.getDay()], v1: d.getDate(), v2: d.getMonth() + 1, v3: d.getFullYear() })));
      }
      progRows.forEach(({ key, fill, pct: lbl }) => {
        const pct = Math.min(100, Math.max(0, clockPeriodFraction(key, d) * 100));
        fill.style.width = pct.toFixed(1) + "%";
        lbl.setText(`${Math.floor(pct)}%`);
      });
    };
    tick();
    const id = window.setInterval(() => animPaused(el) || tick(), hands ? 200 : 1000);
    return () => window.clearInterval(id);
  },
};

/** Đồng hồ tập trung (Pomodoro) — vòng đếm ngược chạy thật (wPomodoro của gallery Personal Life). */
export const pomodoroWidget: WidgetDef = {
  type: "pomodoro",
  title: vt("Tập trung (Pomodoro)"),
  icon: "timer",
  desc: vt("Đồng hồ tập trung"),
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  // Có ảnh → kiểu Student Life OS, card tự lo padding (flush). Ảnh trên: co theo nội dung; ảnh phủ kín: lấp đầy ô.
  hugContent: (c) => photoMode(c) !== "full",
  shell: (c) => (photoMode(c) === "none" ? "standard" : "flush"),
  fields: [{ key: "title", label: vt("Tiêu đề"), type: "text" }, 
    { key: "time", label: vt("Phút làm việc (Pomodoro)"), type: "text", placeholder: "25:00" },
    { key: "bg", label: vt("Ảnh (vault hoặc URL) — bật kiểu có ảnh + 3 chế độ"), type: "vault-image" },
    { key: "photoStyle", label: vt("Kiểu ảnh"), type: "select", options: ["top", "full"], optionLabels: { top: vt("Ảnh ở trên"), full: vt("Ảnh phủ kín thẻ") } },
    { key: "shortMin", label: vt("Phút nghỉ ngắn (kiểu có ảnh)"), type: "number", placeholder: "5" },
    { key: "longMin", label: vt("Phút nghỉ dài (kiểu có ảnh)"), type: "number", placeholder: "15" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const mode = photoMode(c);
    if (mode !== "none") {
      const bg = String(c.bg).trim();
      const url = isUrl(bg) ? bg : resolveVaultImage(ctx.app, bg);
      // resolveVaultImage trả nguyên chuỗi khi không thấy file → dùng nền cover-art thay ảnh vỡ.
      return renderPomodoroPhoto(el, c, isUrl(bg) || url !== bg ? url : null, inst.id, mode);
    }
    // S14.1 — pomodoro CHẠY THẬT. State trong closure; tick setInterval, cleanup trả về từ render().
    const total = modeSeconds("focus", c);
    let remaining = total;
    let running = false;
    let timer: number | null = null;
    const body = lifeCard(el, { title: str(c.title, "Pomodoro"), icon: "timer", type: vt("Hẹn giờ tập trung"), sub: vt("Đồng hồ {v0} phút — bấm để chạy thật", { v0: Math.round(total / 60) }), cls: "pdw-lp-pomo" });
    const wrap = lh(body, "div", "display:flex;flex-direction:column;align-items:center;gap:16px");
    const C = 2 * Math.PI * 66;
    const svg = wrap.createSvg("svg", { attr: { viewBox: "0 0 160 160" } });
    svg.addClass("pd-u-svg-150");
    svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 66, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 10 } });
    const arc = svg.createSvg("circle", { attr: { cx: 80, cy: 80, r: 66, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 10, "stroke-linecap": "round", transform: "rotate(-90 80 80)", "stroke-dasharray": C.toFixed(1), "stroke-dashoffset": 0 } });
    const t = svg.createSvg("text", { attr: { x: 80, y: 86, "text-anchor": "middle", "font-size": 34, "font-weight": 800, "font-family": "var(--font-mono)", fill: "var(--pd-text)" } });
    svg.createSvg("text", { attr: { x: 80, y: 106, "text-anchor": "middle", "font-size": 10, fill: "var(--pd-muted)" } }).setText(vt("tập trung"));
    const row = lh(wrap, "div", "display:flex;gap:9px");
    const startBtn = lh(row, "button", "font:inherit;font-size:12.5px;font-weight:600;padding:9px 18px;border-radius:var(--pd-radius-sm);border:none;background:var(--pd-accent);color:#fff;cursor:pointer;height:auto", vt("Bắt đầu"));
    const resetBtn = lh(row, "button", "font:inherit;font-size:12.5px;font-weight:600;padding:9px 16px;border-radius:var(--pd-radius-sm);border:1px solid var(--pd-card-border);background:transparent;color:var(--pd-muted);cursor:pointer;height:auto;box-shadow:none", vt("Đặt lại"));

    const stopTimer = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const paint = () => {
      t.setText(formatClock(remaining));
      arc.setAttribute("stroke-dashoffset", (C * (1 - remaining / total)).toFixed(1));
    };
    const tick = () => {
      remaining -= 1;
      if (remaining <= 0) {
        remaining = 0;
        running = false;
        stopTimer();
        startBtn.setText(vt("Bắt đầu"));
      }
      paint();
    };
    startBtn.onclick = () => {
      if (running) {
        running = false;
        stopTimer();
        startBtn.setText(vt("Tiếp tục"));
      } else {
        if (remaining <= 0) remaining = total; // hết giờ → bấm lần nữa = bắt đầu lại
        running = true;
        stopTimer();
        timer = window.setInterval(tick, 1000);
        startBtn.setText(vt("Tạm dừng"));
      }
      paint();
    };
    resetBtn.onclick = () => {
      stopTimer();
      running = false;
      remaining = total;
      startBtn.setText(vt("Bắt đầu"));
      paint();
    };
    paint();

    // Widget bị gỡ / dashboard re-render → dừng interval (AD: mọi timer/listener cleanup từ render()).
    return () => stopTimer();
  },
};

/** Lịch 4 chế độ xem (Tháng/Tuần/Ngày/Danh sách) — thân ở calendar-widget.ts. */
export const calendarWidget: WidgetDef = { ...fullCalendarWidget };

/** Lịch tuần — khối thời gian (Giờ × Thứ). */
export const timetableWidget: WidgetDef = {
  type: "timetable",
  // #48 — vẽ từng bản ghi của Entity đã Bind: nhóm Bản ghi của bộ đổi (như life-bills).
  switchGroup: "records",
  title: vt("Lịch tuần (khối thời gian)"),
  icon: "calendar-range",
  defaultSize: { w: 12, h: 4 },
  category: "business",
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    // S27 — icon section + chip nhãn (đồng bộ collection/academic-calendar) — header tự render TRONG card.
    { key: "icon", label: vt("Icon (đầu tiêu đề)"), type: "icon-pick" },
    { key: "sourceTag", label: vt("Chip nhãn (vd weekly)"), type: "text" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    if (!c.collectionId) return timetable(el, c);
    // #40 — giờ × thứ đọc từ bảng markdown; thứ + màu ô vẫn ở widget.
    const days = Array.isArray(c.days) && c.days.length ? (c.days as string[]) : [vt("Hai", undefined, "weekday"), vt("Ba", undefined, "weekday"), vt("Tư", undefined, "weekday"), vt("Năm", undefined, "weekday"), vt("Sáu", undefined, "weekday")];
    return loadBound(el, "timetable", c, ctx, (items) => {
      el.empty();
      timetable(el, { ...c, days, rows: timetableRowsFromItems(items, c) });
    }, { fallbackView: "table" });
  },
};
