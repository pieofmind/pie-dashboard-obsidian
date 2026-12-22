// #37 (ADR-0012) — Kiểu Cột trên hợp đồng biểu đồ chung: gộp bar-rank / dc-leaderboard / group-bars.
// 1 Phương diện, 1 Chỉ số, Breakdown xếp chồng. Biến thể là MỘT ô Kiểu dáng `barStyle`:
// rank (thanh ngang + số), leaderboard (số thứ hạng + thang `max`), total (tổng lớn + % trên số bản ghi).
// Màu đi qua Vai trò (--pd-accent / seriesColor). dc-grouped-bars (năm nay vs năm trước) và dc-databar (cột Δ)
// cần so kỳ / Chỉ số thứ hai — để lại cho ticket Đường/Bảng, không gộp ở đây.
import { formatEn } from "../data/format-number";
import type { WidgetField } from "../registry";
import { chartSpecOf, chartWidget, REF_LINES_FIELD, refLinesOf, SORT_CHANGE_FIELD, zoomField, type ChartDef } from "./chart-contract";
import { refAt } from "../data/ref-lines";
import { paintRefLegend, type RefLegendItem } from "./ref-legend";
import { textZoom, zoomFromDrag } from "../data/zoom";
import { attachDragSelect } from "./zoom-drag";
import { formatCompact } from "./format-number";
import { h, lifeCard, mono, str } from "./life-kit";
import { STATE_COLOR, stateIcon, taskState } from "../views/task-tones";
import { vt } from "../i18n";

export const BAR_STYLES = ["rank", "leaderboard", "total"] as const;
type BarStyle = (typeof BAR_STYLES)[number];

interface BarSeg { label: string; width: number; color: string }
/** #64 — vạch/dải tham chiếu trên một thanh, theo % của thang. */
interface BarRef { left: number; width?: number; color: string }
interface BarRow { key: string; label: string; value: number | null; text: string; width: number; color: string; pct?: string; segs: BarSeg[]; refs: BarRef[] }

/** Thanh không nhấn: xám như group-bars cũ (.pdw-gb-track i). */
const REST = "color-mix(in srgb, var(--text-normal) 28%, transparent)";

/** Màu một thanh: Phương diện Trạng thái → màu Trạng thái Pie Tasks theo nhãn (nhãn lạ xám); tổng + % → nhóm nhấn accent, còn lại xám; còn lại accent. */
function barColor(key: string, status: boolean, style: BarStyle, hot: string | undefined): string {
  if (status) {
    const st = taskState(key);
    return st === "open" ? REST : STATE_COLOR[st];
  }
  return style === "total" && key !== hot ? REST : "var(--pd-accent)";
}
export interface BarModel { style: BarStyle; keys: string[]; rows: BarRow[]; total?: string; unit?: string; hot?: string; legend: Array<{ label: string; color: string }>; refLegend: RefLegendItem[] }

const BAR_DEFAULT_SPEC = () => ({ dimension: { prop: "status" }, measures: [{ agg: "count" as const }] });
/** #56 — chỉ phóng được khi Phương diện là ngày (có mức gộp thời gian): cột theo ngày/tuần/tháng. */
const barZoomable = (c: Record<string, unknown>): boolean => !!chartSpecOf(c, BAR_DEFAULT_SPEC).dimension?.granularity;

const FIELDS: WidgetField[] = [
  { key: "title", label: vt("Tiêu đề"), type: "text" },
  { key: "barStyle", label: vt("Kiểu (thanh xếp hạng · bảng xếp hạng · tổng + %)"), type: "select", options: [...BAR_STYLES], optionLabels: { rank: vt("Thanh xếp hạng"), leaderboard: vt("Bảng xếp hạng"), total: vt("Tổng + phần trăm") }, group: "style" },
  { key: "max", label: vt("Thang tối đa (bảng xếp hạng)"), type: "number", placeholder: "100", group: "style" },
  { key: "unit", label: vt("Đơn vị sau tổng (tổng + %)"), type: "text", placeholder: vt("mục"), group: "style" },
  { key: "highlight", label: vt("Nhóm tô màu nhấn (trống = nhóm lớn nhất)"), type: "text", group: "style" },
  REF_LINES_FIELD,
  { key: "allowCrossFilter", label: vt("Cho phép lọc chéo"), type: "toggle" },
  zoomField((c) => (barZoomable(c) ? undefined : vt("Phương diện không phải ngày — không có trục thời gian để phóng to"))),
  SORT_CHANGE_FIELD,
];

/** Số in như Kiểu cũ của từng biến thể khi chưa đặt numberFormat (giữ số hiển thị y hệt sau migration). */
function textOf(style: BarStyle, v: number | null, fmt: (n: number | null) => string, explicit: boolean): string {
  if (v === null) return "—";
  if (explicit || style === "rank") return fmt(v);
  // leaderboard + tổng: 1 số lẻ (aggregate không làm tròn TB, #38) — số nguyên in y cũ.
  return Math.abs(v) > 999 && style === "leaderboard" ? formatCompact(v) : String(Math.round(v * 10) / 10);
}

/** Định nghĩa Cột trên hợp đồng. Kiểu id giữ "bar-rank" để widget/pack cũ không phải đổi chỗ. */
export const barChart: ChartDef<BarModel> = {
  type: "bar-rank",
  title: vt("Cột"),
  icon: "bar-chart-horizontal",
  desc: vt("Thanh ngang theo nhóm — xếp hạng, bảng điểm, hoặc tổng + phần trăm"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: { dimensions: 1, measures: [1, 1], supportsBreakdown: true, dimensionKind: "any" },
  fields: FIELDS,
  zoomable: barZoomable,
  sample: [{ dimension: vt("Nguyễn An"), values: [94] }, { dimension: vt("Trần Bình"), values: [86] }, { dimension: vt("Lê Cường"), values: [78] }, { dimension: vt("Phạm Dung"), values: [67] }],
  defaultSpec: BAR_DEFAULT_SPEC,
  model(rows, ctx) {
    if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
    const c = ctx.config;
    const style: BarStyle = BAR_STYLES.includes(c.barStyle as never) ? (c.barStyle as BarStyle) : "rank";
    // Gom hàng theo Phương diện (Breakdown → nhiều hàng cùng nhãn = đoạn xếp chồng), giữ thứ tự aggregate().
    let order: string[] = [];
    const byDim = new Map<string, Array<{ breakdown?: string; value: number | null }>>();
    const labelOf = new Map<string, string>();
    for (const r of rows) {
      if (r.label !== undefined) labelOf.set(r.dimension, r.label);
      if (!byDim.has(r.dimension)) { byDim.set(r.dimension, []); order.push(r.dimension); }
      byDim.get(r.dimension)!.push({ breakdown: r.breakdown, value: r.values[0] });
    }
    // #56 — Thu phóng cắt các mốc ngày (sắp tăng dần theo mặc định); đoạn lạc ngoài (<2 mốc) → toàn cảnh.
    const z = textZoom(ctx.zoom);
    if (z) {
      const cut = order.filter((d) => d >= z.from && d <= z.to);
      if (cut.length >= 2) order = cut;
    }
    const sumOf = (parts: Array<{ value: number | null }>) => (parts.every((p) => p.value === null) ? null : parts.reduce((a, p) => a + (p.value ?? 0), 0));
    const totals = order.map((d) => sumOf(byDim.get(d)!));
    if (totals.every((v) => v === null)) return { kind: "empty", reason: "allNull" };
    const refs = refLinesOf(totals, ctx);
    // #64 — thang nới theo đường tham chiếu để vạch Mục tiêu lớn hơn mọi thanh không bị cắt.
    const top = Math.max(0, ...totals.map((v) => v ?? 0), ...refs.flatMap((l) => [l.from, l.to]));
    const max = style === "leaderboard" ? Math.max(Number(c.max) || 100, top) || 1 : top || 1;
    const pct = (v: number) => (Math.max(0, v) / max) * 100;
    const refsAt = (i: number): BarRef[] => refs.map((l) => (l.band ? { left: pct(l.from), width: pct(l.to) - pct(l.from), color: l.color } : { left: pct(refAt(l, i, order.length)), color: l.color }));
    const bdLabels = [...new Set(rows.map((r) => r.breakdown).filter((b): b is string => b !== undefined))];
    const color = (b: string) => ctx.color.label(bdLabels.indexOf(b), bdLabels.length, b);
    const explicit = !!c.numberFormat;
    const status = ctx.spec.dimension?.prop === "status";
    const hot = style === "total" ? str(c.highlight, "") || order[0] : undefined;
    // "Tổng + %": Chỉ số đếm → tổng là số bản ghi; Chỉ số khác (sum/avg…) → tổng các nhóm, không phải số dòng.
    const whole = (ctx.spec.measures[0]?.agg ?? "count") === "count" ? ctx.itemCount : totals.reduce<number>((a, v) => a + (v ?? 0), 0);
    const out: BarRow[] = order.map((d, i) => ({
      key: d,
      label: labelOf.get(d) ?? d,
      value: totals[i],
      text: textOf(style, totals[i], ctx.format, explicit),
      width: ((totals[i] ?? 0) / max) * 100,
      color: barColor(d, status, style, hot),
      ...(style === "total" ? { pct: `${Math.round(((totals[i] ?? 0) / (whole || 1)) * 100)}%` } : {}),
      segs: byDim.get(d)!.filter((p) => p.breakdown !== undefined).map((p) => ({ label: p.breakdown!, width: ((p.value ?? 0) / max) * 100, color: color(p.breakdown!) })),
      refs: refsAt(i),
    }));
    const model: BarModel = { style, keys: order, rows: out, legend: bdLabels.map((b) => ({ label: b, color: color(b) })), refLegend: refs.map((l) => ({ text: l.text, color: l.color, band: !!l.band })) };
    if (style === "total") {
      model.total = explicit ? ctx.format(whole) : formatEn(whole);
      model.unit = str(c.unit, vt("mục"));
      model.hot = hot;
    }
    return { kind: "ok", model };
  },
  paint(el, m, io) {
    const c = io.config;
    const body = lifeCard(el, { title: str(c.title, vt("Theo nhóm")), icon: "bar-chart-horizontal", type: m.style === "leaderboard" ? vt("Xếp hạng") : vt("Nhóm"), sub: "", cls: "pdw-barrank" });
    const pick = io.crossFilter;
    const status = (c.dataSpec as { dimension?: { prop?: string } } | undefined)?.dimension?.prop === "status";
    if (m.total !== undefined) {
      const tot = body.createDiv({ cls: "pdw-gb-tot" });
      tot.createEl("b", { text: m.total });
      tot.createSpan({ text: m.unit });
    }
    const rowEls: HTMLElement[] = [];
    m.rows.forEach((r, i) => {
      const row = body.createDiv({ cls: (m.style === "total" ? "pdw-gb-row" : "pdw-barrank-row") + (r.key === m.hot ? " is-hot" : "") });
      if (m.style === "leaderboard") mono(h(row, "span", `width:18px;height:18px;border-radius:calc(6 * var(--pd-ru));display:grid;place-items:center;font-size:10.5px;flex:0 0 auto;${i === 0 ? "background:var(--pd-accent);color:var(--text-on-accent)" : "background:var(--pd-hair);color:var(--pd-muted)"}`, String(i + 1)));
      const name = row.createSpan({ cls: m.style === "total" ? "pdw-gb-nm" : "pdw-barrank-label", text: r.label });
      if (status && m.style === "total") stateIcon(name, taskState(r.label));
      const track = row.createDiv({ cls: m.style === "total" ? "pdw-gb-track" : "pdw-barrank-track" + (r.segs.length ? " pdw-barrank-track-stacked" : "") });
      if (r.segs.length) r.segs.forEach((s) => track.createDiv({ cls: "pdw-barrank-seg", attr: { style: `width:${s.width.toFixed(1)}%;background:${s.color}` } }));
      else track.createDiv({ cls: "pdw-barrank-fill", attr: { style: `width:${r.width.toFixed(1)}%;background:${r.color}` } });
      if (r.refs.length) track.addClass("has-ref");
      for (const ref of r.refs) track.createDiv({ cls: ref.width === undefined ? "pdw-ref-tick" : "pdw-ref-span", attr: { style: `left:${ref.left.toFixed(1)}%;${ref.width === undefined ? "" : `width:${ref.width.toFixed(1)}%;`}--pd-ref:${ref.color}` } });
      row.createSpan({ cls: m.style === "total" ? "pdw-gb-n" : "pdw-barrank-count mono", text: r.text });
      rowEls.push(row);
      if (r.pct) row.createSpan({ cls: "pdw-gb-p", text: r.pct });
      if (pick) {
        row.addClass("pd-chart-pick", "pd-clickable");
        row.setAttribute("data-value", r.key);
        row.setAttribute("role", "button");
        row.setAttribute("aria-label", vt("Lọc theo ") + r.label);
        row.onclick = () => pick(r.key);
      }
    });
    // Cột theo ngày: các hàng xếp dọc theo thời gian → kéo dọc để chọn đoạn.
    if (io.zoom) {
      const zoom = io.zoom;
      // Đo trục theo vùng từ hàng đầu đến hàng cuối (bỏ tiêu đề, tổng, chú giải).
      const span = () => {
        const a = rowEls[0]?.getBoundingClientRect();
        const b = rowEls[rowEls.length - 1]?.getBoundingClientRect();
        return a && b ? ({ getBoundingClientRect: () => ({ top: a.top, height: b.bottom - a.top }) as DOMRect }) : undefined;
      };
      attachDragSelect(body, (f0, f1) => zoomFromDrag(m.keys, f0, f1), zoom, { vertical: true, measure: span });
    }
    paintRefLegend(body, m.refLegend);
    if (m.legend.length) {
      const lg = body.createDiv({ cls: "pdw-barrank-legend" });
      m.legend.forEach((l) => {
        const it = lg.createDiv({ cls: "pdw-barrank-legend-item" });
        it.createSpan({ cls: "pdw-barrank-dot", attr: { style: `background:${l.color}` } });
        it.createSpan({ text: l.label });
      });
    }
  },
};

export const contractBar = chartWidget(barChart);
