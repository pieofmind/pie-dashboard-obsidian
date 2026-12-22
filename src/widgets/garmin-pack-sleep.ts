import type { WidgetDef } from "../registry";
import { h, icon, lifeCard, mono, chip, str } from "./life-kit";
import { bindItems, sourceFields } from "./life-tracker-pack";
import { garminCap, garminConfig, garminItems } from "../data/garmin-data-spec";
import { SAMPLE_BODY_BATTERY, SAMPLE_HYPNOGRAM, SAMPLE_READINESS, SAMPLE_TRAINING_STATUS } from "./garmin-pack-types";
import type { BodyBatteryModel, HypnogramModel, ReadinessModel, TrainingStatusModel } from "./garmin-pack-types";
import { NO_BB_SERIES, NO_SLEEP_SERIES, noSeries, propBar, xScale, bodyBatteryModel, hypnogramModel, readinessModel, trainingStatusModel } from "./garmin-pack-models";
import { vt, unitH, unitM } from "../i18n";

/* ------------------------------------------------------------
   2. DOM & SVG Renderers (Port 1:1 từ prototype)
   ------------------------------------------------------------ */

/* ---------- 1. Body Battery Timeline ---------- */
function paintBodyBattery(body: HTMLElement, m: BodyBatteryModel): void {
  // Hero: số lớn + thống kê nạp/tiêu hao
  const hero = h(body, "div", "display:flex;align-items:baseline;gap:16px;margin-bottom:14px");
  mono(h(hero, "div", "font-size:36px;font-weight:800;line-height:1;color:var(--pd-text);letter-spacing:-0.02em", String(m.current)));
  
  const stats = h(hero, "div", "display:flex;gap:12px;font-size:12.5px");
  mono(h(stats, "div", "color:var(--pd-accent);font-weight:600", vt("+{charged} Đã sạc", { charged: m.charged })));
  mono(h(stats, "div", "color:var(--pd-muted);font-weight:600", vt("-{drained} Tiêu hao", { drained: m.drained })));

  // Biểu đồ SVG
  if (m.curve === null) noSeries(body, 150, NO_BB_SERIES);
  else paintBodyBatteryChart(body, m);

  // Pin sự kiện phía dưới (chỉ khi có sự kiện — đã gắn dữ liệu thì không vẽ sự kiện mẫu)
  if (!m.events.length) return;
  const pins = h(body, "div", "display:flex;justify-content:space-between;margin-top:10px;padding-top:8px;border-top:1px solid var(--pd-hair);font-size:11px;color:var(--pd-muted)");
  m.events.forEach((ev) => {
    const pin = h(pins, "div", "display:inline-flex;align-items:center;gap:5px;padding:3px 7px;border-radius:99px;background:var(--pd-card-2)");
    h(pin, "span", `width:7px;height:7px;border-radius:50%;background:${ev.tone}`);
    pin.createEl("b", { text: ev.time });
    pin.appendText(` ${ev.label} (${ev.diff})`);
  });
}

function paintBodyBatteryChart(body: HTMLElement, m: BodyBatteryModel): void {
  const wrap = h(body, "div", "position:relative;width:100%;height:150px;margin-top:6px");
  const svg = wrap.createSvg("svg", {
    attr: {
      viewBox: "0 0 500 160",
      preserveAspectRatio: "none",
      style: "width:100%;height:100%;overflow:visible",
    },
  });

  // Gradient định nghĩa
  const defs = svg.createSvg("defs");
  const grad = defs.createSvg("linearGradient", {
    attr: { id: "bb-curve-grad", x1: "0", y1: "0", x2: "0", y2: "1" },
  });
  grad.createSvg("stop", { attr: { offset: "0%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.35" } });
  grad.createSvg("stop", { attr: { offset: "100%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.0" } });

  // 4 đường kẻ trục giờ
  [50, 160, 280, 400].forEach((x) => {
    svg.createSvg("line", {
      attr: { x1: String(x), y1: "10", x2: String(x), y2: "140", stroke: "var(--pd-hair)", "stroke-dasharray": "3 3" },
    });
  });

  if (m.curve) {
    const pts = m.curve;
    const x = xScale(pts[0].ms, pts[pts.length - 1].ms, 500);
    const y = (v: number) => Math.round(140 - (Math.min(100, Math.max(0, v)) / 100) * 130);
    const line = pts.map((p, i) => `${i ? "L" : "M"} ${x(p.ms)} ${y(p.v)}`).join(" ");
    svg.createSvg("path", { attr: { d: `${line} L ${x(pts[pts.length - 1].ms)} 145 L ${x(pts[0].ms)} 145 Z`, fill: "url(#bb-curve-grad)" } });
    svg.createSvg("path", { attr: { d: line, fill: "none", stroke: "var(--pd-text)", "stroke-width": "2.5", "stroke-linecap": "round" } });
    const top = pts.reduce((a, b) => (b.v > a.v ? b : a));
    const last = pts[pts.length - 1];
    svg.createSvg("circle", { attr: { cx: String(x(top.ms)), cy: String(y(top.v)), r: "4.5", fill: "var(--pd-text)" } });
    svg.createSvg("circle", { attr: { cx: String(x(last.ms)), cy: String(y(last.v)), r: "5", fill: "var(--pd-accent)" } });
    // Nhãn đầu/cuối neo vào trong khung (start/end) để không tràn lề card.
    [pts[0], pts[Math.floor(pts.length / 2)], last].forEach((p, i) => {
      const txt = svg.createSvg("text", {
        attr: { x: String(x(p.ms)), y: "155", fill: "var(--pd-faint)", "font-size": "9.5", "text-anchor": i === 0 ? "start" : i === 2 ? "end" : "middle", "font-family": "var(--font-mono)" },
      });
      txt.textContent = p.t;
    });
    return;
  }

  // Cột Stress nền bên dưới
  const stressBars = [
    { x: 20, y: 95, w: 80, h: 45, fill: "var(--pd-t4)", op: "0.4" },
    { x: 110, y: 70, w: 12, h: 70, fill: "var(--pd-t2)", op: "0.6" },
    { x: 130, y: 60, w: 14, h: 80, fill: "var(--pd-t1)", op: "0.75" },
    { x: 150, y: 40, w: 16, h: 100, fill: "var(--pd-t1)", op: "0.8" },
    { x: 170, y: 50, w: 15, h: 90, fill: "var(--pd-t2)", op: "0.7" },
    { x: 190, y: 80, w: 14, h: 60, fill: "var(--pd-t3)", op: "0.5" },
    { x: 220, y: 105, w: 70, h: 35, fill: "var(--pd-t4)", op: "0.5" },
    { x: 300, y: 55, w: 16, h: 85, fill: "var(--pd-t2)", op: "0.7" },
    { x: 320, y: 35, w: 18, h: 105, fill: "var(--pd-t1)", op: "0.85" },
    { x: 345, y: 65, w: 15, h: 75, fill: "var(--pd-t2)", op: "0.6" },
    { x: 370, y: 85, w: 14, h: 55, fill: "var(--pd-t3)", op: "0.5" },
    { x: 420, y: 100, w: 40, h: 40, fill: "var(--pd-t4)", op: "0.4" },
  ];
  stressBars.forEach((b) => {
    svg.createSvg("rect", {
      attr: { x: String(b.x), y: String(b.y), width: String(b.w), height: String(b.h), fill: b.fill, opacity: b.op, rx: "2" },
    });
  });

  // Đường cong sóng Body Battery
  svg.createSvg("path", {
    attr: {
      d: "M 0 100 Q 50 35, 100 40 T 160 85 T 220 115 T 260 90 T 320 120 T 400 130 T 500 140 L 500 145 L 0 145 Z",
      fill: "url(#bb-curve-grad)",
    },
  });
  svg.createSvg("path", {
    attr: {
      d: "M 0 100 Q 50 35, 100 40 T 160 85 T 220 115 T 260 90 T 320 120 T 400 130 T 500 140",
      fill: "none",
      stroke: "var(--pd-text)",
      "stroke-width": "2.5",
      "stroke-linecap": "round",
    },
  });

  // Điểm đỉnh (Peak)
  svg.createSvg("circle", { attr: { cx: "100", cy: "40", r: "4.5", fill: "var(--pd-text)" } });
  const peakTxt = svg.createSvg("text", {
    attr: { x: "100", y: "28", fill: "var(--pd-text)", "font-size": "11", "font-weight": "700", "text-anchor": "middle", "font-family": "var(--font-mono)" },
  });
  peakTxt.textContent = String(m.peak);

  // Điểm hiện tại (Current)
  svg.createSvg("circle", { attr: { cx: "500", cy: "140", r: "5", fill: "var(--pd-accent)" } });

  // Nhãn giờ
  const hours = [
    { x: 50, t: "00:00" },
    { x: 160, t: "06:00" },
    { x: 280, t: "12:00" },
    { x: 400, t: "18:00" },
  ];
  hours.forEach((hr) => {
    const txt = svg.createSvg("text", {
      attr: { x: String(hr.x), y: "155", fill: "var(--pd-faint)", "font-size": "9.5", "text-anchor": "middle", "font-family": "var(--font-mono)" },
    });
    txt.textContent = hr.t;
  });
}

/* ---------- 2. Hypnogram ---------- */
function paintHypnogram(body: HTMLElement, m: HypnogramModel): void {
  // Hero: Điểm số + qualifier + thời lượng & khung giờ
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px");
  const scoreBox = h(hero, "div", "display:flex;align-items:baseline;gap:10px");
  mono(h(scoreBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", String(m.score)));
  chip(scoreBox, m.qualifier, m.qualifierTone, "text-transform:uppercase");

  const timeBox = h(hero, "div", "font-size:12px;color:var(--pd-muted);text-align:right");
  const timeVal = h(timeBox, "div");
  mono(h(timeVal, "b", "color:var(--pd-text);font-size:14.5px", m.durationStr));
  mono(h(timeBox, "div", "font-size:11px;color:var(--pd-faint)", m.timeRange));

  // Biểu đồ bậc thang 4 tầng
  const st = m.stages;
  if (m.levels === null) {
    const drawn = propBar(body, vt("Tổng cả đêm — Garmin không cung cấp diễn biến theo giờ"), [
      { tone: "var(--pd-t4)", min: st.awake.minutes }, { tone: "var(--pd-t3)", min: st.rem.minutes },
      { tone: "var(--pd-t2)", min: st.light.minutes }, { tone: "var(--pd-t1)", min: st.deep.minutes },
    ]);
    if (!drawn) noSeries(body, 130, NO_SLEEP_SERIES);
  }
  else paintHypnogramChart(body);

  paintHypnogramLegend(body, m);
}

function paintHypnogramChart(body: HTMLElement): void {
  const chart = h(body, "div", "position:relative;width:100%;height:130px;margin-top:8px;display:flex;gap:8px");
  
  // Trục Y
  const yAxis = h(chart, "div", "display:flex;flex-direction:column;justify-content:space-between;font-size:10.5px;color:var(--pd-faint);width:40px;flex:none;text-align:right;padding:4px 0");
  [vt("Thức"), "REM", vt("Nông"), vt("Sâu")].forEach((lbl) => h(yAxis, "span", "", lbl));

  // Khu vực vẽ thanh bậc thang
  const barsWrap = h(chart, "div", "flex:1;height:100%;position:relative");
  const svg = barsWrap.createSvg("svg", {
    attr: {
      viewBox: "0 0 420 130",
      preserveAspectRatio: "none",
      style: "width:100%;height:100%;overflow:visible",
    },
  });

  // 4 đường kẻ ngang
  [14, 48, 82, 116].forEach((y) => {
    svg.createSvg("line", { attr: { x1: "0", y1: String(y), x2: "420", y2: String(y), stroke: "var(--pd-hair)" } });
  });

  // Khối Sâu (Deep) - tầng đáy
  svg.createSvg("rect", { attr: { x: "0", y: "84", width: "55", height: "46", fill: "var(--pd-t1)", opacity: "0.85", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "180", y: "84", width: "45", height: "46", fill: "var(--pd-t1)", opacity: "0.85", rx: "3" } });

  // Khối Nông (Light) - tầng 2
  svg.createSvg("rect", { attr: { x: "55", y: "50", width: "80", height: "80", fill: "var(--pd-t2)", opacity: "0.75", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "225", y: "50", width: "115", height: "80", fill: "var(--pd-t2)", opacity: "0.75", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "385", y: "50", width: "35", height: "80", fill: "var(--pd-t2)", opacity: "0.75", rx: "3" } });

  // Khối REM - tầng 3
  svg.createSvg("rect", { attr: { x: "135", y: "20", width: "45", height: "110", fill: "var(--pd-t3)", opacity: "0.85", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "340", y: "20", width: "45", height: "110", fill: "var(--pd-t3)", opacity: "0.85", rx: "3" } });

  // Vạch Thức (Awake) - gai nhọn đỏ ở đỉnh
  svg.createSvg("rect", { attr: { x: "132", y: "2", width: "4", height: "128", fill: "var(--pd-t4)", rx: "2" } });
  svg.createSvg("rect", { attr: { x: "222", y: "2", width: "4", height: "128", fill: "var(--pd-t4)", rx: "2" } });
  svg.createSvg("rect", { attr: { x: "338", y: "2", width: "4", height: "128", fill: "var(--pd-t4)", rx: "2" } });

}

function paintHypnogramLegend(body: HTMLElement, m: HypnogramModel): void {
  // Legend 4 pha
  const leg = h(body, "div", "display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px;padding-top:10px;border-top:1px solid var(--pd-hair);text-align:center");
  
  const stageDefs = [
    { name: vt("Thức"), tone: "var(--pd-t4)", d: m.stages.awake },
    { name: "REM", tone: "var(--pd-t3)", d: m.stages.rem },
    { name: vt("Nông"), tone: "var(--pd-t2)", d: m.stages.light },
    { name: vt("Sâu"), tone: "var(--pd-t1)", d: m.stages.deep },
  ];

  stageDefs.forEach((st) => {
    const item = h(leg, "div", "display:flex;flex-direction:column;gap:2px");
    const label = h(item, "span", "font-size:10.5px;color:var(--pd-muted);display:flex;align-items:center;justify-content:center;gap:5px");
    h(label, "span", `width:8px;height:8px;border-radius:2px;background:${st.tone}`);
    label.appendText(st.name);

    const valStr = st.d.minutes >= 60 ? `${Math.floor(st.d.minutes / 60)}${unitH()} ${st.d.minutes % 60}${unitM()}` : `${st.d.minutes}${unitM()}`;
    const val = mono(h(item, "span", "font-size:11.5px;font-weight:700;color:var(--pd-text)", valStr));
    h(val, "small", "color:var(--pd-faint);font-weight:400;margin-left:3px", `(${st.d.pct}%)`);
  });
}

/* ---------- 3. Training Readiness Detail ---------- */
function paintReadiness(body: HTMLElement, m: ReadinessModel): void {
  const wrap = h(body, "div", "display:grid;grid-template-columns:130px 1fr;gap:18px;align-items:center");

  // Bên trái: Vòng tròn điểm số SVG + khuyên
  const left = h(wrap, "div", "display:flex;flex-direction:column;align-items:center;text-align:center");
  const circleWrap = h(left, "div", "position:relative;width:105px;height:105px");
  const svg = circleWrap.createSvg("svg", {
    attr: { viewBox: "0 0 100 100", style: "width:100%;height:100%;transform:rotate(-90deg)" },
  });
  svg.createSvg("circle", { attr: { cx: "50", cy: "50", r: "42", fill: "none", stroke: "var(--pd-hair)", "stroke-width": "8" } });

  // Tính stroke-dashoffset: chu vi = 2 * pi * 42 ~= 264
  const strokeLen = 264;
  const pct = Math.max(0, Math.min(100, m.score)) / 100;
  const offset = Math.round(strokeLen * (1 - pct));
  const tone = m.score < 40 ? "var(--pd-bad)" : m.score < 65 ? "var(--pd-warn)" : "var(--pd-ok)";

  svg.createSvg("circle", {
    attr: {
      cx: "50",
      cy: "50",
      r: "42",
      fill: "none",
      stroke: tone,
      "stroke-width": "8",
      "stroke-linecap": "round",
      "stroke-dasharray": String(strokeLen),
      "stroke-dashoffset": String(offset),
    },
  });

  const mid = h(circleWrap, "div", "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center");
  mono(h(mid, "span", `font-size:30px;font-weight:800;line-height:1;color:${tone}`, String(m.score)));
  h(mid, "span", "font-size:11px;font-weight:600;color:var(--pd-muted);margin-top:3px", m.status);

  h(left, "div", "font-size:10.5px;color:var(--pd-faint);margin-top:8px;line-height:1.35", m.advice);

  // Bên phải: 6 yếu tố thành phần
  const factors = h(wrap, "div", "display:flex;flex-direction:column;gap:7px");
  m.factors.forEach((f) => {
    const row = h(factors, "div", "display:flex;align-items:center;justify-content:space-between;font-size:11.5px;padding:4px 8px;background:var(--pd-card-2);border-radius:6px");
    h(row, "span", "color:var(--pd-muted)", f.label);
    
    const valBox = h(row, "div", "font-weight:600;display:flex;align-items:center;gap:6px");
    const tagTones: Record<string, string> = {
      low: "var(--pd-warn)",
      good: "var(--pd-ok)",
      med: "var(--pd-warn)",
      high: "var(--pd-bad)",
    };
    const tTone = tagTones[f.tagClass] || "var(--pd-muted)";
    chip(valBox, f.status, tTone, "font-size:10px");
    if (f.value) {
      mono(h(valBox, "span", "font-size:11.5px", f.value));
    }
  });
}

/* ---------- 4. Training Status 4-Week ---------- */
function paintTrainingStatus(body: HTMLElement, m: TrainingStatusModel): void {
  // Hero: Icon + Tiêu đề + Mô tả
  const hero = h(body, "div", "display:flex;align-items:center;gap:14px;margin-bottom:14px");
  const iconBox = h(hero, "div", "width:40px;height:40px;border-radius:50%;background:color-mix(in srgb, var(--pd-accent) 18%, transparent);display:flex;align-items:center;justify-content:center;color:var(--pd-accent);flex:none");
  icon(iconBox, "trending-up", 20, "color:var(--pd-accent)");

  const titleBlock = h(hero, "div");
  h(titleBlock, "h3", "margin:0;font-size:18px;font-weight:800;color:var(--pd-text)", m.status);
  h(titleBlock, "p", "margin:2px 0 0;font-size:11.5px;color:var(--pd-muted)", m.statusDesc);

  // Thanh dải màu 6 phân đoạn
  const barContainer = h(body, "div", "margin:14px 0");
  const track = h(barContainer, "div", "display:flex;height:10px;border-radius:99px;overflow:hidden;background:var(--pd-card-2);position:relative");

  const segments = [
    { title: vt("Kém"), w: "14%", bg: "var(--pd-faint)" },
    { title: vt("Phục hồi"), w: "14%", bg: "var(--pd-t5)" },
    { title: vt("Duy trì"), w: "22%", bg: "var(--pd-t4)" },
    { title: vt("Hiệu quả"), w: "22%", bg: "var(--pd-t3)" },
    { title: vt("Đạt đỉnh"), w: "14%", bg: "var(--pd-t2)" },
    { title: vt("Vượt xa"), w: "14%", bg: "var(--pd-t1)" },
  ];
  segments.forEach((s) => {
    h(track, "div", `height:100%;width:${s.w};background:${s.bg}`, undefined);
  });

  // Con trỏ
  const ptrWrap = h(barContainer, "div", "position:relative;height:12px;margin-top:4px");
  h(ptrWrap, "div", `position:absolute;top:0;left:${m.pointerPercent}%;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:7px solid var(--pd-accent)`);

  // 3 chỉ số vệ tinh
  const submetrics = h(body, "div", "display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--pd-hair)");
  
  const metrics = [
    { name: "VO2 Max", val: String(m.vo2Max), badge: m.vo2MaxBadge, badgeTone: "var(--pd-ok)" },
    { name: vt("Tải trọng"), val: String(m.load), badge: m.loadBadge, badgeTone: "var(--pd-warn)" },
    { name: vt("HRV 7 ngày"), val: `${m.hrvWeekly} ms`, badge: m.hrvWeeklyBadge, badgeTone: "var(--pd-ok)" },
  ];

  metrics.forEach((met) => {
    const card = h(submetrics, "div", "background:var(--pd-card-2);padding:7px 10px;border-radius:8px");
    h(card, "div", "font-size:11px;color:var(--pd-muted);margin-bottom:2px", met.name);
    const valRow = h(card, "div", "font-size:13px;font-weight:700;color:var(--pd-text);display:flex;align-items:center;justify-content:space-between");
    mono(h(valRow, "span", "", met.val));
    chip(valRow, met.badge, met.badgeTone, "font-size:9.5px");
  });
}

/* ------------------------------------------------------------
   3. Widget Definitions
   ------------------------------------------------------------ */

export const garminBodyBatteryWidget: WidgetDef = {
  type: "garmin-body-battery",
  title: vt("Năng lượng cơ thể (Body Battery)"),
  icon: "zap",
  desc: vt("Đường sóng Body Battery 24h kết hợp các cột Stress và sự kiện phục hồi/tiêu hao"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-body-battery"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Năng lượng cơ thể (Body Battery Timeline)")),
      icon: "zap",
      type: "24H TIMELINE",
      sub: vt("Đường sóng Body Battery kết hợp các cột Stress và sự kiện"),
      cls: "pdw-lp-garmin-bb",
    });

    return bindItems(
      body,
      "garmin-body-battery",
      c,
      ctx,
      () => paintBodyBattery(body, SAMPLE_BODY_BATTERY),
      (items, today) => paintBodyBattery(body, bodyBatteryModel(garminItems("garmin-body-battery", c, items), today))
    );
  },
};

export const garminHypnogramWidget: WidgetDef = {
  type: "garmin-hypnogram",
  title: vt("Giai đoạn giấc ngủ (Hypnogram)"),
  icon: "moon",
  desc: vt("Biểu đồ bậc thang giấc ngủ 4 tầng (Thức, REM, Nông, Sâu) theo thời gian"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-hypnogram"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Giai đoạn giấc ngủ (Garmin Hypnogram)")),
      icon: "moon",
      type: "HYPNOGRAM",
      sub: vt("Biểu đồ bậc thang phân tầng 4 mức theo dòng thời gian thực"),
      cls: "pdw-lp-garmin-hypno",
    });

    return bindItems(
      body,
      "garmin-hypnogram",
      c,
      ctx,
      () => paintHypnogram(body, SAMPLE_HYPNOGRAM),
      (items, today) => paintHypnogram(body, hypnogramModel(garminItems("garmin-hypnogram", c, items), today))
    );
  },
};

export const garminReadinessWidget: WidgetDef = {
  type: "garmin-readiness",
  title: vt("Sẵn sàng luyện tập (Readiness Detail)"),
  icon: "activity",
  desc: vt("Vòng tròn điểm số Sẵn sàng luyện tập kèm chi tiết 6 yếu tố thành phần"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-readiness"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Sẵn sàng luyện tập (Training Readiness Detail)")),
      icon: "activity",
      type: "READINESS 6-FACTOR",
      sub: vt("Vòng tròn điểm số và phân tích 6 yếu tố thành phần"),
      cls: "pdw-lp-garmin-readiness",
    });

    return bindItems(
      body,
      "garmin-readiness",
      c,
      ctx,
      () => paintReadiness(body, SAMPLE_READINESS),
      (items, today) => paintReadiness(body, readinessModel(garminItems("garmin-readiness", c, items), today))
    );
  },
};

export const garminTrainingStatusWidget: WidgetDef = {
  type: "garmin-training-status",
  title: vt("Trạng thái tập luyện (Training Status)"),
  icon: "trending-up",
  desc: vt("Thanh đa phân đoạn 4 tuần (Kém, Phục hồi, Duy trì, Hiệu quả, Đạt đỉnh, Vượt xa) kèm 3 chỉ số vệ tinh"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-training-status"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Trạng thái tập luyện (Training Status 4 Tuần)")),
      icon: "trending-up",
      type: "STATUS & LOAD",
      sub: vt("Đánh giá hiệu quả tập luyện 4 tuần và tải trọng"),
      cls: "pdw-lp-garmin-status",
    });

    return bindItems(
      body,
      "garmin-training-status",
      c,
      ctx,
      () => paintTrainingStatus(body, SAMPLE_TRAINING_STATUS),
      (items, today) => paintTrainingStatus(body, trainingStatusModel(garminItems("garmin-training-status", c, items), today))
    );
  },
};

