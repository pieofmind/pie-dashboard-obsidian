// #38 (ADR-0012) — Kiểu Đường trên hợp đồng biểu đồ chung: gộp line-area / dc-line / dc-stacked-area / kpi-spark /
// dc-spark-rows. 1 Phương diện ngày (mốc ngày/tuần/tháng), 1–6 Chỉ số, Breakdown cho miền xếp chồng. Biến thể là MỘT
// ô Kiểu dáng `lineStyle`: area (đường + vùng nền), card (thẻ xu hướng theo tháng), stacked (miền xếp chồng theo nhóm),
// spark (số lớn + sparkline + delta), rows (danh sách chỉ số + xu hướng). `days` = số mốc của cửa sổ thời gian.
// Hàm mô hình lấp đủ cửa sổ CỐ ĐỊNH tính đến hôm nay (mốc không có bản ghi = 0) như các Kiểu cũ.
import { setSvgMarkup } from "../svg-markup";
import type { WidgetField } from "../registry";
import type { DataSpec, DateGranularity, Measure } from "../data/source-types";
import type { AggRow } from "../data/query";
import { dateBucketKeys } from "../data/query";
import { resolveDateRange } from "../data/date-range";
import { chartWidget, NO_ZOOM_REASON, REF_LINES_FIELD, refLinesOf, sliceByZoom, zoomField, type ChartDef, type ChartModelCtx, type ModelResult } from "./chart-contract";
import type { RefLine } from "../data/ref-lines";
import { paintRefLegend } from "./ref-legend";
import { textZoom, type ZoomRange, zoomFromDrag, type Zoom } from "../data/zoom";
import { attachDragSelect } from "./zoom-drag";
import { escapeSvgText, sparkPath } from "./chart-primitives";
import { ACCENT_ROLES, accentRole, roleVar, seriesModel, type AccentRole, type SeriesModel } from "./chart-models";
import { formatCompact, formatMeasure } from "./format-number";
import { lifeCard, str } from "./life-kit";
import { fmtCompact, type MetricRow } from "./dc-1-models";
import type { GroupSeries } from "./dc-4-models";
import { paintSparkRows } from "./dc-1-pack";
import { paintLine } from "./dc-2-pack";
import { paintArea } from "./dc-4-pack";
import { deltaOf, type Delta } from "../data/compare-period";
import { paintDelta } from "./compare-delta";
import { vt, monthShort } from "../i18n";

export const LINE_STYLES = ["area", "card", "stacked", "spark", "rows"] as const;
type LineStyle = (typeof LINE_STYLES)[number];

export type LineModel =
  | { style: "area"; series: SeriesModel[]; n: number; granularity: DateGranularity; keys: string[]; zoomed: boolean; head?: CompareHead; prior?: PriorSeries; refs?: RefLine[] }
  | { style: "card"; values: number[]; labels: Array<{ i: number; text: string }> }
  | { style: "stacked"; group: GroupSeries; keys: string[] }
  | { style: "spark"; value: string; counts: number[]; delta: { text: string; dir: "up" | "down" }; label?: string; accent: AccentRole }
  | { style: "rows"; rows: MetricRow[] };

/** #59 — tổng ▲/▼ ở đầu biểu đồ khi So sánh bật. */
interface CompareHead { value: string; current?: string; delta: Delta }
/** #59 — chuỗi kỳ trước đã dời về cùng trục (Chỉ số 1), nét đứt, màu Trung tính. */
interface PriorSeries { values: number[]; label: string }

/** Số mốc mặc định của từng Kiểu dáng = cửa sổ của Kiểu cũ (line-area 30, dc-line 10 tháng, stacked 8 tháng, spark 14, rows 7). */
const DEFAULT_DAYS: Record<LineStyle, number> = { area: 30, card: 10, stacked: 8, spark: 14, rows: 7 };

/** #56 — Đường + vùng nền và Miền xếp chồng có trục thời gian liên tục; thẻ xu hướng / số + sparkline / danh sách thì không. */
const zoomableStyle = (c: Record<string, unknown>): boolean => c.lineStyle === undefined || c.lineStyle === "area" || c.lineStyle === "stacked";

const FIELDS: WidgetField[] = [
  { key: "title", label: vt("Tiêu đề"), type: "text" },
  {
    key: "lineStyle",
    label: vt("Kiểu (đường + nền · thẻ xu hướng · miền xếp chồng · số + sparkline · danh sách chỉ số)"),
    type: "select",
    options: [...LINE_STYLES],
    optionLabels: { area: vt("Đường + vùng nền"), card: vt("Thẻ xu hướng"), stacked: vt("Miền xếp chồng"), spark: vt("Số + sparkline"), rows: vt("Danh sách chỉ số") },
    group: "style",
  },
  zoomField((c) => (zoomableStyle(c) ? undefined : NO_ZOOM_REASON)),
  {
    key: "comparePrevLine",
    label: vt("Vẽ chuỗi kỳ trước"),
    type: "toggle",
    defaultOff: true,
    group: "style",
    disabledReason: (c) => (c.lineStyle === undefined || c.lineStyle === "area" ? undefined : vt("Chỉ áp cho kiểu Đường + vùng nền")),
  },
  REF_LINES_FIELD,
  { key: "days", label: vt("Số mốc xét (trống = mặc định của kiểu)"), type: "number" },
  { key: "top", label: vt("Số nhóm (miền xếp chồng, mặc định 3)"), type: "number", group: "style" },
  { key: "label", label: vt("Nhãn (số + sparkline)"), type: "text", group: "style" },
  { key: "accent", label: vt("Màu nhấn (số + sparkline)"), type: "select", options: [...ACCENT_ROLES], group: "style" },
];

/* ---------- Cửa sổ thời gian (chuyển từ chart-pack, #38) ---------- */

/** Số bucket `granularity` từ `from` đến `to` (tính CẢ hai đầu). Luôn >= 1. */
function bucketsBetween(from: Date, to: Date, granularity: DateGranularity): number {
  if (granularity === "month") return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1;
  const perBucket = (granularity === "week" ? 7 : 1) * 86400000;
  return Math.max(1, Math.floor((to.getTime() - from.getTime()) / perBucket) + 1);
}

/** Trần an toàn số mốc vẽ trên 1 SVG (chống "Tất cả" trên vault nhiều năm làm phình path). */
const MAX_TIME_BUCKETS = 400;
const clampBuckets = (n: number, min: number): number => Math.max(min, Math.min(MAX_TIME_BUCKETS, n));

/**
 * S9.4b — số mốc trục thời gian: `DataSpec.dateRange` là nguồn hạng nhất; `{all:true}` → suy từ mốc CŨ NHẤT có dữ liệu;
 * KHÔNG có dateRange → `days` (back-compat).
 */
function timeBuckets(spec: DataSpec, fallbackDays: number, granularity: DateGranularity, minBuckets: number, earliestKey?: string): number {
  const range = spec.dateRange;
  if (!range) return fallbackDays;
  const now = new Date();
  const { from, buckets } = resolveDateRange(range, now);
  if (from) return clampBuckets(bucketsBetween(from, now, granularity), minBuckets);
  if (!earliestKey) return buckets > 0 ? buckets : fallbackDays;
  const earliest = new Date(earliestKey.length === 7 ? `${earliestKey}-01` : earliestKey);
  if (Number.isNaN(earliest.getTime())) return fallbackDays;
  return clampBuckets(bucketsBetween(earliest, now, granularity), minBuckets);
}

/** Khoá mốc đúng định dạng của granularity (tháng "YYYY-MM", ngày/tuần "YYYY-MM-DD") — mẫu trộn cả hai. */
const keyFits = (key: string, g: DateGranularity) => key.length === (g === "month" ? 7 : 10);

/** Hàng không Breakdown → `n` mốc gần nhất, mốc thiếu = 0 cho mọi Chỉ số. */
function fillWindow(rows: AggRow[], n: number, g: DateGranularity, measures: Measure[]): AggRow[] {
  const flat = rows.filter((r) => r.breakdown === undefined);
  const byKey = new Map(flat.map((r) => [r.dimension, r.values]));
  // #60 — mốc trống của Chỉ số Lũy kế giữ mức lũy kế của mốc có dữ liệu gần nhất trước nó (kể cả trước cửa sổ), không rơi về 0.
  const sorted = measures.some((m) => m.calc === "running") ? [...flat].sort((a, b) => (a.dimension < b.dimension ? -1 : 1)) : [];
  let j = 0;
  let last: AggRow["values"] | undefined;
  return dateBucketKeys(n, g).map((k) => {
    while (j < sorted.length && sorted[j].dimension <= k) last = sorted[j++].values;
    return { dimension: k, values: byKey.get(k) ?? measures.map((m, i) => (m.calc === "running" ? last?.[i] ?? 0 : 0)) };
  });
}

const monthLabel = (ym: string) => monthShort(Number(ym.slice(5)));
const dayLabel = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

/* ---------- Mô hình từng Kiểu dáng ---------- */

function deltaFromCounts(counts: number[]): { text: string; dir: "up" | "down" } {
  const half = Math.floor(counts.length / 2) || 1;
  const first = counts.slice(0, half).reduce((a, b) => a + b, 0);
  const second = counts.slice(half).reduce((a, b) => a + b, 0);
  const pct = Math.round(((second - first) / (first || 1)) * 100);
  const dir: "up" | "down" = pct < 0 ? "down" : "up";
  return { text: (dir === "down" ? "▼ " : "▲ ") + Math.abs(pct) + "%", dir };
}

/** Mỗi Chỉ số = 1 dòng: giá trị kỳ mới nhất, % đổi so kỳ trước, `points` kỳ gần nhất (như metricRows cũ). */
export function metricSeries(rows: AggRow[], spec: DataSpec, points: number): MetricRow[] {
  const g = spec.dimension?.granularity ?? "day";
  const dated = rows.filter((r) => r.breakdown === undefined && keyFits(r.dimension, g)).sort((a, b) => a.dimension.localeCompare(b.dimension));
  const out: MetricRow[] = [];
  spec.measures.forEach((m, i) => {
    // shortcut: kỳ không có giá trị Chỉ số này mà Chỉ số khác có thì aggregate() trả 0 (không phải trống) — đúng khi mỗi note = 1 kỳ đủ số.
    const vals = dated.map((r) => r.values[i]).filter((v): v is number => typeof v === "number");
    if (!vals.length) return;
    const last = vals[vals.length - 1];
    const prev = vals.length > 1 ? vals[vals.length - 2] : null;
    const pct = prev ? Math.round(((last - prev) / Math.abs(prev)) * 1000) / 10 : 0;
    out.push({ label: m.label || m.prop || "", v: fmtCompact(last), unit: "", delta: `${pct >= 0 ? "+" : ""}${pct}%`, dir: pct < 0 ? "down" : "up", spark: vals.slice(-points) });
  });
  return out;
}

/** Miền xếp chồng: `n` mốc tháng, `top` nhóm có tổng lớn nhất trong cửa sổ (như monthlyGroups cũ). */
function stackedGroups(rows: AggRow[], n: number, g: DateGranularity, top: number, zoom?: ZoomRange): { group: GroupSeries; keys: string[] } {
  const all = dateBucketKeys(n, g);
  // #56 — Thu phóng cắt cửa sổ đã lấp đủ; đoạn lạc ngoài cửa sổ (<2 mốc) → toàn cảnh.
  const cut = zoom ? all.filter((k) => k >= zoom.from && k <= zoom.to) : all;
  const keys = cut.length >= 2 ? cut : all;
  const inRange = rows.filter((r) => r.breakdown !== undefined && all.includes(r.dimension));
  const totals = new Map<string, number>();
  for (const r of inRange) totals.set(r.breakdown!, (totals.get(r.breakdown!) ?? 0) + (r.values[0] ?? 0));
  const names = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, top).map(([k]) => k);
  return {
    keys,
    group: {
      periods: keys.map(g === "month" ? monthLabel : dayLabel),
      series: names.map((name) => ({ name, values: keys.map((k) => inRange.find((r) => r.breakdown === name && r.dimension === k)?.values[0] ?? 0) })),
    },
  };
}

function lineModel(rows: AggRow[], ctx: ChartModelCtx): ModelResult<LineModel> {
  if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
  const c = ctx.config;
  const style: LineStyle = LINE_STYLES.includes(c.lineStyle as never) ? (c.lineStyle as LineStyle) : "area";
  const g: DateGranularity = ctx.spec.dimension?.granularity ?? "day";
  const days = Number(c.days) > 0 ? Math.round(Number(c.days)) : DEFAULT_DAYS[style];
  const allNull = { kind: "empty" as const, reason: "allNull" as const };
  if (style === "area") {
    const earliest = ctx.spec.dateRange && "all" in ctx.spec.dateRange ? rows.map((r) => r.dimension).sort()[0] : undefined;
    const n = timeBuckets(ctx.spec, Math.max(4, days), g, 4, earliest);
    const filled = fillWindow(rows, n, g, ctx.spec.measures);
    // #56 — Thu phóng chỉ cắt cửa sổ đã lấp đủ (không đổi truy vấn, không đụng Phạm vi ngày); đoạn lạc ngoài cửa sổ → toàn cảnh.
    const zoom = textZoom(ctx.zoom);
    const cut = zoom ? sliceByZoom(filled, zoom) : filled;
    const zoomed = cut.length >= 2;
    const win = zoomed ? cut : filled;
    const series = seriesModel(win, ctx.spec.measures).map((s, i, all) => ({ ...s, color: ctx.color.series(i, all.length) }));
    const cmp = ctx.compare;
    const total = ctx.overall?.[0]?.values[0] ?? null;
    const head: CompareHead | undefined = cmp
      ? { value: total === null ? "—" : ctx.formatExplicit ? ctx.format(total) : formatMeasure(total), current: cmp.currentText, delta: deltaOf(total, cmp.overall?.[0]?.values[0], cmp) }
      : undefined;
    const wantPrior = (c.comparePrevLine === true || c.comparePrevLine === "true") && cmp?.rows && cmp.priorText;
    const priorKeys = new Map(fillWindow(cmp?.rows ?? [], n, g, ctx.spec.measures).map((r) => [r.dimension, r.values[0] ?? 0]));
    const prior: PriorSeries | undefined = wantPrior ? { values: win.map((r) => priorKeys.get(r.dimension) ?? 0), label: cmp.priorText!.replace(/^so với /, "") } : undefined;
    // #64 — đường tham chiếu trên Chỉ số 1 của các mốc đang vẽ (đã lấp đủ, đã Thu phóng).
    const refs = refLinesOf(series[0]?.values ?? [], ctx);
    return { kind: "ok", model: { style, series, n: win.length, granularity: g, keys: win.map((r) => r.dimension), zoomed, ...(head ? { head } : {}), ...(prior ? { prior } : {}), ...(refs.length ? { refs } : {}) } };
  }
  if (style === "card") {
    const keys = dateBucketKeys(days, g);
    const values = fillWindow(rows, days, g, ctx.spec.measures.slice(0, 1)).map((r) => r.values[0] ?? 0);
    if (!values.some((v) => v)) return allNull;
    const step = (days - 1) / 4;
    const labels = [0, 1, 2, 3, 4].map((k) => ({ i: k * step, text: (g === "month" ? monthLabel : dayLabel)(keys[Math.round(k * step)]) }));
    return { kind: "ok", model: { style, values, labels } };
  }
  if (style === "stacked") {
    const { group, keys } = stackedGroups(rows, days, g, Number(c.top) > 0 ? Math.round(Number(c.top)) : 3, textZoom(ctx.zoom));
    return group.series.length ? { kind: "ok", model: { style, group, keys } } : allNull;
  }
  if (style === "spark") {
    const n = Math.max(2, days);
    const counts = fillWindow(rows, n, g, ctx.spec.measures).map((r) => r.values[0] ?? 0);
    // Đường luôn ĐẾM theo mốc (Chỉ số 1); số lớn = Chỉ số 2 nếu có, không thì đếm mọi bản ghi — như kpi-spark cũ.
    const metric = ctx.spec.measures.length > 1;
    const raw = ctx.overall ? ctx.overall[0]?.values[metric ? 1 : 0] ?? null : counts.reduce((a, b) => a + b, 0);
    const value = raw === null ? "—" : ctx.formatExplicit ? ctx.format(raw) : metric ? formatMeasure(raw) : formatCompact(raw);
    return { kind: "ok", model: { style, value, counts, delta: deltaFromCounts(counts), label: str(c.label, "") || undefined, accent: accentRole(c.accent) } };
  }
  const out = metricSeries(rows, ctx.spec, days);
  return out.length ? { kind: "ok", model: { style: "rows", rows: out } } : allNull;
}

/* ---------- Vẽ ---------- */

function periodStart(n: number, granularity: DateGranularity): Date {
  const d = new Date();
  if (granularity === "month") d.setMonth(d.getMonth() - (n - 1));
  else if (granularity === "week") d.setDate(d.getDate() - (n - 1) * 7);
  else d.setDate(d.getDate() - (n - 1));
  return d;
}

/**
 * S9.4b — mỗi series 1 đường. MỘT series: đường + vùng nền, thang tự co. Từ 2 series: bỏ vùng nền, THANG CHUNG.
 * null (percent-of-total mẫu-0) coi như 0 CHỈ để vẽ điểm.
 */
function lineAreaSvg(series: SeriesModel[], days: number, granularity: DateGranularity, zoomKeys?: string[], prior?: number[], refs: RefLine[] = []): string {
  const w = 560,
    h = 130;
  const single = series.length <= 1;
  const numeric = series.map((s) => s.values.map((v) => v ?? 0));
  const all = numeric.flat();
  // #59 — chuỗi kỳ trước vẽ CÙNG thang với kỳ này.
  // #64 — đường tham chiếu cũng vào thang chung (Mục tiêu ngoài dải dữ liệu vẫn thấy được).
  const both = [...all, ...(prior ?? []), ...refs.flatMap((l) => [l.from, l.to])];
  const scale = (single && !prior && !refs.length) || !both.length ? undefined : { min: Math.min(...both), max: Math.max(...both) };
  const paths = series
    .map((s, si) => {
      const line = sparkPath(numeric[si], w, h, "line", scale);
      const area = single ? sparkPath(numeric[si], w, h, "area", scale) : "";
      return [area ? `<path d="${area}" fill="${s.color}" opacity="0.14"/>` : "", line ? `<path d="${line}" fill="none" stroke="${s.color}" stroke-width="2.2"/>` : ""].join("\n    ");
    })
    .join("\n    ");
  const priorLine = prior ? sparkPath(prior, w, h, "line", scale) : "";
  const priorPath = priorLine ? `<path class="pdw-linearea-prior" d="${priorLine}" fill="none" stroke="var(--pd-muted)" stroke-width="1.5" stroke-dasharray="5 4"/>` : "";
  const refPaths = refSvg(refs, w, h, scale);
  const today = new Date();
  const start = periodStart(days, granularity);
  const fmt = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  // Đang phóng: nhãn hai đầu lấy từ khoá mốc ("YYYY-MM" → MM/YYYY, "YYYY-MM-DD" → DD/MM).
  const keyText = (k: string) => (k.length === 7 ? `${k.slice(5)}/${k.slice(0, 4)}` : dayLabel(k));
  const [fromText, toText] = zoomKeys ? [keyText(zoomKeys[0]), keyText(zoomKeys[zoomKeys.length - 1])] : [fmt(start), fmt(today)];
  return `<svg viewBox="0 0 ${w} ${h + 20}" class="pdw-linearea-svg" preserveAspectRatio="none" aria-hidden="true">
    ${refPaths}
    ${paths}
    ${priorPath}
    <text x="2" y="${h + 15}" font-size="10" font-family="var(--font-monospace)" fill="var(--text-faint)">${escapeSvgText(fromText)}</text>
    <text x="${w - 2}" y="${h + 15}" text-anchor="end" font-size="10" font-family="var(--font-monospace)" fill="var(--text-faint)">${escapeSvgText(toText)}</text>
  </svg>`;
}

/**
 * #64 — đường tham chiếu: nét CHẤM tròn mảnh (khác nét đứt "5 4" của chuỗi kỳ trước #59), dải = nền nhạt;
 * vẽ DƯỚI chuỗi dữ liệu. Cùng công thức y với sparkPoints để nằm đúng thang.
 */
function refSvg(refs: RefLine[], w: number, h: number, scale?: { min: number; max: number }): string {
  if (!scale) return "";
  const y = (v: number) => (h - ((v - scale.min) / (scale.max - scale.min || 1)) * (h - 3) - 1.5).toFixed(1);
  return refs
    .map((l) =>
      l.band
        ? `<rect class="pdw-ref-band" x="0" y="${y(l.to)}" width="${w}" height="${(Number(y(l.from)) - Number(y(l.to))).toFixed(1)}" fill="${l.color}" opacity="0.1"/>`
        : `<path class="pdw-ref-line" d="M 0.0 ${y(l.from)} L ${w}.0 ${y(l.to)}" fill="none" stroke="${l.color}" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="0.1 4" vector-effect="non-scaling-stroke"/>`
    )
    .join("\n    ");
}

function sparkSvg(values: number[], accent: AccentRole): string {
  const w = 120,
    h = 40;
  const color = roleVar(accent);
  const line = sparkPath(values, w, h, "line");
  if (!line) return "";
  const area = sparkPath(values, w, h, "area");
  return `<svg viewBox="0 0 ${w} ${h}" class="pdw-kpispark-svg" preserveAspectRatio="none" aria-hidden="true"><path d="${area}" fill="${color}" opacity="0.16"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2"/></svg>`;
}

function paintLineModel(el: HTMLElement, m: LineModel, c: Record<string, unknown>, zoom?: (r: Zoom) => void): void {
  const title = typeof c.title === "string" ? c.title : "";
  if (m.style === "area") {
    el.addClass("pdw", "pdw-linearea");
    if (title) el.createDiv({ cls: "pdw-linearea-title", text: title });
    if (m.head) {
      const head = el.createDiv({ cls: "pdw-cmp-head" });
      head.createEl("b", { text: m.head.value });
      paintDelta(head, m.head.delta);
    }
    const body = el.createDiv({ cls: "pdw-linearea-body" });
    setSvgMarkup(body, lineAreaSvg(m.series, m.n, m.granularity, m.zoomed ? m.keys : undefined, m.prior?.values, m.refs));
    if (m.prior) {
      const lg = el.createDiv({ cls: "pdw-cmp-legend" });
      const item = (cls: string, text: string) => { const it = lg.createSpan(); it.createEl("i", { cls }); it.appendText(text); };
      item("", m.head?.current ?? "");
      item("is-dash", m.prior.label);
    }
    if (m.refs) paintRefLegend(el, m.refs.map((l) => ({ text: l.text, color: l.color, band: !!l.band })));
    if (zoom) attachDragSelect(body, (f0, f1) => zoomFromDrag(m.keys, f0, f1), zoom);
    if (m.series.length > 1) {
      body.addClass("pdw-linearea-body--legend");
      const legend = body.createDiv({ cls: "pdw-linearea-legend" });
      for (const s of m.series) {
        const it = legend.createDiv({ cls: "pdw-linearea-legend-item" });
        it.createSpan({ cls: "pdw-linearea-dot" }).style.background = s.color;
        it.createSpan({ text: s.label });
      }
    }
    return;
  }
  if (m.style === "spark") {
    el.addClass("pdw", "pdw-kpispark");
    el.setAttribute("data-accent", m.accent);
    if (m.label) el.createDiv({ cls: "pdw-kpispark-label", text: m.label });
    const top = el.createDiv({ cls: "pdw-kpispark-top" });
    top.createDiv({ cls: "pdw-kpispark-value", text: m.value });
    setSvgMarkup(top.createDiv({ cls: "pdw-kpispark-spark" }), sparkSvg(m.counts, m.accent));
    el.createDiv({ cls: "pdw-kpispark-delta" }).createSpan({ cls: `pd-chip pd-chip-${m.delta.dir === "down" ? "red" : "green"}`, text: m.delta.text });
    return;
  }
  if (m.style === "card") return paintLine(lifeCard(el, { title: str(title, vt("Xu hướng theo thời gian")), icon: "line-chart", type: vt("Đường"), sub: vt("Đường đơn có vùng nền"), cls: "pdw-dc-line" }), m);
  if (m.style === "stacked") {
    const body = lifeCard(el, { title: str(title, vt("Lưu lượng theo nguồn")), icon: "waves", type: vt("Miền xếp chồng"), sub: vt("Tổng và cơ cấu theo thời gian"), cls: "pdw-dc-area" });
    paintArea(body, m.group);
    // Trục thời gian chiếm trọn bề ngang SVG (paintArea: x từ 0 đến W) → đo theo thẻ SVG.
    if (zoom) attachDragSelect(body, (f0, f1) => zoomFromDrag(m.keys, f0, f1), zoom, { measure: () => body.querySelector("svg") });
    return;
  }
  paintSparkRows(lifeCard(el, { title: str(title, vt("Chỉ số theo dõi")), icon: "activity", type: vt("Danh sách chỉ số"), sub: vt("Danh sách chỉ số + xu hướng"), cls: "pdw-lp-dc-sparkrows" }), m.rows);
}

/** Mẫu: mốc ngày (14 ngày) + mốc tháng (10 tháng, kèm 3 nhóm) để mọi Kiểu dáng đi qua CÙNG model(). */
function sampleRows(): AggRow[] {
  const days = dateBucketKeys(14, "day").map((k, i) => ({ dimension: k, values: [Math.max(1, Math.round(3 + 2.4 * Math.sin(i / 2.1) + i * 0.15))] }));
  const months = dateBucketKeys(10, "month");
  const total = months.map((k, i) => ({ dimension: k, values: [32 + i * 5 + (i % 2 ? -4 : 3)] }));
  const groups = ["Web", "App", "API"].flatMap((b, gi) => months.map((k, i) => ({ dimension: k, breakdown: b, values: [20 - gi * 5 + i * (3 - gi)] })));
  return [...days, ...total, ...groups];
}

/** Định nghĩa Đường. Kiểu id giữ "line-area" để widget/pack cũ không phải đổi chỗ. */
export const lineChart: ChartDef<LineModel> = {
  type: "line-area",
  title: vt("Đường"),
  icon: "line-chart",
  desc: vt("Xu hướng theo thời gian — đường + nền, thẻ xu hướng, miền xếp chồng, số + sparkline, danh sách chỉ số"),
  defaultSize: { w: 6, h: 3 },
  group: "charts",
  data: { dimensions: 1, measures: [1, 6], supportsBreakdown: true, dimensionKind: "date" },
  fields: FIELDS,
  overall: true,
  sample: sampleRows(),
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "day" }, measures: [{ agg: "count" }] }),
  model: lineModel,
  zoomable: zoomableStyle,
  paint: (el, m, io) => paintLineModel(el, m, io.config, m.style === "area" || m.style === "stacked" ? io.zoom : undefined),
};

export const contractLine = chartWidget(lineChart);
