import type { WidgetDef } from "../registry";
import { h, lifeCard, str } from "./life-kit";
import { bindItems, sourceFields } from "./life-tracker-pack";
import { garminCap, garminConfig, garminItems } from "../data/garmin-data-spec";
import { SAMPLE_FITNESS_AGE, SAMPLE_VO2_MAX, SAMPLE_INTENSITY, SAMPLE_FLOORS, SAMPLE_HRV } from "./garmin-pack-types";
import type { Vo2MaxModel, IntensityMinutesModel, FloorsModel, HrvModel } from "./garmin-pack-types";
import { WEEKDAY, fitnessAgeModel, vo2MaxModel, intensityMinutesModel, floorsModel, hrvModel } from "./garmin-pack-models";
import { paintFitnessAge } from "./garmin-pack-activity";
import { vt } from "../i18n";

/* ---------- Nhóm 1 · phong cách "Bảng đo": số lớn + một câu + một biểu đồ tuần ---------- */
const CW = 260;
const CH = 90;

/** Hàng số chính: số + đơn vị bên trái, trạng thái bằng chữ bên phải, một dòng phụ bên dưới. */
function statHead(body: HTMLElement, value: string, unit: string, state: string, tone: string, sub: string): void {
  const top = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;gap:8px");
  const n = h(top, "div", "font-size:34px;font-weight:400;letter-spacing:-.03em;line-height:1.1;color:var(--pd-text);font-variant-numeric:tabular-nums", value);
  h(n, "span", "font-size:12px;letter-spacing:0;color:var(--pd-muted);margin-left:4px", unit);
  const st = h(top, "span", `display:inline-flex;align-items:center;gap:5px;font-size:12px;color:${tone};white-space:nowrap`);
  if (/^var\(--pd-(over|ok|warn|bad)\)$/.test(tone)) h(st, "span", `width:6px;height:6px;border-radius:50%;background:${tone};flex:none`);
  st.appendText(state);
  h(body, "div", "font-size:12px;color:var(--pd-muted);margin:2px 0 14px", sub);
}

function chart(body: HTMLElement): SVGSVGElement {
  return body.createSvg("svg", {
    attr: { viewBox: `0 0 ${CW} ${CH + 18}`, style: "width:100%;height:auto;display:block;overflow:visible" },
  });
}

function svgText(svg: SVGSVGElement, x: number, y: number, text: string, fill = "var(--pd-faint)", anchor = "middle"): void {
  const t = svg.createSvg("text", { attr: { x: x.toFixed(1), y: y.toFixed(1), "font-size": "10", fill, "text-anchor": anchor } });
  t.textContent = text;
}

/** Thang dọc [lo, hi] → toạ độ y, chừa 4px trên dưới. */
function yScale(lo: number, hi: number): (v: number) => number {
  const span = hi - lo || 1;
  return (v) => CH - 4 - ((v - lo) / span) * (CH - 8);
}

const xSlot = (n: number) => (i: number): number => (n > 1 ? (i * CW) / (n - 1) : CW);

function dashed(svg: SVGSVGElement, y: number, stroke = "var(--pd-accent)"): void {
  svg.createSvg("line", { attr: { x1: "0", x2: String(CW), y1: y.toFixed(1), y2: y.toFixed(1), stroke, "stroke-dasharray": "2 3" } });
}

/** Đường số liệu + chấm nhấn ở điểm mới nhất. */
function polyline(svg: SVGSVGElement, vals: number[], X: (i: number) => number, Y: (v: number) => number): void {
  if (!vals.length) return;
  svg.createSvg("polyline", {
    attr: { fill: "none", stroke: "var(--pd-text)", "stroke-width": "1.5", points: vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ") },
  });
  const last = vals.length - 1;
  svg.createSvg("circle", { attr: { cx: X(last).toFixed(1), cy: Y(vals[last]).toFixed(1), r: "3.5", fill: "var(--pd-accent)" } });
}

function band(svg: SVGSVGElement, Y: (v: number) => number, lo: number, hi: number): void {
  const top = Math.max(0, Y(hi));
  const bot = Math.min(CH, Y(lo));
  if (bot > top) svg.createSvg("rect", { attr: { x: "0", y: top.toFixed(1), width: String(CW), height: (bot - top).toFixed(1), fill: "var(--pd-text)", "fill-opacity": "0.05" } });
}

function paintVo2Max(body: HTMLElement, m: Vo2MaxModel): void {
  const [tLo, tHi] = m.tierRange;
  statHead(body, String(m.value), vt("ml/kg/phút"), m.statusLabel, m.statusTone, `${m.sport} · ${m.fitnessAgeDesc.split(" · ")[0]}`);
  const hist = m.history.length ? m.history : [m.value];
  const svg = chart(body);
  const Y = yScale(Math.min(...hist, tLo) - 1, Math.max(...hist, tHi) + 1);
  const X = xSlot(hist.length);
  band(svg, Y, tLo, tHi);
  polyline(svg, hist, X, Y);
  svgText(svg, 0, CH + 14, vt("{v0} ngày trước", { v0: hist.length - 1 }), undefined, "start");
  svgText(svg, CW, CH + 14, "nay", undefined, "end");
}

function paintIntensityMinutes(body: HTMLElement, m: IntensityMinutesModel): void {
  const reached = m.totalMinutes >= m.goalMinutes;
  statHead(
    body,
    String(m.totalMinutes),
    vt("/ {goalMinutes} phút tuần", { goalMinutes: m.goalMinutes }),
    reached ? vt("Đạt mục tiêu") : vt("Còn {v0} phút", { v0: m.goalMinutes - m.totalMinutes }),
    reached ? "var(--pd-ok)" : "var(--pd-muted)",
    vt("Hôm nay {todayMinutes} · Mạnh {vigorousMinutes}×2 + Vừa {moderateMinutes}", { todayMinutes: m.todayMinutes, vigorousMinutes: m.vigorousMinutes, moderateMinutes: m.moderateMinutes })
  );
  // Biểu đồ cộng dồn: thấy ngày nào cắt vạch mục tiêu.
  const cum: number[] = [];
  m.daily.forEach((v) => { if (v != null) cum.push((cum[cum.length - 1] ?? 0) + v); });
  const svg = chart(body);
  const Y = yScale(0, Math.max(m.totalMinutes, m.goalMinutes) * 1.1);
  const X = xSlot(7);
  dashed(svg, Y(m.goalMinutes));
  polyline(svg, cum, X, Y);
  const cross = cum.findIndex((c) => c >= m.goalMinutes);
  if (cross >= 0) svgText(svg, X(cross), Y(cum[cross]) - 8, vt("đạt {v0}", { v0: WEEKDAY[(cross + 1) % 7] }), "var(--pd-accent)", cross === 6 ? "end" : "middle");
  for (let i = 0; i < 7; i++) svgText(svg, X(i), CH + 14, WEEKDAY[(i + 1) % 7], undefined, i === 0 ? "start" : i === 6 ? "end" : "middle");
}

function paintFloors(body: HTMLElement, m: FloorsModel): void {
  const hit = m.streak.filter(Boolean).length;
  const n = m.daily.length;
  statHead(
    body,
    String(m.floors),
    vt("tầng hôm nay"),
    vt("{hit}/{n} ngày ≥ {goal}", { hit, n, goal: m.goal }),
    hit === n ? "var(--pd-ok)" : "var(--pd-muted)",
    vt("Xuống {floorsDescended} tầng · leo ≈ {v1} m", { floorsDescended: m.floorsDescended, v1: Math.round(m.metersAscended) })
  );
  const svg = chart(body);
  const vals = n ? m.daily : [m.floors];
  const Y = yScale(0, Math.max(...vals, m.goal) * 1.1);
  const bw = CW / vals.length;
  vals.forEach((v, i) => {
    const y = Y(v);
    svg.createSvg("rect", {
      attr: { x: (i * bw + 3).toFixed(1), y: y.toFixed(1), width: (bw - 6).toFixed(1), height: (CH - 4 - y).toFixed(1), fill: i === vals.length - 1 ? "var(--pd-accent)" : "var(--pd-t4)" },
    });
    svgText(svg, i * bw + bw / 2, CH + 14, m.days[i] ?? "");
  });
  dashed(svg, Y(m.goal));
}

function paintHrv(body: HTMLElement, m: HrvModel): void {
  statHead(body, String(m.lastNight), "ms", m.status, m.statusTone, vt("TB 7 đêm {weeklyAvg} ms · dải chuẩn {baselineLow}–{baselineHigh}", { weeklyAvg: m.weeklyAvg, baselineLow: m.baselineLow, baselineHigh: m.baselineHigh }));
  const vals = m.nights.length ? m.nights : [m.lastNight];
  const svg = chart(body);
  const Y = yScale(Math.min(...vals, m.weeklyAvg) - 5, Math.max(...vals, m.weeklyAvg) + 5);
  const X = xSlot(vals.length);
  band(svg, Y, m.baselineLow, m.baselineHigh);
  dashed(svg, Y(m.weeklyAvg), "var(--pd-muted)");
  polyline(svg, vals, X, Y);
  vals.forEach((_, i) => svgText(svg, X(i), CH + 14, m.days[i] ?? "", undefined, i === 0 ? "start" : i === vals.length - 1 ? "end" : "middle"));
}

export const garminVo2MaxWidget: WidgetDef = {
  type: "garmin-vo2max",
  title: vt("VO2 Max khi chạy"),
  icon: "activity",
  desc: vt("VO2 Max hiện tại, hạng thể lực Cooper và đường VO2 theo ngày so với dải của hạng"),
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-vo2max"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("VO2 Max khi chạy")),
      icon: "activity",
      type: "VO2 MAX",
      sub: vt("Dung tích oxy tối đa & Thể lực tim mạch"),
      cls: "pdw-lp-garmin-vo2",
    });

    return bindItems(
      body,
      "garmin-vo2max",
      c,
      ctx,
      () => paintVo2Max(body, SAMPLE_VO2_MAX),
      (items, today) => paintVo2Max(body, vo2MaxModel(garminItems("garmin-vo2max", c, items), today))
    );
  },
};

export const garminIntensityMinutesWidget: WidgetDef = {
  type: "garmin-intensity-minutes",
  title: vt("Số phút cường độ"),
  icon: "zap",
  desc: vt("Tổng phút cường độ tuần (Mạnh tính ×2), đường cộng dồn T2–CN cắt vạch mục tiêu tuần"),
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-intensity-minutes"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Số phút cường độ")),
      icon: "zap",
      type: "INTENSITY",
      sub: vt("Phút vận động Vừa (1x) & Mạnh (2x) trong tuần"),
      cls: "pdw-lp-garmin-int",
    });

    return bindItems(
      body,
      "garmin-intensity-minutes",
      c,
      ctx,
      () => paintIntensityMinutes(body, SAMPLE_INTENSITY),
      (items, today) => paintIntensityMinutes(body, intensityMinutesModel(garminItems("garmin-intensity-minutes", c, items), today))
    );
  },
};

export const garminFloorsWidget: WidgetDef = {
  type: "garmin-floors",
  title: vt("Số tầng leo"),
  icon: "trending-up",
  desc: vt("Số tầng leo hôm nay, cột 7 ngày gần nhất so với mốc mục tiêu mỗi ngày"),
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-floors"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Số tầng leo")),
      icon: "trending-up",
      type: "FLOORS",
      sub: vt("Số tầng leo lên, đi xuống & Chuỗi 7 ngày"),
      cls: "pdw-lp-garmin-floors",
    });

    return bindItems(
      body,
      "garmin-floors",
      c,
      ctx,
      () => paintFloors(body, SAMPLE_FLOORS),
      (items, today) => paintFloors(body, floorsModel(garminItems("garmin-floors", c, items), today))
    );
  },
};

export const garminHrvWidget: WidgetDef = {
  type: "garmin-hrv",
  title: vt("Biến thiên nhịp tim (HRV)"),
  icon: "heart",
  desc: vt("HRV đêm qua, đường 7 đêm gần nhất so với trung bình tuần và dải chuẩn cá nhân"),
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-hrv"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Biến thiên nhịp tim (HRV)")),
      icon: "heart",
      type: "HRV STATUS",
      sub: vt("Chỉ số đêm qua, TB 7 ngày & Dải baseline"),
      cls: "pdw-lp-garmin-hrv",
    });

    return bindItems(
      body,
      "garmin-hrv",
      c,
      ctx,
      () => paintHrv(body, SAMPLE_HRV),
      (items, today) => paintHrv(body, hrvModel(garminItems("garmin-hrv", c, items), today))
    );
  },
};

export const garminFitnessAgeWidget: WidgetDef = {
  type: "garmin-fitness-age",
  title: vt("Tuổi thể chất & Thành phần cơ thể"),
  icon: "heart-pulse",
  desc: vt("Tuổi thể chất, thanh trượt mục tiêu và 3 đòn bẩy cải thiện sức khỏe"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-fitness-age"),
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, vt("Tuổi thể chất & Thành phần cơ thể")),
      icon: "heart-pulse",
      type: "FITNESS AGE",
      sub: vt("Ước tính tuổi sinh học theo vận động và chỉ số cơ thể"),
      cls: "pdw-lp-garmin-fit",
    });

    return bindItems(
      body,
      "garmin-fitness-age",
      c,
      ctx,
      () => paintFitnessAge(body, SAMPLE_FITNESS_AGE),
      (items, today) => paintFitnessAge(body, fitnessAgeModel(garminItems("garmin-fitness-age", c, items), today))
    );
  },
};
