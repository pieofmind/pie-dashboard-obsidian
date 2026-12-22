// #84 — 11 Kiểu biểu đồ thống kê trên hợp đồng biểu đồ chung (phương án A đã duyệt, prototype nhánh
// prototype/stat-charts-v1): box plot, violin, Pareto, cột xếp chồng, khoảng tin cậy, xu hướng/dự báo,
// tương quan, biểu đồ kiểm soát, Gantt, nến, Marimekko. Số qua aggregate() chung (rows); Kiểu cần phân bố
// từng bản ghi (box, violin, khoảng tin cậy, Gantt) đọc `ctx.items` theo nhóm của Phương diện.
import type { WidgetField } from "../registry";
import type { AggRow } from "../data/query";
import type { DataCapability } from "../data/data-panel";
import type { CollectionItem, DataSpec, MeasureAgg } from "../data/source-types";
import { evaluateExpr, parseExpr } from "../data/expr";
import { groupLabel } from "../data/aggregate";
import { readNum } from "../data/day-series";
import { readProp } from "../data/derived-props";
import { todayLocalYmd } from "../data/local-date";
import { chartWidget, type ChartDef, type ChartModelCtx, type ModelResult } from "./chart-contract";
import { chart } from "./flow-charts";
import { lifeCard, str } from "./life-kit";
import * as S from "./stat-models";
import * as P from "./stat-pack";
import { vt, monthShort } from "../i18n";

type Config = Record<string, unknown>;
type Fmt = S.Fmt;
const titleOf = (c: Config, fb: string) => str(c.title, fb);
const empty = <T>(ctx: ChartModelCtx): ModelResult<T> => ({ kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" });
const fmtOf = (ctx: ChartModelCtx): Fmt => (n) => ctx.format(n);
const labelOf = (r: AggRow) => r.label ?? r.dimension;
const num0 = (r: AggRow, i = 0) => r.values[i] ?? null;
const GROUPS: DataCapability = { dimensions: 1, measures: [1, 1], dimensionKind: "any", measureNames: [vt("Giá trị")] };
const NESTED: DataCapability = { ...GROUPS, supportsBreakdown: true };
const TIME: DataCapability = { dimensions: 1, measures: [1, 1], dimensionKind: "date", measureNames: [vt("Giá trị")] };
const sum = (prop: string) => ({ agg: "sum" as const, prop });

/**
 * Giá trị của Chỉ số trên MỘT bản ghi: Field số đọc thẳng; Chỉ số công thức (cả "Trên từng dòng" lẫn "Sau khi gộp")
 * tính bằng Field của chính bản ghi đó — Kiểu phân bố cần một số mỗi bản ghi. Đếm/không có gì để đọc → null.
 */
function recordValue(m: DataSpec["measures"][number] | undefined): ((it: CollectionItem) => number | null) | null {
  if (m?.expr) {
    const ast = parseExpr(m.expr);
    return ast.ok ? (it) => evaluateExpr(ast.ast, it.properties ?? {}) : null;
  }
  const prop = m?.prop;
  return prop ? (it) => readNum(it, prop) : null;
}

/** Giá trị từng bản ghi theo nhóm Phương diện, theo thứ tự hàng đã gộp (đã sắp/cắt Top N). */
function valuesByGroup(rows: AggRow[], ctx: ChartModelCtx, items: CollectionItem[]): Array<{ label: string; key: string; vals: number[] }> {
  const valueOf = recordValue(ctx.spec.measures[0]);
  if (!valueOf) return [];
  const dim = ctx.spec.dimension?.prop ?? "";
  const by = new Map<string, number[]>();
  for (const it of items) {
    const v = valueOf(it);
    if (v === null) continue;
    const k = groupLabel(it, dim);
    by.set(k, [...(by.get(k) ?? []), v]);
  }
  const keys = rows.length ? rows.map((r) => ({ key: r.dimension, label: labelOf(r) })) : [...by.keys()].map((k) => ({ key: k, label: k }));
  return keys.filter((k) => by.has(k.key)).map((k) => ({ ...k, vals: by.get(k.key) ?? [] }));
}

/* ---------- mẫu (chưa Bind) ---------- */
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const norm = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
const REGIONS = [vt("Hà Nội"), "HCM", vt("Đà Nẵng"), vt("Cần Thơ"), vt("Hải Phòng")];
function sampleGroups(): Array<{ label: string; vals: number[] }> {
  seed = 11;
  return REGIONS.map((label, i) => ({ label, vals: Array.from({ length: 40 }, () => Math.max(5, 60 + i * 12 + norm() * (14 + i * 3) + (rnd() < 0.05 ? 70 : 0))) }));
}
const MONTHS = Array.from({ length: 12 }, (_, i) => monthShort(i + 1));
const plain: Fmt = (n) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n * 10) / 10));

/* ================= Box plot ================= */
interface BoxM { rows: S.BoxStat[]; fmt: Fmt }
export const boxPlotChart = chart<BoxM>({
  type: "dc-boxplot",
  title: vt("Hộp (box plot)"),
  icon: "box-select",
  desc: vt("Phân bố Chỉ số theo nhóm: trung vị, tứ phân vị Q1–Q3, râu 1.5×IQR, điểm ngoại lai. Phương diện = nhóm, Chỉ số = Field số (mỗi bản ghi một giá trị)"),
  defaultSize: { w: 6, h: 5 },
  data: GROUPS,
  defaultSpec: () => ({ dimension: { prop: "region" }, measures: [sum("value")] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { rows: sampleGroups().map((g) => S.boxStat(g.label, g.vals)).filter((b): b is S.BoxStat => !!b), fmt: plain } };
    const out = valuesByGroup(rows, ctx, ctx.items).map((g) => S.boxStat(g.label, g.vals)).filter((b): b is S.BoxStat => !!b);
    return out.length ? { kind: "ok", model: { rows: out, fmt: fmtOf(ctx) } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Phân bố theo nhóm")), icon: "box-select", type: vt("Hộp (box plot)"), sub: vt("Trung vị, tứ phân vị, râu 1.5×IQR, điểm ngoại lai"), cls: "pdw-dc-boxplot" });
    P.sizedSvg(body, (s, W, H) => P.drawBox(s, W, H, m.rows, m.fmt));
    P.caption(body, vt("Vạch đậm = trung vị · hộp = 50% giữa · ○ đỏ = ngoại lai"));
  },
});

/* ================= Violin ================= */
interface ViolinM { rows: P.ViolinRow[]; lo: number; hi: number; fmt: Fmt }
function violinOf(groups: Array<{ label: string; vals: number[] }>, fmt: Fmt): ViolinM | null {
  const all = groups.flatMap((g) => g.vals);
  if (!all.length) return null;
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.08 || 1;
  return { lo: lo - pad, hi: hi + pad, fmt, rows: groups.map((g) => ({ label: g.label, md: S.quantile([...g.vals].sort((a, b) => a - b), 0.5), pts: S.kde(g.vals, lo - pad, hi + pad, 48) })) };
}
export const violinChart = chart<ViolinM>({
  type: "dc-violin",
  title: vt("Violin (mật độ)"),
  icon: "audio-waveform",
  desc: vt("Hình dạng phân bố của Chỉ số theo nhóm (ước lượng mật độ) + vạch trung vị. Phương diện = nhóm, Chỉ số = Field số"),
  defaultSize: { w: 6, h: 5 },
  data: GROUPS,
  defaultSpec: () => ({ dimension: { prop: "region" }, measures: [sum("value")] }),
  model(rows, ctx) {
    const m = ctx.items ? violinOf(valuesByGroup(rows, ctx, ctx.items).filter((g) => g.vals.length), fmtOf(ctx)) : violinOf(sampleGroups(), plain);
    return m ? { kind: "ok", model: m } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Mật độ theo nhóm")), icon: "audio-waveform", type: "Violin", sub: vt("Hình dạng phân bố, không chỉ trung bình"), cls: "pdw-dc-violin" });
    P.sizedSvg(body, (s, W, H) => P.drawViolin(s, W, H, m.rows, m.lo, m.hi, m.fmt));
    P.caption(body, vt("Vạch = trung vị · độ rộng = mật độ bản ghi ở mức đó"));
  },
});

/* ================= Pareto ================= */
interface ParetoM { p: S.ParetoModel; fmt: Fmt }
const SAMPLE_PARETO: Array<[string, number]> = [[vt("Giao trễ"), 142], ["Sai size", 96], [vt("Lỗi thanh toán"), 61], [vt("Hàng hỏng"), 38], [vt("Thiếu phụ kiện"), 22], [vt("Đổi ý"), 15], [vt("Khác"), 9]];
export const paretoChart = chart<ParetoM>({
  type: "dc-pareto",
  title: "Pareto",
  icon: "bar-chart-big",
  desc: vt("Cột giảm dần + đường % cộng dồn + vạch 80%: nhóm nhỏ nguyên nhân gây phần lớn vấn đề. Phương diện = nguyên nhân, Chỉ số = số lần/giá trị"),
  defaultSize: { w: 6, h: 5 },
  data: GROUPS,
  defaultSpec: () => ({ dimension: { prop: "reason" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    const entries = ctx.items ? rows.map((r) => ({ label: labelOf(r), v: num0(r) ?? 0 })) : SAMPLE_PARETO.map(([label, v]) => ({ label, v }));
    const p = S.paretoOf(entries);
    return p ? { kind: "ok", model: { p, fmt: ctx.items ? fmtOf(ctx) : plain } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Nguyên nhân chính")), icon: "bar-chart-big", type: "Pareto", sub: vt("Cột giảm dần + % cộng dồn — nhóm nhỏ gây phần lớn vấn đề"), cls: "pdw-dc-pareto" });
    P.sizedSvg(body, (s, W, H) => P.drawPareto(s, W, H, m.p, m.fmt));
    const k = m.p.cut + 1, share = Math.round(m.p.items[m.p.cut].cum * 100);
    P.caption(body, vt("{k}/{length} nhóm đầu chiếm {share}% tổng", { k, length: m.p.items.length, share }));
  },
});

/* ================= Cột xếp chồng ================= */
interface StackM { s: S.StackModel; fmt: Fmt }
function sampleStack(): S.Row[] {
  seed = 5;
  return MONTHS.slice(0, 8).flatMap((m, i) => [["Online", 120 + i * 14], [vt("Cửa hàng"), 80 + i * 3], [vt("Đại lý"), 40 + i * 6]].map(([b, v]) => ({ dimension: m, breakdown: String(b), values: [Number(v) + norm() * 8] })));
}
export const stackedChart = chart<StackM>({
  type: "dc-stack-col",
  title: vt("Cột xếp chồng"),
  icon: "bar-chart-3",
  desc: vt("Cột dọc theo Phương diện, mỗi cột chia theo Breakdown (tối đa 5 nhóm + Khác), tổng trên đầu cột"),
  defaultSize: { w: 6, h: 5 },
  data: NESTED,
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "month" }, breakdown: { prop: "channel" }, measures: [sum("amount")] }),
  model(rows, ctx) {
    const st = S.stackOf(ctx.items ? rows : sampleStack());
    return st.cats.length && st.totals.some((t) => t) ? { kind: "ok", model: { s: st, fmt: ctx.items ? fmtOf(ctx) : plain } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Cơ cấu theo nhóm")), icon: "bar-chart-3", type: vt("Cột xếp chồng"), sub: vt("Phương diện × Breakdown"), cls: "pdw-dc-stacked" });
    P.sizedSvg(body, (s, W, H) => P.drawStack(s, W, H, m.s, m.fmt));
    P.legend(body, m.s.series.map((n, i) => [n || "—", P.catColor(i)]));
  },
});

/* ================= Khoảng tin cậy ================= */
interface CiM { rows: P.CiRow[]; fmt: Fmt }
export const ciChart = chart<CiM>({
  type: "dc-ci",
  title: vt("Khoảng tin cậy"),
  icon: "git-commit-vertical",
  desc: vt("Trung bình Chỉ số theo nhóm ± khoảng tin cậy 95% (1.96·s/√n). Phương diện = nhóm, Chỉ số = Field số (mỗi bản ghi một giá trị)"),
  defaultSize: { w: 6, h: 5 },
  data: GROUPS,
  defaultSpec: () => ({ dimension: { prop: "region" }, measures: [sum("value")] }),
  model(rows, ctx) {
    const groups = ctx.items ? valuesByGroup(rows, ctx, ctx.items) : sampleGroups();
    const out = groups.flatMap((g) => {
      const c = S.ciStat(g.vals);
      return c ? [{ label: g.label, ...c }] : [];
    });
    return out.length ? { kind: "ok", model: { rows: out, fmt: ctx.items ? fmtOf(ctx) : plain } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Trung bình theo nhóm")), icon: "git-commit-vertical", type: vt("Khoảng tin cậy"), sub: vt("Trung bình ± khoảng tin cậy 95%"), cls: "pdw-dc-ci" });
    P.sizedSvg(body, (s, W, H) => P.drawCi(s, W, H, m.rows, m.fmt));
    P.caption(body, vt("Hai nhóm có râu chồng nhau → khác biệt chưa chắc có thật"));
  },
});

/* ================= Xu hướng + dự báo ================= */
interface ForecastM { labels: string[]; ys: number[]; tr: S.TrendModel; fmt: Fmt }
const HORIZON: WidgetField = { key: "horizon", label: vt("Số kỳ dự báo"), type: "number", placeholder: "4", group: "style" };
const horizonOf = (c: Config) => Math.min(12, Math.max(1, Math.round(Number(c.horizon) || 4)));
export const forecastChart = chart<ForecastM>({
  type: "dc-forecast",
  title: vt("Xu hướng + dự báo"),
  icon: "trending-up",
  desc: vt("Đường Chỉ số theo thời gian + xu hướng tuyến tính + dải dự báo 95% cho N kỳ tới. Phương diện = Field ngày"),
  defaultSize: { w: 12, h: 5 },
  data: TIME,
  fields: [HORIZON],
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "month" }, measures: [sum("amount")] }),
  model(rows, ctx) {
    seed = 3;
    const pts = ctx.items ? rows.filter((r) => num0(r) !== null).map((r) => ({ l: labelOf(r), v: num0(r) as number })) : MONTHS.concat(MONTHS.slice(0, 6).map((m) => `${m}'27`)).map((l, i) => ({ l, v: 140 + i * 6 + Math.sin(i / 2) * 14 + norm() * 8 }));
    const tr = S.trendOf(pts.map((p) => p.v), horizonOf(ctx.config));
    return tr ? { kind: "ok", model: { labels: pts.map((p) => p.l), ys: pts.map((p) => p.v), tr, fmt: ctx.items ? fmtOf(ctx) : plain } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Xu hướng + dự báo")), icon: "trending-up", type: vt("Dự báo"), sub: vt("Đường thật + xu hướng tuyến tính + dải dự báo 95%"), cls: "pdw-dc-forecast" });
    P.sizedSvg(body, (s, W, H) => P.drawForecast(s, W, H, m.labels, m.ys, m.tr, m.fmt));
    P.legend(body, [[vt("Thực tế"), "var(--pd-accent)", "line"], [vt("Xu hướng"), "var(--pd-muted)", "dash"], [vt("Dự báo 95%"), "color-mix(in srgb, var(--pd-accent) 25%, transparent)"]]);
    const last = m.tr.forecast[m.tr.forecast.length - 1];
    P.caption(body, vt("Mỗi kỳ {v0}{v1} · {length} kỳ tới ≈ {v3}", { v0: m.tr.b >= 0 ? "+" : "−", v1: m.fmt(Math.abs(m.tr.b)), length: m.tr.forecast.length, v3: m.fmt(last.v) }));
  },
});

/* ================= Tương quan ================= */
interface CorrM { names: string[]; r: number[][] }
const SAMPLE_CORR: CorrM = {
  names: [vt("Doanh số"), vt("Đơn"), "Lead", vt("Cuộc gọi"), vt("Giá TB"), vt("Chiết khấu")],
  r: [[1, 0.92, 0.71, 0.58, 0.22, -0.35], [0.92, 1, 0.66, 0.61, -0.08, -0.28], [0.71, 0.66, 1, 0.83, 0.05, -0.12], [0.58, 0.61, 0.83, 1, 0.02, -0.09], [0.22, -0.08, 0.05, 0.02, 1, -0.61], [-0.35, -0.28, -0.12, -0.09, -0.61, 1]],
};
export const corrChart = chart<CorrM>({
  type: "dc-corr",
  title: vt("Ma trận tương quan"),
  icon: "grid-3x3",
  desc: vt("Hệ số Pearson r giữa từng cặp Chỉ số (2–6 Chỉ số), tính trên các nhóm của Phương diện (mặc định mỗi note một điểm)"),
  defaultSize: { w: 6, h: 5 },
  data: { dimensions: 1, measures: [2, 6], dimensionKind: "any" },
  defaultSpec: () => ({ dimension: { prop: "title" }, measures: [sum("revenue"), sum("orders"), sum("leads")] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: SAMPLE_CORR };
    const k = ctx.spec.measures.length;
    const table = rows.map((r) => r.values.slice(0, k)).filter((v): v is number[] => v.every((x) => x !== null));
    if (k < 2 || table.length < 3) return empty(ctx);
    return { kind: "ok", model: { names: ctx.spec.measures.map((m, i) => m.label || m.prop || vt("Chỉ số {v0}", { v0: i + 1 })), r: S.corrMatrix(table) } };
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Tương quan giữa các Chỉ số")), icon: "grid-3x3", type: vt("Ma trận tương quan"), sub: vt("Hệ số Pearson r từ −1 đến 1"), cls: "pdw-dc-corr" });
    P.sizedSvg(body, (s, W, H) => P.drawCorr(s, W, H, m.names, m.r));
    P.legend(body, [[vt("Cùng chiều (r > 0)"), "var(--pd-accent)"], [vt("Ngược chiều (r < 0)"), "var(--pd-bad)"]]);
  },
});

/* ================= Biểu đồ kiểm soát ================= */
interface SpcM { labels: string[]; ys: number[]; m: S.SpcModel; fmt: Fmt }
export const spcChart = chart<SpcM>({
  type: "dc-spc",
  title: vt("Biểu đồ kiểm soát"),
  icon: "activity",
  desc: vt("Chỉ số theo thứ tự thời gian với trung bình ± 3σ (UCL/LCL); điểm ngoài giới hạn = bất thường cần tìm nguyên nhân. Phương diện = Field ngày"),
  defaultSize: { w: 12, h: 5 },
  data: TIME,
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "day" }, measures: [{ agg: "avg", prop: "value" }] }),
  model(rows, ctx) {
    seed = 9;
    const pts = ctx.items ? rows.filter((r) => num0(r) !== null).map((r) => ({ l: labelOf(r), v: num0(r) as number })) : Array.from({ length: 30 }, (_, i) => ({ l: `N${i + 1}`, v: 50 + norm() * 3 + (i === 17 ? 14 : 0) }));
    if (pts.length < 3) return empty(ctx);
    const ys = pts.map((p) => p.v);
    return { kind: "ok", model: { labels: pts.map((p) => p.l), ys, m: S.spcOf(ys), fmt: ctx.items ? fmtOf(ctx) : plain } };
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Biểu đồ kiểm soát")), icon: "activity", type: vt("Kiểm soát (SPC)"), sub: vt("Trung bình ± 3σ; điểm ngoài giới hạn = bất thường"), cls: "pdw-dc-spc" });
    P.sizedSvg(body, (s, W, H) => P.drawSpc(s, W, H, m.labels, m.ys, m.m, m.fmt));
    const out = m.m.out.map((i) => m.labels[i]);
    P.caption(body, out.length ? vt("{length} điểm ngoài giới hạn ({v1}{v2}) — cần tìm nguyên nhân", { length: out.length, v1: out.slice(0, 4).join(", "), v2: out.length > 4 ? "…" : "" }) : vt("Mọi điểm trong giới hạn kiểm soát"));
  },
});

/* ================= Gantt ================= */
interface GanttM { tasks: P.GanttTask[]; t0: number; t1: number; today: number }
const DAY = 864e5;
const START: WidgetField = { key: "startProp", label: vt("Field ngày bắt đầu"), type: "property-suggest", placeholder: "start" };
const END: WidgetField = { key: "endProp", label: vt("Field ngày kết thúc"), type: "property-suggest", placeholder: "due" };
const dateOf = (it: CollectionItem | undefined, prop: string): number | null => {
  const v = it?.properties ? readProp(it.properties, prop) : undefined;
  const t = typeof v === "string" || typeof v === "number" ? Date.parse(String(v)) : NaN;
  return Number.isFinite(t) ? t : null;
};
function ganttOf(entries: Array<{ label: string; start: number; end: number; p: number }>, today: number): GanttM | null {
  if (!entries.length) return null;
  const tasks = entries.map((e) => ({ ...e, milestone: S.isMilestone(e.start, e.end), late: S.isLate(e.p, S.expectedProgress(e.start, e.end, today)) }));
  const t0 = Math.min(...tasks.map((t) => t.start)) - DAY, t1 = Math.max(...tasks.map((t) => t.end)) + DAY;
  return { tasks, t0, t1, today };
}
export const ganttChart = chart<GanttM>({
  type: "dc-gantt",
  title: "Gantt",
  icon: "gantt-chart",
  desc: vt("Mỗi việc một thanh từ ngày bắt đầu → kết thúc, phần tô = % hoàn thành; việc xong ít hơn tiến độ dự kiến tô đỏ; việc ≤ 2 ngày là mốc. Phương diện = việc, Chỉ số = % hoàn thành"),
  defaultSize: { w: 12, h: 5 },
  data: { dimensions: 1, measures: [1, 1], dimensionKind: "any", measureNames: [vt("% hoàn thành")] },
  fields: [START, END],
  defaultSpec: () => ({ dimension: { prop: "title" }, measures: [{ agg: "avg", prop: "progress" }] }),
  model(rows, ctx) {
    const today = Date.parse(todayLocalYmd());
    if (!ctx.items) {
      const plan: Array<[string, number, number, number]> = [[vt("Khảo sát"), -19, -13, 1], [vt("Thiết kế"), -15, -7, 1], [vt("Dựng API"), -9, 5, 0.8], [vt("Giao diện"), -5, 9, 0.2], [vt("Kiểm thử"), 5, 15, 0], [vt("Phát hành"), 15, 17, 0]];
      return { kind: "ok", model: ganttOf(plan.map(([label, a, b, p]) => ({ label, start: today + a * DAY, end: today + b * DAY, p })), today) as GanttM };
    }
    const dim = ctx.spec.dimension?.prop ?? "title";
    const sp = str(ctx.config.startProp, "start"), ep = str(ctx.config.endProp, "due");
    const first = new Map<string, CollectionItem>();
    for (const it of ctx.items) if (!first.has(groupLabel(it, dim))) first.set(groupLabel(it, dim), it);
    const entries = rows.flatMap((r) => {
      const it = first.get(r.dimension), s = dateOf(it, sp), e = dateOf(it, ep) ?? s;
      return s !== null && e !== null ? [{ label: labelOf(r), start: Math.min(s, e), end: Math.max(s, e), p: S.progressOf(num0(r)) }] : [];
    });
    const m = ganttOf(entries.sort((a, b) => a.start - b.start), today);
    return m ? { kind: "ok", model: m } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Tiến độ")), icon: "gantt-chart", type: "Gantt", sub: vt("Bắt đầu → kết thúc, % hoàn thành, vạch hôm nay"), cls: "pdw-dc-gantt" });
    P.sizedSvg(body, (s, W, H) => P.drawGantt(s, W, H, m.tasks, m.t0, m.t1, m.today));
    const late = m.tasks.filter((t) => t.late).length;
    P.caption(body, late ? vt("{late} việc trễ so với tiến độ dự kiến (tô đỏ)", { late }) : vt("Không việc nào trễ so với tiến độ dự kiến"));
  },
});

/* ================= Nến ================= */
/** Mở = TB, Cao = lớn nhất, Thấp = nhỏ nhất, Đóng = TB của các bản ghi trong kỳ (thường một bản ghi mỗi kỳ). */
const OHLC_SPEC: Array<[MeasureAgg, string]> = [
  ["avg", "open"],
  ["max", "high"],
  ["min", "low"],
  ["avg", "close"],
];
interface OhlcM { labels: string[]; o: number[]; h: number[]; l: number[]; c: number[]; fmt: Fmt }
export const ohlcChart = chart<OhlcM>({
  type: "dc-ohlc",
  title: vt("Nến (OHLC)"),
  icon: "candlestick-chart",
  desc: vt("Mỗi kỳ một nến Mở/Cao/Thấp/Đóng (4 Chỉ số theo thứ tự), tăng = màu tốt, giảm = màu xấu. Phương diện = Field ngày"),
  defaultSize: { w: 6, h: 5 },
  data: { dimensions: 1, measures: [4, 4], dimensionKind: "date", measureNames: [vt("Mở"), "Cao", vt("Thấp"), vt("Đóng")] },
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "day" }, measures: OHLC_SPEC.map(([agg, prop]) => ({ agg, prop })) }),
  model(rows, ctx) {
    if (!ctx.items) {
      seed = 21;
      let p = 100;
      const bars = Array.from({ length: 30 }, () => {
        const o = p, c = o + norm() * 3, hi = Math.max(o, c) + rnd() * 2.5, lo = Math.min(o, c) - rnd() * 2.5;
        p = c;
        return [o, hi, lo, c];
      });
      return { kind: "ok", model: { labels: bars.map((_, i) => `P${i + 1}`), o: bars.map((b) => b[0]), h: bars.map((b) => b[1]), l: bars.map((b) => b[2]), c: bars.map((b) => b[3]), fmt: plain } };
    }
    const ok = rows.filter((r) => r.values.slice(0, 4).every((v) => v !== null));
    if (!ok.length) return empty(ctx);
    const col = (i: number) => ok.map((r) => r.values[i] as number);
    return { kind: "ok", model: { labels: ok.map(labelOf), o: col(0), h: col(1), l: col(2), c: col(3), fmt: fmtOf(ctx) } };
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Biến động giá")), icon: "candlestick-chart", type: vt("Nến (OHLC)"), sub: vt("Mở, Cao, Thấp, Đóng mỗi kỳ"), cls: "pdw-dc-ohlc" });
    P.sizedSvg(body, (s, W, H) => P.drawOhlc(s, W, H, m.labels, m.o, m.h, m.l, m.c, m.fmt));
    P.legend(body, [[vt("Tăng"), "var(--pd-ok)"], [vt("Giảm"), "var(--pd-bad)"]]);
  },
});

/* ================= Marimekko ================= */
interface MosaicM { m: S.MosaicModel; fmt: Fmt }
const SAMPLE_MOSAIC: S.Row[] = [[vt("Miền Bắc"), 420, [0.5, 0.35, 0.15]], [vt("Miền Trung"), 180, [0.3, 0.5, 0.2]], [vt("Miền Nam"), 560, [0.62, 0.23, 0.15]]].flatMap(([d, tot, sh]) =>
  ["Online", vt("Cửa hàng"), vt("Đại lý")].map((b, k) => ({ dimension: String(d), breakdown: b, values: [Number(tot) * (sh as number[])[k] * 1e6] }))
);
export const marimekkoChart = chart<MosaicM>({
  type: "dc-marimekko",
  title: "Marimekko",
  icon: "layout-dashboard",
  desc: vt("Bề ngang mỗi cột = quy mô của nhóm Phương diện, bề cao từng ô = tỉ trọng Breakdown trong nhóm đó"),
  defaultSize: { w: 6, h: 5 },
  data: NESTED,
  defaultSpec: () => ({ dimension: { prop: "region" }, breakdown: { prop: "channel" }, measures: [sum("amount")] }),
  model(rows, ctx) {
    const m = S.mosaicOf(ctx.items ? rows : SAMPLE_MOSAIC);
    return m.cols.length && m.total > 0 ? { kind: "ok", model: { m, fmt: ctx.items ? fmtOf(ctx) : plain } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Cơ cấu theo nhóm")), icon: "layout-dashboard", type: "Marimekko", sub: vt("Bề ngang = quy mô nhóm, bề cao = tỉ trọng"), cls: "pdw-dc-marimekko" });
    P.sizedSvg(body, (s, W, H) => P.drawMosaic(s, W, H, m.m, m.fmt));
    P.legend(body, m.m.series.map((n, i) => [n || "—", P.catColor(i)]));
  },
});

export const statChartWidgets = [boxPlotChart, violinChart, paretoChart, stackedChart, ciChart, forecastChart, corrChart, spcChart, ganttChart, ohlcChart, marimekkoChart].map((d) => ({
  ...chartWidget(d as ChartDef<unknown>),
  hugContent: false,
}));
