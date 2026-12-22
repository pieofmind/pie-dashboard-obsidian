import type { WidgetDef } from "../registry";
import { chip, deltaChip, h, icon, lifeCard, list, mono, num, str } from "./life-kit";
import { bindItems, empty, sourceFields } from "./life-tracker-pack";
import { LIFE_DATA, lifeConfig } from "../data/life-data-spec";
import * as M from "./life-models";
import { formatCompact } from "../data/format-number";
import { vt, monthShort } from "../i18n";

/* ============================================================
   Life more pack — 10 widget còn lại của gallery Personal Life:
   wHeartRate/wSteps/wWeight/wBudget/wSavingsGoal/wNetWorth/
   wBills/wReading/wGratitude/wEnergy (style chép nguyên prototype).
   Cùng hợp đồng dữ liệu với life-tracker-pack: chưa gắn nguồn →
   số mẫu prototype; gắn rồi mà rỗng → dòng trống; lỗi → lỗi thật.
   ============================================================ */

const dp = (c: Record<string, unknown>) => str(c.dateProp, "date");
const TAU = Math.PI * 2;

function svgIn(parent: HTMLElement, w: number, hgt: number, style: string): SVGSVGElement {
  const s = parent.createSvg("svg", { attr: { viewBox: `0 0 ${w} ${hgt}` } });
  s.setAttribute("style", style);
  return s;
}
function svgEl(parent: SVGElement, tag: keyof SVGElementTagNameMap, attr: Record<string, string | number>, text?: string): SVGElement {
  const e = parent.createSvg(tag, { attr });
  if (text !== undefined) e.textContent = text;
  return e;
}
const pts2d = (p: [number, number][]) => p.map((x) => x.map((n) => n.toFixed(1)).join(" ")).join(" L ");

/** miniSpark() của prototype (76×26). */
function miniSpark(parent: HTMLElement, vals: number[], color: string): void {
  const w = 76;
  const hh = 26;
  if (vals.length < 2) return;
  const mn = Math.min(...vals);
  const r = Math.max(...vals) - mn || 1;
  const p = vals.map((v, i) => [(i / (vals.length - 1)) * w, hh - ((v - mn) / r) * (hh - 3) - 1.5] as [number, number]);
  const s = svgIn(parent, w, hh, "width:76px;height:26px;overflow:visible");
  svgEl(s, "path", { d: `M ${p[0][0].toFixed(1)} ${hh} L ${pts2d(p)} L ${w} ${hh} Z`, fill: color, opacity: ".13" });
  svgEl(s, "path", { d: `M ${pts2d(p)}`, fill: "none", stroke: color, "stroke-width": 1.7 });
}

/** Nhãn mono nhỏ (9.5px) như "Thời gian trong vùng nhịp". */
const eyebrow = (parent: HTMLElement, text: string, style = "margin-bottom:9px") =>
  h(parent, "div", `font-size:9.5px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;color:var(--pd-faint);${style}`, text);

/** Số lớn mono + đơn vị nhỏ. */
function bigNum(parent: HTMLElement, value: string, unit: string, size = 26): HTMLElement {
  const b = mono(h(parent, "span", `font-size:${size}px;font-weight:800`, value));
  if (unit) h(b, "span", "font-size:12px;color:var(--pd-muted)", unit);
  return b;
}

/** Biểu đồ đường + vùng (cân nặng / tài sản) — đúng hình học prototype 300×150. */
function lineArea(body: HTMLElement, vals: number[], o: { pL: number; pR: number; pad: (mn: number, mx: number) => [number, number]; goal?: number; labels?: { i: number; text: string }[] }): void {
  const W = 300;
  const H = 150;
  const pB = 20;
  const pT = 14;
  const [mn, mx] = o.pad(Math.min(...vals, o.goal ?? Infinity), Math.max(...vals));
  const r = mx - mn || 1;
  const n = Math.max(1, vals.length - 1);
  const px = (i: number) => o.pL + (i / n) * (W - o.pL - o.pR);
  const py = (v: number) => H - pB - ((v - mn) / r) * (H - pB - pT);
  const p = vals.map((v, i) => [px(i), py(v)] as [number, number]);
  const s = svgIn(body, W, H, "width:100%;height:auto;overflow:visible");
  (o.labels ?? []).forEach((l) => svgEl(s, "text", { x: px(l.i).toFixed(1), y: H - 6, "text-anchor": "middle", "font-size": 9, fill: "var(--pd-muted)", "font-family": "var(--font-mono)" }, l.text));
  if (o.goal !== undefined) {
    const gy = py(o.goal);
    svgEl(s, "line", { x1: o.pL, y1: gy.toFixed(1), x2: W - o.pR, y2: gy.toFixed(1), stroke: "var(--pd-accent)", "stroke-width": 1.5, "stroke-dasharray": "4 3" });
    svgEl(s, "text", { x: W - o.pR + 4, y: (gy + 3).toFixed(1), "font-size": 9, fill: "var(--pd-accent)", "font-family": "var(--font-mono)" }, `${o.goal}kg`);
  }
  svgEl(s, "path", { d: `M ${px(0).toFixed(1)} ${H - pB} L ${pts2d(p)} L ${px(vals.length - 1).toFixed(1)} ${H - pB} Z`, fill: "var(--pd-accent)", opacity: ".12" });
  svgEl(s, "path", { d: `M ${pts2d(p)}`, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 2.2, "stroke-linejoin": "round" });
  const last = p[p.length - 1];
  svgEl(s, "circle", { cx: last[0].toFixed(1), cy: last[1].toFixed(1), r: 3.5, fill: "var(--pd-accent)", stroke: "var(--pd-card-bg)", "stroke-width": 2 });
}

const fmtSigned = (n: number, unit: string) => `${n > 0 ? "+" : n < 0 ? "-" : "±"}${Math.abs(Math.round(n * 10) / 10)}${unit}`;

/* ---------- 1. Nhịp tim ---------- */
const ZONE_COLORS = ["var(--pd-t5)", "var(--pd-t4)", "var(--pd-t3)", "var(--pd-t2)", "var(--pd-t1)"];
function paintHeart(body: HTMLElement, m: M.HeartModel): void {
  const top = h(body, "div", "display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:14px");
  const left = h(top, "div");
  mono(h(left, "span", "font-size:32px;font-weight:800", String(m.rest)));
  h(left, "span", "font-size:12px;color:var(--pd-muted);margin-left:3px", vt("bpm nghỉ"));
  if (m.delta !== null) deltaChip(h(left, "div", "margin-top:4px"), fmtSigned(m.delta, " bpm"), m.delta > 0 ? "up" : "down", m.delta <= 0);
  miniSpark(top, m.spark, "var(--pd-accent)");
  if (!m.zones.length) return;
  eyebrow(body, vt("Thời gian trong vùng nhịp"));
  const zmax = Math.max(1, ...m.zones.map((z) => z.minutes));
  m.zones.forEach((z, i) => {
    const row = h(body, "div", "display:flex;align-items:center;gap:9px;font-size:11.5px;margin-bottom:8px");
    h(row, "span", "width:46px;color:var(--pd-muted)", z.label);
    const track = h(row, "span", "flex:1;height:8px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
    h(track, "span", `display:block;height:100%;width:${((z.minutes / zmax) * 100).toFixed(0)}%;background:${ZONE_COLORS[i % ZONE_COLORS.length]};border-radius:99px`);
    mono(h(row, "b", "width:36px;text-align:right", `${z.minutes}p`));
  });
}
export const heartRateWidget: WidgetDef = {
  type: "life-heart",
  title: vt("Nhịp tim"),
  icon: "heart",
  desc: vt("Nhịp nghỉ + phân bố thời gian theo vùng"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-heart"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-heart", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Nhịp tim")), icon: "heart", type: vt("Nhịp tim"), sub: vt("Nhịp nghỉ + phân bố thời gian theo vùng"), cls: "pdw-lp-heart" });
    return bindItems(body, "life-heart", c, ctx, () => paintHeart(body, M.SAMPLE_HEART), (items) => {
      const zones = M.parsePropLabels(c.zones || vt("hr_rest:Nghỉ, hr_light:Nhẹ, hr_cardio:Cardio, hr_peak:Đỉnh"));
      const m = M.heartModel(items, { dateProp: dp(c), restProp: str(c.restProp, "heart_rest"), zones });
      if (!m) return empty(body, vt("Chưa có số đo nhịp nghỉ"));
      paintHeart(body, m);
    });
  },
};

/* ---------- 2. Số bước ---------- */
function paintSteps(body: HTMLElement, m: M.StepsModel): void {
  const row = h(body, "div", "display:flex;align-items:center;gap:16px");
  const cx = 64;
  const cy = 64;
  const R = 48;
  const C = TAU * R;
  const len = Math.min(m.today / Math.max(1, m.goal), 1) * C;
  const s = svgIn(row, 128, 128, "width:118px;height:118px;flex:0 0 auto");
  svgEl(s, "circle", { cx, cy, r: R, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 13 });
  svgEl(s, "circle", { cx, cy, r: R, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 13, "stroke-linecap": "round", "stroke-dasharray": `${len.toFixed(1)} ${(C - len).toFixed(1)}`, transform: `rotate(-90 ${cx} ${cy})` });
  svgEl(s, "text", { x: cx, y: cy - 2, "text-anchor": "middle", "font-size": 20, "font-weight": 800, "font-family": "var(--font-mono)", fill: "var(--pd-text)" }, `${(m.today / 1000).toFixed(1)}K`);
  svgEl(s, "text", { x: cx, y: cy + 15, "text-anchor": "middle", "font-size": 9, fill: "var(--pd-muted)" }, vt("/ {v0}K bước", { v0: Math.round(m.goal / 100) / 10 }));
  const bars = h(row, "div", "flex:1;display:flex;align-items:flex-end;gap:5px;height:96px");
  const mx = Math.max(1, ...m.week.map((d) => d.steps));
  m.week.forEach((d) => {
    const col = h(bars, "div", "flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;justify-content:flex-end");
    h(col, "div", `width:64%;height:${((d.steps / mx) * 78).toFixed(0)}px;background:${d.steps >= m.goal ? "var(--pd-accent)" : "color-mix(in srgb,var(--pd-accent) 40%,transparent)"};border-radius:calc(3 * var(--pd-ru))`);
    h(col, "span", "font-size:9px;color:var(--pd-faint);font-family:var(--font-mono)", d.label);
  });
}
export const stepsWidget: WidgetDef = {
  type: "life-steps",
  title: vt("Số bước hôm nay"),
  icon: "footprints",
  desc: vt("Vòng tiến độ hôm nay + cột 7 ngày"),
  defaultSize: { w: 8, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-steps"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "goal", label: vt("Mục tiêu bước/ngày"), type: "number", placeholder: "10000" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-steps", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Số bước hôm nay")), icon: "footprints", type: vt("Bước chân"), sub: vt("Vòng tiến độ hôm nay + cột 7 ngày"), cls: "pdw-lp-steps" });
    return bindItems(body, "life-steps", c, ctx, () => paintSteps(body, M.SAMPLE_STEPS), (items, today) =>
      paintSteps(body, M.stepsModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "steps"), goal: Math.max(1, num(c.goal, 10000)) }))
    );
  },
};

/* ---------- 3. Cân nặng ---------- */
function paintWeight(body: HTMLElement, m: M.WeightModel): void {
  const last = m.values[m.values.length - 1];
  const top = h(body, "div", "display:flex;align-items:baseline;gap:8px;margin-bottom:8px");
  bigNum(top, (Math.round(last * 10) / 10).toFixed(1), "kg");
  const d = last - m.values[0];
  deltaChip(top, fmtSigned(d, " kg"), d > 0 ? "up" : "down", d <= 0);
  lineArea(body, m.values, { pL: 12, pR: 34, goal: m.goal, pad: (mn, mx) => [mn - 0.6, mx + 0.6] });
  const left = Math.round(Math.abs(last - m.goal) * 10) / 10;
  const foot = h(body, "div", "font-size:11px;color:var(--pd-muted);margin-top:4px");
  if (left === 0) foot.setText(vt("Đã đạt mục tiêu"));
  else {
    foot.appendText(vt("Còn "));
    h(foot, "b", "color:var(--pd-text)", `${left} kg`);
    foot.appendText(vt(" để đạt mục tiêu"));
  }
}
export const weightWidget: WidgetDef = {
  type: "life-weight",
  title: vt("Cân nặng"),
  icon: "trending-up",
  desc: vt("Đường xu hướng + vạch mục tiêu"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-weight"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "goal", label: vt("Mục tiêu (kg)"), type: "number", placeholder: "68" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-weight", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Cân nặng")), icon: "trending-up", type: vt("Cân nặng"), sub: vt("Đường xu hướng + vạch mục tiêu"), cls: "pdw-lp-weight" });
    return bindItems(body, "life-weight", c, ctx, () => paintWeight(body, M.SAMPLE_WEIGHT), (items) => {
      const m = M.weightModel(items, { dateProp: dp(c), prop: str(c.valueProp, "weight"), goal: num(c.goal, 68) });
      if (m.values.length === 0) return empty(body, vt("Chưa có dữ liệu cân nặng"));
      paintWeight(body, m);
    });
  },
};

/* ---------- 4. Ngân sách ---------- */
const CAT_COLORS = ["var(--pd-c1)", "var(--pd-c2)", "var(--pd-c3)", "var(--pd-c4)"];
function paintBudget(body: HTMLElement, m: M.BudgetModel): void {
  const wrap = h(body, "div", "display:flex;flex-direction:column;gap:14px");
  m.rows.forEach((r, i) => {
    const over = r.spent > r.limit;
    const mx = Math.max(r.spent, r.limit, 1) * 1.1;
    const row = h(wrap, "div");
    const top = h(row, "div", "display:flex;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:6px");
    h(top, "span", "white-space:nowrap;overflow:hidden;text-overflow:ellipsis", r.label);
    const val = mono(h(top, "span", "flex:0 0 auto;white-space:nowrap"));
    h(val, "b", `color:${over ? "var(--pd-bad)" : "var(--pd-text)"}`, formatCompact(r.spent));
    val.appendText(" ");
    h(val, "span", "color:var(--pd-faint)", `/ ${formatCompact(r.limit)}`);
    const bar = h(row, "div", "position:relative;height:12px;background:var(--pd-hair);border-radius:99px;overflow:hidden");
    h(bar, "div", `position:absolute;inset:0 auto 0 0;width:${((r.spent / mx) * 100).toFixed(1)}%;background:${over ? "var(--pd-bad)" : CAT_COLORS[i % CAT_COLORS.length]};border-radius:99px`);
    const mark = h(row, "div", "position:relative;height:0");
    h(mark, "div", `position:absolute;left:${((r.limit / mx) * 100).toFixed(1)}%;top:-15px;width:2px;height:18px;background:var(--pd-text)`);
  });
  const legend = h(body, "div", "font-size:10.5px;color:var(--pd-faint);margin-top:12px");
  h(legend, "span", "display:inline-block;width:2px;height:11px;background:var(--pd-text);vertical-align:middle;margin-right:6px");
  legend.appendText(vt("vạch = ngân sách · đỏ = vượt chi"));
}
export const budgetWidget: WidgetDef = {
  type: "life-budget",
  title: vt("Ngân sách vs chi tiêu"),
  icon: "wallet",
  desc: vt("Chi thực tế so hạn mức từng danh mục (tháng này)"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-budget"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "budgets", label: vt("Hạn mức tháng (danh mục: số, phân cách phẩy)"), type: "text", placeholder: vt("Ăn uống: 3tr, Đi lại: 1tr") },
    { key: "incomeValues", label: vt("Giá trị nghĩa là thu (phân cách phẩy)"), type: "text", placeholder: vt("thu, income") },
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-budget", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Ngân sách vs chi tiêu")), icon: "wallet", type: vt("Ngân sách"), sub: vt("Chi thực tế so hạn mức từng danh mục"), cls: "pdw-lp-budget" });
    return bindItems(body, "life-budget", c, ctx, () => paintBudget(body, M.SAMPLE_BUDGET), (items, today) => {
      const budgets = M.parseBudgets(c.budgets);
      if (!budgets.length) return empty(body, vt("Khai báo hạn mức trong Sửa widget (vd Ăn uống: 3tr)"));
      const incomeValues = list(c.incomeValues);
      paintBudget(body, M.budgetModel(items, today, {
        dateProp: dp(c),
        amountProp: str(c.amountProp, "amount"),
        categoryProp: str(c.categoryProp, "category"),
        typeProp: str(c.typeProp, "type"),
        incomeValues: incomeValues.length ? incomeValues : ["thu", "income"], // i18n-ignore: giá trị khớp dữ liệu
        budgets,
      }));
    });
  },
};

/* ---------- 5. Mục tiêu tiết kiệm ---------- */
function paintSavings(body: HTMLElement, m: M.SavingsModel): void {
  const wrap = h(body, "div", "display:flex;flex-direction:column;gap:16px");
  m.goals.forEach((g, i) => {
    const pct = Math.min(g.saved / g.target, 1);
    const done = g.saved >= g.target;
    const row = h(wrap, "div");
    const top = h(row, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px");
    h(top, "span", "font-size:12.5px;font-weight:600", g.label);
    const val = mono(h(top, "span", "font-size:11.5px"));
    h(val, "b", "", M.fmtTr(g.saved));
    h(val, "span", "color:var(--pd-faint)", ` / ${M.fmtTr(g.target)}`);
    const bar = h(row, "div", "position:relative;height:14px;background:var(--pd-hair);border-radius:99px;overflow:hidden");
    h(bar, "div", `height:100%;width:${(pct * 100).toFixed(0)}%;background:${done ? "var(--pd-ok)" : CAT_COLORS[i % 3]};border-radius:99px`);
    const foot = h(row, "div", "font-size:10.5px;color:var(--pd-muted);margin-top:4px");
    if (done) h(foot, "b", "color:var(--pd-ok)", vt("✓ Hoàn thành"));
    else {
      foot.appendText(vt("Còn thiếu "));
      h(foot, "b", "color:var(--pd-text)", M.fmtTr(g.target - g.saved));
      foot.appendText(` · ${Math.round(pct * 100)}%`);
    }
  });
}
export const savingsGoalWidget: WidgetDef = {
  type: "life-savings",
  title: vt("Mục tiêu tiết kiệm"),
  icon: "target",
  desc: vt("Tiến độ tích lũy cho từng mục tiêu (mỗi note = 1 mục tiêu)"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-savings"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-savings", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Mục tiêu tiết kiệm")), icon: "target", type: vt("Tiết kiệm"), sub: vt("Tiến độ tích lũy cho từng mục tiêu"), cls: "pdw-lp-savings" });
    return bindItems(body, "life-savings", c, ctx, () => paintSavings(body, M.SAMPLE_SAVINGS), (items) => {
      const m = M.savingsModel(items, { targetProp: str(c.targetProp, "target"), savedProp: str(c.savedProp, "saved") });
      if (!m.goals.length) return empty(body, vt("Chưa có mục tiêu nào có số tiền đích"));
      paintSavings(body, m);
    });
  },
};

/* ---------- 6. Tài sản ròng ---------- */
function paintNetWorth(body: HTMLElement, m: M.NetWorthModel): void {
  const last = m.values[m.values.length - 1];
  const first = m.values[0];
  const top = h(body, "div", "display:flex;align-items:baseline;gap:8px;margin-bottom:8px");
  const big = M.fmtVnd(last);
  const unit = /[a-zỷ]+$/i.exec(big)?.[0] ?? "";
  bigNum(top, big.slice(0, big.length - unit.length), unit);
  if (first) {
    const pct = Math.round(((last - first) / Math.abs(first)) * 100);
    deltaChip(top, `${pct >= 0 ? "+" : ""}${pct}%`, pct < 0 ? "down" : "up");
  }
  // Nhãn tháng ở vị trí i×2.25 như prototype (5 nhãn trên 10 điểm), ít điểm hơn thì chia đều.
  const n = m.values.length - 1;
  const labels = n < 1 ? [] : [0, 1, 2, 3, 4].map((k) => Math.min(n, (k * n) / 4)).map((i) => ({ i, text: m.labels[Math.round(i)] }));
  const uniq = labels.filter((l, k) => k === 0 || l.text !== labels[k - 1].text);
  lineArea(body, m.values, { pL: 10, pR: 10, labels: uniq, pad: (mn, mx) => [mn * 0.96, mx * 1.02] });
}
const SAMPLE_NETWORTH_VIEW: M.NetWorthModel = { values: M.SAMPLE_NETWORTH.values, labels: [monthShort(1), monthShort(1), monthShort(3), monthShort(3), monthShort(5), monthShort(5), monthShort(7), monthShort(7), monthShort(9), monthShort(9)] };
export const netWorthWidget: WidgetDef = {
  type: "life-networth",
  title: vt("Giá trị tài sản ròng"),
  icon: "trending-up",
  desc: vt("Tổng tài sản tích lũy theo tháng"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-networth"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-networth", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Giá trị tài sản ròng")), icon: "trending-up", type: vt("Tài sản ròng"), sub: vt("Tổng tài sản tích lũy theo tháng"), cls: "pdw-lp-networth" });
    return bindItems(body, "life-networth", c, ctx, () => paintNetWorth(body, SAMPLE_NETWORTH_VIEW), (items, today) => {
      const m = M.netWorthModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "net_worth") });
      if (m.values.length < 2) return empty(body, vt("Cần số liệu ít nhất 2 tháng"));
      paintNetWorth(body, m);
    });
  },
};

/* ---------- 7. Hóa đơn ---------- */
const billTone = (d: number) => (d <= 3 ? "var(--pd-bad)" : d <= 10 ? "var(--pd-warn)" : "var(--pd-ok)");
function paintBills(body: HTMLElement, m: M.BillsModel): void {
  const top = h(body, "div", "display:flex;align-items:baseline;gap:8px;margin-bottom:8px");
  mono(h(top, "span", "font-size:18px;font-weight:800", `₫${M.fmtTr(m.bills.reduce((a, b) => a + b.amount, 0))}`));
  h(top, "span", "font-size:11px;color:var(--pd-muted)", vt("chưa trả"));
  m.bills.forEach((b, i) => {
    const tone = billTone(b.daysLeft);
    const row = h(body, "div", `display:flex;align-items:center;gap:11px;padding:9px 0;${i < m.bills.length - 1 ? "border-bottom:1px solid var(--pd-hair)" : ""}`);
    h(row, "span", `width:8px;height:8px;border-radius:99px;background:${tone};flex:0 0 auto`);
    h(row, "span", "flex:1;font-size:12.5px", b.label);
    mono(h(row, "b", "font-size:12px", `₫${M.fmtTr(b.amount)}`));
    chip(row, b.daysLeft === 0 ? vt("Hôm nay") : b.daysLeft < 0 ? vt("Quá {v0} ngày", { v0: -b.daysLeft }) : vt("{daysLeft} ngày", { daysLeft: b.daysLeft }), tone, "min-width:56px;justify-content:center;white-space:nowrap");
  });
}
export const billsWidget: WidgetDef = {
  type: "life-bills",
  title: vt("Hóa đơn sắp tới"),
  icon: "calendar",
  desc: vt("Danh sách hóa đơn + ngày đến hạn (mỗi note = 1 hóa đơn)"),
  defaultSize: { w: 4, h: 4 },
  category: "personal",
  switchGroup: "records",
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "dueProp", label: vt("Property hạn trả"), type: "property-suggest", placeholder: "due" },
    { key: "amountProp", label: vt("Property số tiền"), type: "property-suggest", placeholder: "amount" },
    { key: "paidProp", label: vt("Property đã trả (bỏ khỏi danh sách)"), type: "property-suggest", placeholder: "paid" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, vt("Hóa đơn sắp tới")), icon: "calendar", type: vt("Hóa đơn"), sub: vt("Danh sách hóa đơn + ngày đến hạn"), cls: "pdw-lp-bills" });
    return bindItems(body, "life-bills", c, ctx, () => paintBills(body, M.SAMPLE_BILLS), (items, today) => {
      const m = M.billsModel(items, today, { dueProp: str(c.dueProp, "due"), amountProp: str(c.amountProp, "amount"), paidProp: str(c.paidProp, "paid") });
      if (!m.bills.length) return empty(body, vt("Không có hóa đơn nào chưa trả"));
      paintBills(body, m);
    });
  },
};

/* ---------- 8. Đang đọc ---------- */
function paintReading(body: HTMLElement, m: M.ReadingModel): void {
  const top = h(body, "div", "display:flex;gap:20px;margin-bottom:14px");
  const s1 = h(top, "div");
  h(s1, "div", "font-size:10.5px;color:var(--pd-muted)", m.stat1.label);
  mono(h(s1, "b", "font-size:18px", String(m.stat1.value)));
  const s2 = h(top, "div");
  h(s2, "div", "font-size:10.5px;color:var(--pd-muted)", vt("Sách năm nay"));
  const b = mono(h(s2, "b", "font-size:18px", String(m.finished)));
  h(b, "span", "font-size:11px;color:var(--pd-faint)", `/${m.yearGoal}`);
  m.books.forEach((bk, i) => {
    const row = h(body, "div", "margin-bottom:13px");
    const t = h(row, "div", "display:flex;justify-content:space-between;gap:10px;font-size:12px;margin-bottom:5px");
    h(t, "span", "font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", bk.label);
    mono(h(t, "b", "color:var(--pd-muted);flex:0 0 auto", `${bk.percent}%`));
    const bar = h(row, "div", "height:8px;border-radius:99px;background:var(--pd-hair);overflow:hidden");
    h(bar, "div", `height:100%;width:${bk.percent}%;background:${CAT_COLORS[i % 3]};border-radius:99px`);
  });
}
export const readingWidget: WidgetDef = {
  type: "life-reading",
  title: vt("Đang đọc"),
  icon: "book",
  desc: vt("Tiến độ từng cuốn + số sách năm nay (mỗi note = 1 cuốn)"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "records",
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "progressProp", label: vt("Property % đã đọc"), type: "property-suggest", placeholder: "progress" },
    { key: "pageProp", label: vt("…hoặc trang đang đọc"), type: "property-suggest", placeholder: "page" },
    { key: "pagesProp", label: vt("…trên tổng số trang"), type: "property-suggest", placeholder: "pages" },
    { key: "finishedProp", label: vt("Property ngày đọc xong"), type: "property-suggest", placeholder: "finished" },
    { key: "yearGoal", label: vt("Mục tiêu sách/năm"), type: "number", placeholder: "24" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, vt("Đang đọc")), icon: "book", type: vt("Đọc sách"), sub: vt("Tiến độ từng cuốn + số trang tuần"), cls: "pdw-lp-reading" });
    return bindItems(body, "life-reading", c, ctx, () => paintReading(body, M.SAMPLE_READING), (items, today) => {
      const m = M.readingModel(items, today, {
        progressProp: str(c.progressProp, "progress"),
        pageProp: str(c.pageProp, "page"),
        pagesProp: str(c.pagesProp, "pages"),
        finishedProp: str(c.finishedProp, "finished"),
        yearGoal: Math.max(1, Math.round(num(c.yearGoal, 24))),
      });
      paintReading(body, m);
      if (!m.books.length) empty(body, vt("Chưa có cuốn nào đang đọc dở"));
    });
  },
};

/* ---------- 9. Nhật ký biết ơn ---------- */
function paintGratitude(body: HTMLElement, m: M.GratitudeModel): void {
  const top = h(body, "div", "display:flex;align-items:center;gap:14px;margin-bottom:12px");
  const badge = h(top, "div", "width:52px;height:52px;border-radius:99px;display:grid;place-items:center;background:color-mix(in srgb,var(--pd-accent) 16%,transparent);flex:0 0 auto");
  icon(badge, "coffee");
  const s = h(top, "div");
  mono(h(s, "div", "font-size:22px;font-weight:800", String(m.streak)));
  h(s, "div", "font-size:11px;color:var(--pd-muted)", vt("ngày viết liên tục"));
  m.entries.forEach((e, i) => {
    const row = h(body, "div", `display:flex;gap:11px;padding:9px 0;${i < m.entries.length - 1 ? "border-bottom:1px solid var(--pd-hair)" : ""}`);
    h(row, "span", "width:6px;flex:0 0 auto;border-radius:99px;background:var(--pd-accent);opacity:.5");
    const t = h(row, "div");
    h(t, "div", "font-size:9.5px;color:var(--pd-faint);font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px", e.when);
    h(t, "div", "font-size:12.5px;line-height:1.5", e.text);
  });
}
export const gratitudeWidget: WidgetDef = {
  type: "life-gratitude",
  title: vt("Nhật ký biết ơn"),
  icon: "file-text",
  desc: vt("Chuỗi ngày viết + các mục gần đây (property trên daily note)"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "records",
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "valueProp", label: vt("Property điều biết ơn"), type: "property-suggest", placeholder: "gratitude" },
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const body = lifeCard(el, { title: str(c.title, vt("Nhật ký biết ơn")), icon: "file-text", type: vt("Nhật ký"), sub: vt("Chuỗi ngày viết + các mục gần đây"), cls: "pdw-lp-gratitude" });
    return bindItems(body, "life-gratitude", c, ctx, () => paintGratitude(body, M.SAMPLE_GRATITUDE), (items, today) => {
      const m = M.gratitudeModel(items, today, { dateProp: dp(c), prop: str(c.valueProp, "gratitude") });
      if (!m.entries.length) return empty(body, vt("Chưa có dòng biết ơn nào"));
      paintGratitude(body, m);
    });
  },
};

/* ---------- 10. Năng lượng trong ngày ---------- */
function paintEnergy(body: HTMLElement, m: M.EnergyModel, peakText?: string): void {
  const W = 300;
  const H = 150;
  const pB = 22;
  const pT = 14;
  const pL = 12;
  const pR = 12;
  const px = (i: number) => pL + (i / 11) * (W - pL - pR);
  const py = (v: number) => H - pB - (v / 5) * (H - pB - pT);
  const pts = m.values.map((v, i) => (v === null ? null : ([px(i), py(v), i] as [number, number, number]))).filter((p): p is [number, number, number] => !!p);
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const mx = (x0 + x1) / 2;
    d += ` C ${mx.toFixed(1)} ${y0.toFixed(1)}, ${mx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  const s = svgIn(body, W, H, "width:100%;height:auto;overflow:visible");
  svgEl(s, "path", { d: `${d} L ${pts[pts.length - 1][0].toFixed(1)} ${H - pB} L ${pts[0][0].toFixed(1)} ${H - pB} Z`, fill: "var(--pd-accent)", opacity: ".14" });
  svgEl(s, "path", { d, fill: "none", stroke: "var(--pd-accent)", "stroke-width": 2.4, "stroke-linecap": "round" });
  const peak = pts.reduce((a, b) => (b[1] < a[1] ? b : a));
  const low = pts.reduce((a, b) => (b[1] >= a[1] ? b : a));
  svgEl(s, "circle", { cx: peak[0].toFixed(1), cy: peak[1].toFixed(1), r: 4, fill: "var(--pd-accent)", stroke: "var(--pd-card-bg)", "stroke-width": 2 });
  ["6h", "8h", "10h", "12h", "14h", "16h", "18h", "20h"].forEach((lab, i) =>
    svgEl(s, "text", { x: px(i * 1.55).toFixed(1), y: H - 6, "text-anchor": "middle", "font-size": 8.5, fill: "var(--pd-muted)", "font-family": "var(--font-mono)" }, lab)
  );
  const foot = h(body, "div", "font-size:11px;color:var(--pd-muted);margin-top:4px");
  foot.appendText(vt("Đỉnh năng lượng quanh "));
  const ph = Math.round(6 + peak[2] * M.ENERGY_STEP_H);
  h(foot, "b", "color:var(--pd-text)", peakText ?? `${M.energyHour(peak[2])}${ph >= 11 && ph < 14 ? vt(" trưa") : ""}`);
  foot.appendText(vt(" · thấp nhất {v0}", { v0: M.dayPart(6 + low[2] * M.ENERGY_STEP_H) }));
}
export const energyWidget: WidgetDef = {
  type: "life-energy",
  title: vt("Năng lượng trong ngày"),
  icon: "battery",
  desc: vt("Mức năng lượng cảm nhận theo giờ (TB 14 ngày)"),
  defaultSize: { w: 4, h: 3 },
  category: "personal",
  switchGroup: "special",
  data: LIFE_DATA["life-energy"].cap,
  hugContent: true,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "scale", label: vt("Thang điểm (5 hoặc 10)"), type: "number", placeholder: "5" },
    { key: "timeProp", label: vt("Property giờ ghi (thiếu thì lấy giờ trong ngày)"), type: "property-suggest", placeholder: "time" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("life-energy", inst.config);
    const body = lifeCard(el, { title: str(c.title, vt("Năng lượng trong ngày")), icon: "battery", type: vt("Năng lượng"), sub: vt("Mức năng lượng cảm nhận theo giờ"), cls: "pdw-lp-energy" });
    return bindItems(body, "life-energy", c, ctx, () => paintEnergy(body, M.SAMPLE_ENERGY, vt("12h trưa")) /* chữ y nguyên prototype */, (items, today) => {
      const m = M.energyModel(items, today, { dateProp: dp(c), timeProp: str(c.timeProp, "time"), prop: str(c.valueProp, "energy"), scale: num(c.scale, 5) });
      if (m.values.filter((v) => v !== null).length < 2) return empty(body, vt("Cần ít nhất 2 lần ghi ở 2 khung giờ khác nhau"));
      paintEnergy(body, m);
    });
  },
};

export const lifeMorePackWidgets: WidgetDef[] = [
  heartRateWidget,
  stepsWidget,
  weightWidget,
  budgetWidget,
  savingsGoalWidget,
  netWorthWidget,
  billsWidget,
  readingWidget,
  gratitudeWidget,
  energyWidget,
];
