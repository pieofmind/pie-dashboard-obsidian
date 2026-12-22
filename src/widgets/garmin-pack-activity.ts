import { formatEn } from "../data/format-number";
import type { WidgetDef } from "../registry";
import { h, lifeCard, mono, chip, str } from "./life-kit";
import { bindItems, sourceFields } from "./life-tracker-pack";
import { garminCap, garminConfig, garminItems } from "../data/garmin-data-spec";
import { SAMPLE_CALORIES_SPLIT, SAMPLE_STEPS_FLOW, SAMPLE_STRESS } from "./garmin-pack-types";
import type { CaloriesSplitModel, StepsFlowModel, StressModel, FitnessAgeModel } from "./garmin-pack-types";
import { NO_STRESS_SERIES, noSeries, propBar, caloriesSplitModel, stepsFlowModel, stressModel } from "./garmin-pack-models";
import { vt } from "../i18n";

/* ---------- 5. Calo bị đốt cháy (Calorie Split) ---------- */
function paintCalories(body: HTMLElement, m: CaloriesSplitModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px");
  const totBox = h(hero, "div");
  mono(h(totBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", formatEn(m.total)));
  h(totBox, "span", "font-size:13px;font-weight:500;color:var(--pd-muted);margin-left:4px", "kcal");

  const pctTone = m.goalPct >= 100 ? "var(--pd-ok)" : "var(--pd-warn)";
  chip(hero, vt("{goalPct}% Mục tiêu", { goalPct: m.goalPct }), pctTone, "font-size:11px;font-weight:700");

  // Thanh phân đoạn kép
  const track = h(body, "div", "height:12px;border-radius:99px;display:flex;overflow:hidden;background:var(--pd-card-2);margin:8px 0 14px;border:1px solid var(--pd-hair)");
  h(track, "div", `height:100%;width:${m.activePct}%;background:var(--pd-accent)`);
  h(track, "div", `height:100%;width:${m.restingPct}%;background:var(--pd-t4)`);

  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(2,1fr);gap:10px");
  
  // Card Active
  const c1 = h(grid, "div", "background:var(--pd-card-2);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);padding:9px 12px;display:flex;flex-direction:column;gap:3px");
  const h1 = h(c1, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted)");
  h(h1, "span", "width:8px;height:8px;border-radius:50%;background:var(--pd-accent)");
  h1.appendText(vt("Hoạt động (Active)"));
  const v1 = h(c1, "div", "font-size:17px;font-weight:800;color:var(--pd-text)");
  mono(v1).appendText(String(m.active));
  h(v1, "small", "font-size:11px;font-weight:400;color:var(--pd-muted);margin-left:4px", "kcal");
  h(c1, "div", "font-size:10.5px;color:var(--pd-faint)", vt("Cardio, chạy & bước chân"));

  // Card Resting
  const c2 = h(grid, "div", "background:var(--pd-card-2);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);padding:9px 12px;display:flex;flex-direction:column;gap:3px");
  const h2 = h(c2, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted)");
  h(h2, "span", "width:8px;height:8px;border-radius:50%;background:var(--pd-t4)");
  h2.appendText(vt("Nghỉ ngơi (Resting)"));
  const v2 = h(c2, "div", "font-size:17px;font-weight:800;color:var(--pd-text)");
  mono(v2).appendText(formatEn(m.resting));
  h(v2, "small", "font-size:11px;font-weight:400;color:var(--pd-muted);margin-left:4px", "kcal");
  h(c2, "div", "font-size:10.5px;color:var(--pd-faint)", vt("Trao đổi chất cơ bản BMR"));
}

/* ---------- 6. Bước chân & Tích lũy trong ngày ---------- */
function paintStepsFlow(body: HTMLElement, m: StepsFlowModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px");
  const valBox = h(hero, "div", "display:flex;align-items:baseline;gap:8px");
  mono(h(valBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", formatEn(m.total)));
  mono(h(valBox, "span", "font-size:12px;color:var(--pd-muted)", `/ ${formatEn(m.goal)}`));

  const mult = m.goal > 0 ? Math.round((m.total / m.goal) * 10) / 10 : 1;
  h(hero, "span", "font-size:11px;font-weight:700;padding:2px 8px;border-radius:4px;background:color-mix(in srgb, var(--pd-accent) 15%, transparent);color:var(--pd-accent)", vt("{distKm} km · {mult}x Mục tiêu", { distKm: m.distKm, mult }));

  // Biểu đồ SVG đường tích lũy
  const wrap = h(body, "div", "position:relative;width:100%;height:120px;margin-top:4px");
  const svg = wrap.createSvg("svg", {
    attr: { viewBox: "0 0 420 120", preserveAspectRatio: "none", style: "width:100%;height:100%;overflow:visible" },
  });

  const defs = svg.createSvg("defs");
  const grad = defs.createSvg("linearGradient", {
    attr: { id: "step-flow-grad", x1: "0", y1: "0", x2: "0", y2: "1" },
  });
  grad.createSvg("stop", { attr: { offset: "0%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.3" } });
  grad.createSvg("stop", { attr: { offset: "100%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.0" } });

  // Vạch mục tiêu
  svg.createSvg("line", {
    attr: { x1: "0", y1: "75", x2: "420", y2: "75", stroke: "var(--pd-faint)", "stroke-dasharray": "4 4", "stroke-width": "1.2" },
  });
  const goalTxt = svg.createSvg("text", {
    attr: { x: "415", y: "70", fill: "var(--pd-faint)", "font-size": "9.5", "text-anchor": "end", "font-family": "var(--font-mono)" },
  });
  goalTxt.textContent = vt("Mục tiêu: {v0}", { v0: formatEn(m.goal) });

  // Đường cong bước lũy kế
  svg.createSvg("path", {
    attr: {
      d: "M 0 115 Q 60 115, 100 110 T 140 90 T 200 45 T 280 40 T 360 20 T 420 12 L 420 120 L 0 120 Z",
      fill: "url(#step-flow-grad)",
    },
  });
  svg.createSvg("path", {
    attr: {
      d: "M 0 115 Q 60 115, 100 110 T 140 90 T 200 45 T 280 40 T 360 20 T 420 12",
      fill: "none",
      stroke: "var(--pd-accent)",
      "stroke-width": "2.5",
      "stroke-linecap": "round",
    },
  });

  svg.createSvg("circle", { attr: { cx: "160", cy: "75", r: "3.5", fill: "var(--pd-text)", stroke: "var(--pd-accent)", "stroke-width": "2" } });
  svg.createSvg("circle", { attr: { cx: "420", cy: "12", r: "5", fill: "var(--pd-accent)" } });

  // Hàng streak checkmark 7 ngày
  const streakRow = h(body, "div", "display:flex;align-items:center;justify-content:space-between;margin-top:12px;padding-top:10px;border-top:1px solid var(--pd-hair)");
  const daysBox = h(streakRow, "div", "display:flex;gap:6px");
  m.streakWeek.forEach((d) => {
    const dItem = h(daysBox, "div", "display:flex;flex-direction:column;align-items:center;gap:3px");
    h(dItem, "div", "width:20px;height:20px;border-radius:50%;background:color-mix(in srgb, var(--pd-ok) 20%, transparent);color:var(--pd-ok);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800", "✓");
    h(dItem, "span", "font-size:9.5px;color:var(--pd-faint);font-weight:600", d.day);
  });

  const sumBox = h(streakRow, "div", "font-size:11px;color:var(--pd-muted);text-align:right");
  const cLine = h(sumBox, "div");
  cLine.appendText(vt("Chuỗi: "));
  mono(h(cLine, "b", "color:var(--pd-ok)", vt("{currentStreak} ngày", { currentStreak: m.currentStreak })));
  const rLine = h(sumBox, "div", "font-size:10px;color:var(--pd-faint)");
  rLine.appendText(vt("Kỷ lục: "));
  mono(h(rLine, "b", "color:var(--pd-text)", vt("{recordStreak} ngày", { recordStreak: m.recordStreak })));
}

/* ---------- 7. All-Day Stress 24h ---------- */
function paintStress(body: HTMLElement, m: StressModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px");
  const scBox = h(hero, "div", "display:flex;align-items:baseline;gap:8px");
  mono(h(scBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", String(m.avg)));
  h(scBox, "span", "font-size:11px;font-weight:700;padding:2px 7px;border-radius:4px;background:color-mix(in srgb, var(--pd-accent) 15%, transparent);color:var(--pd-accent)", m.qualifier);
  h(hero, "span", "font-size:11px;color:var(--pd-muted)", "0:00 → 24:00");

  // SVG Cột stress 24h
  if (m.bars === null) {
    const tones = ["var(--pd-t4)", "var(--pd-t3)", "var(--pd-t2)", "var(--pd-t1)"];
    const drawn = propBar(body, vt("Tổng cả ngày — Garmin không cung cấp diễn biến theo giờ"), (m.zoneMin ?? [0, 0, 0, 0]).map((min, i) => ({ tone: tones[i], min })));
    if (!drawn) noSeries(body, 110, NO_STRESS_SERIES);
  }
  else paintStressChart(body);
  paintStressZones(body, m);
}

function paintStressChart(body: HTMLElement): void {
  const wrap = h(body, "div", "position:relative;width:100%;height:110px;margin:4px 0");
  const svg = wrap.createSvg("svg", {
    attr: { viewBox: "0 0 420 110", preserveAspectRatio: "none", style: "width:100%;height:100%;overflow:visible" },
  });

  [20, 50, 80].forEach((y) => {
    svg.createSvg("line", { attr: { x1: "0", y1: String(y), x2: "420", y2: String(y), stroke: "var(--pd-hair)" } });
  });

  const bars = [
    { x: 10, y: 80, h: 28, fill: "var(--pd-t4)" },
    { x: 25, y: 85, h: 23, fill: "var(--pd-t4)" },
    { x: 40, y: 75, h: 33, fill: "var(--pd-t4)" },
    { x: 55, y: 82, h: 26, fill: "var(--pd-t4)" },
    { x: 70, y: 90, h: 18, fill: "var(--pd-t4)" },
    { x: 100, y: 55, h: 53, fill: "var(--pd-t3)" },
    { x: 115, y: 45, h: 63, fill: "var(--pd-t2)" },
    { x: 130, y: 30, h: 78, fill: "var(--pd-t1)" },
    { x: 145, y: 40, h: 68, fill: "var(--pd-t2)" },
    { x: 160, y: 60, h: 48, fill: "var(--pd-t3)" },
    { x: 190, y: 85, h: 23, fill: "var(--pd-t4)" },
    { x: 205, y: 80, h: 28, fill: "var(--pd-t4)" },
    { x: 220, y: 88, h: 20, fill: "var(--pd-t4)" },
    { x: 250, y: 45, h: 63, fill: "var(--pd-t2)" },
    { x: 265, y: 25, h: 83, fill: "var(--pd-t1)" },
    { x: 280, y: 35, h: 73, fill: "var(--pd-t1)" },
    { x: 295, y: 50, h: 58, fill: "var(--pd-t2)" },
    { x: 310, y: 65, h: 43, fill: "var(--pd-t3)" },
    { x: 340, y: 85, h: 23, fill: "var(--pd-t4)" },
    { x: 360, y: 80, h: 28, fill: "var(--pd-t4)" },
    { x: 380, y: 90, h: 18, fill: "var(--pd-t4)" },
    { x: 400, y: 85, h: 23, fill: "var(--pd-t4)" },
  ];
  bars.forEach((b) => {
    svg.createSvg("rect", { attr: { x: String(b.x), y: String(b.y), width: "8", height: String(b.h), fill: b.fill, rx: "2" } });
  });

}

function paintStressZones(body: HTMLElement, m: StressModel): void {
  // Phân bổ thời lượng
  const bdown = h(body, "div", "display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--pd-hair);text-align:center");
  const zones = [
    { name: vt("Nghỉ"), val: m.restTime, tone: "var(--pd-t4)" },
    { name: vt("Thấp"), val: m.lowTime, tone: "var(--pd-t3)" },
    { name: vt("Vừa"), val: m.medTime, tone: "var(--pd-t2)" },
    { name: "Cao", val: m.highTime, tone: "var(--pd-t1)" },
  ];
  zones.forEach((z) => {
    const item = h(bdown, "div", "display:flex;flex-direction:column;gap:2px");
    const lbl = h(item, "span", "font-size:10px;color:var(--pd-muted);display:flex;align-items:center;justify-content:center;gap:4px");
    h(lbl, "span", `width:7px;height:7px;border-radius:2px;background:${z.tone}`);
    lbl.appendText(z.name);
    mono(h(item, "span", "font-size:11.5px;font-weight:700;color:var(--pd-text)", z.val));
  });
}

/* ---------- 8. Tuổi thể chất & Thành phần cơ thể ---------- */
export function paintFitnessAge(body: HTMLElement, m: FitnessAgeModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px");
  const ageBox = h(hero, "div", "display:flex;align-items:baseline;gap:8px");
  mono(h(ageBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", String(m.fitnessAge)));
  const rAge = h(ageBox, "span", "font-size:12px;color:var(--pd-muted)");
  rAge.appendText(vt("Tuổi của bạn: "));
  mono(h(rAge, "b", "color:var(--pd-text)", String(m.actualAge)));

  chip(hero, vt("Mục tiêu: {targetAge}", { targetAge: m.targetAge }), "var(--pd-ok)", "font-size:11px;font-weight:700");

  // Thanh trượt tuổi
  const track = h(body, "div", "position:relative;height:8px;background:var(--pd-card-2);border-radius:99px;margin:10px 0 14px");
  h(track, "div", "height:100%;width:75%;background:linear-gradient(90deg, var(--pd-t4) 0%, var(--pd-accent) 70%, var(--pd-t1) 100%);border-radius:99px");
  h(track, "div", "position:absolute;top:50%;left:75%;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:50%;background:var(--pd-text);border:3px solid var(--pd-accent)");

  const drivers = h(body, "div", "display:flex;flex-direction:column;gap:6px");
  const rows = [
    { name: vt("Tỷ lệ mỡ cơ thể"), val: `${m.bodyFat}%`, sub: vt("Cần giảm < 20%"), subTone: "var(--pd-warn)" },
    { name: vt("Số phút cường độ"), val: `${m.intensityMin} / 150p`, sub: vt("Xuất sắc"), subTone: "var(--pd-ok)" },
    { name: vt("Chỉ số BMI"), val: String(m.bmi), sub: vt("Mục tiêu: 24.0"), subTone: "var(--pd-muted)" },
  ];
  rows.forEach((r) => {
    const row = h(drivers, "div", "display:flex;align-items:center;justify-content:space-between;padding:5px 8px;background:var(--pd-card-2);border-radius:6px;font-size:11.5px");
    h(row, "span", "color:var(--pd-muted)", r.name);
    const vBox = h(row, "div", "font-weight:600;display:flex;align-items:center;gap:6px");
    mono(h(vBox, "span", "", r.val));
    h(vBox, "small", `font-size:10px;color:${r.subTone}`, r.sub);
  });
}

export const garminCaloriesWidget: WidgetDef = {
  type: "garmin-calories",
  title: vt("Calo bị đốt cháy (Calorie Split)"),
  icon: "flame",
  desc: vt("Phân tách Calo Hoạt động và Calo Nghỉ ngơi kèm thanh phân đoạn kép"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-calories"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Calo bị đốt cháy (Calorie Split)")),
      icon: "flame",
      type: "CALORIE DUAL",
      sub: vt("Phân bổ Calo Hoạt động và Calo Nghỉ ngơi BMR"),
      cls: "pdw-lp-garmin-cal",
    });

    return bindItems(
      body,
      "garmin-calories",
      c,
      ctx,
      () => paintCalories(body, SAMPLE_CALORIES_SPLIT),
      (items, today) => paintCalories(body, caloriesSplitModel(garminItems("garmin-calories", c, items), today))
    );
  },
};

export const garminStepsFlowWidget: WidgetDef = {
  type: "garmin-steps-flow",
  title: vt("Bước chân & Tích lũy trong ngày"),
  icon: "footprints",
  desc: vt("Đường tích lũy bước trong ngày cắt qua vạch mục tiêu kèm chuỗi streak 7 ngày"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-steps-flow"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Bước chân & Tích lũy trong ngày")),
      icon: "footprints",
      type: "INTRADAY FLOW",
      sub: vt("Tiến trình bước tích lũy theo giờ kèm chuỗi hoàn thành 7 ngày"),
      cls: "pdw-lp-garmin-steps-flow",
    });

    return bindItems(
      body,
      "garmin-steps-flow",
      c,
      ctx,
      () => paintStepsFlow(body, SAMPLE_STEPS_FLOW),
      (items, today) => paintStepsFlow(body, stepsFlowModel(garminItems("garmin-steps-flow", c, items), today))
    );
  },
};

export const garminStressWidget: WidgetDef = {
  type: "garmin-stress",
  title: vt("Mức độ căng thẳng cả ngày (All-Day Stress)"),
  icon: "smile",
  desc: vt("Biểu đồ cột Stress 24h phân tầng 4 mức kèm phân bổ thời lượng"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-stress"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Mức độ căng thẳng cả ngày (All-Day Stress)")),
      icon: "smile",
      type: "24H STRESS",
      sub: vt("Điểm số căng thẳng và biểu đồ cột phân bố 24 giờ"),
      cls: "pdw-lp-garmin-stress",
    });

    return bindItems(
      body,
      "garmin-stress",
      c,
      ctx,
      () => paintStress(body, SAMPLE_STRESS),
      (items, today) => paintStress(body, stressModel(garminItems("garmin-stress", c, items), today))
    );
  },
};

