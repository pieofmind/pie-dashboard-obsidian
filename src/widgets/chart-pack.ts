import { setSvgMarkup } from "../svg-markup";
import type { WidgetDef, WidgetField } from "../registry";
import { SOURCE_FIELD, hasBinding } from "../registry";
import type { CollectionItem, DataSpec, Measure } from "../data/source-types";
import { aggregate } from "../data/query";
import { MEASURE_AGGS } from "../data/source-types";
import { deriveDataSpec } from "../store";
import {
  arcPath,
  escapeSvgText,
} from "./chart-primitives";
import type { RingSpec } from "./chart-models";
import { categoryColor, gaugeModel } from "./chart-models";
import type { MeasureAgg } from "./chart-primitives";
import { contractPie } from "./pie-chart";
import { contractBar } from "./bar-chart";
import { contractLine } from "./line-chart";
import { h, mono } from "./life-kit";
import { loadBound } from "./bound-rows";
import { vt } from "../i18n";

/* ============================================================
   S3.2→S3.4 — Chart pack (widget data-bound category "data")
   Nguồn thiết kế: docs/design-handoff/Pie Dashboard - Widget
   Gallery (Data & Charts).html — wScorecard/wSparkRows/wDonut/
   wGauge/wRings/wLeaderboard/wLine. Bind dữ liệu qua ctx.data +
   resolveCollectionSpec y hệt kpiWidget (registry.ts); không có
   nguồn → sample data như collectionWidget.
   ============================================================ */

/* Palette dùng chung — định nghĩa ở chart-models.ts (series model cũng cần). */


/** Dùng CHUNG danh sách phép tính (source-types) — cấm chép bản sao (guard verify:agg-registry). */
const VALID_AGG: MeasureAgg[] = MEASURE_AGGS;

/* ---------- AD-10 — chart đọc DataSpec, tổng hợp qua engine chung `aggregate()` ---------- */

/**
 * DataSpec của widget: ưu tiên `config.dataSpec` (panel "Dữ liệu" ghi); thiếu thì suy tại chỗ
 * bằng ĐÚNG hàm migration dùng (`deriveDataSpec`) → back-compat tuyệt đối với config cũ.
 */
function specOf(c: Record<string, unknown>): DataSpec {
  const spec = c.dataSpec;
  return spec && typeof spec === "object" ? (spec as DataSpec) : (deriveDataSpec(c) as DataSpec);
}

/** Measure đầu tiên của spec (agg lạ/thiếu → count). */
function firstMeasure(spec: DataSpec): Measure {
  const m = spec.measures?.[0];
  const agg: MeasureAgg = m && VALID_AGG.includes(m.agg) ? m.agg : "count";
  return m?.prop ? { agg, prop: String(m.prop) } : { agg };
}

/** Field set chung cho mọi widget bind vault (y hệt collectionWidget) + bộ lọc riêng (E3b/AD-6). */
function sourceFields(): WidgetField[] {
  return [
    SOURCE_FIELD,
    { key: "filtersJson", label: vt("Bộ lọc riêng"), type: "filters" },
  ];
}

function percentDone(items: CollectionItem[]): number {
  if (!items.length) return 0;
  const done = items.filter((it) => it.properties.done).length;
  return Math.round((done / items.length) * 100);
}

/* ---------- S3.3 — donut / gauge / rings ---------- */

/* #37: Kiểu donut + bar-rank chuyển sang hợp đồng chung — xem pie-chart.ts / bar-chart.ts. */

/**
 * S18.3 (AD-12 R14) — `pct === null` (percent-of-total mẫu-0, gaugeModel không còn âm thầm hoá
 * 0) → cung rỗng (không có gì để vẽ) + nhãn "—", KHÔNG "0%"/"NaN%" (AC3: null hiện "—" ở nơi
 * render số, không rò NaN/Infinity ra UI).
 */
export function gaugeSvg(pct: number | null): string {
  const cx = 100,
    cy = 95,
    r = 76,
    sw = 16;
  const track = arcPath(cx, cy, r, -90, 90);
  const clamped = pct === null ? 0 : Math.max(0, Math.min(100, pct));
  const fill = pct !== null && clamped > 0 ? arcPath(cx, cy, r, -90, -90 + (clamped / 100) * 180) : "";
  const label = escapeSvgText(pct === null ? "—" : Math.round(clamped) + "%");
  return `<svg viewBox="0 0 200 110" class="pdw-gauge-svg" aria-hidden="true">
    <path d="${track}" fill="none" stroke="var(--pd-card-border)" stroke-width="${sw}" stroke-linecap="round"/>
    ${fill ? `<path d="${fill}" fill="none" stroke="var(--pd-accent)" stroke-width="${sw}" stroke-linecap="round"/>` : ""}
    <text x="${cx}" y="${cy - 10}" text-anchor="middle" font-size="30" font-weight="800" font-family="var(--font-monospace)" fill="var(--text-normal)">${label}</text>
  </svg>`;
}

/** D3. Gauge nửa vòng cung — % done hoặc value/target. */
/** Gauge cũ — #42 chỉ còn là nhánh `dataMode: percent-done` của `gauge` hợp đồng (tỉ lệ done chưa có Chỉ số). */
export const legacyGaugeWidget: WidgetDef = {
  type: "gauge",
  data: { dimensions: 0, measures: [1, 1] },
  title: "Gauge",
  icon: "gauge",
  desc: vt("Nửa vòng cung — % hoàn thành hoặc value/target"),
  defaultSize: { w: 3, h: 3 },
  category: "data",
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "dataMode", label: vt("Kiểu số"), type: "select", options: ["static", "percent-done", "count-target"] },
    { key: "value", label: vt("Giá trị (khi static)"), type: "number" },
    { key: "target", label: vt("Mục tiêu (mặc định 100)"), type: "number" },
    ...sourceFields(),
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    el.addClass("pdw", "pdw-gauge");
    if (c.title) el.createDiv({ cls: "pdw-gauge-title", text: c.title as string });
    const body = el.createDiv({ cls: "pdw-gauge-body" });
    const paint = (pct: number | null) => {
      body.empty();
      setSvgMarkup(body, gaugeSvg(pct));
    };
    // S15.1: nguồn ĐÃ cấu hình mà gộp ra rỗng (vd field đổi tên) → hiện trạng thái rỗng thật,
    // KHÔNG rơi về số tĩnh (68%) trông y như số thật.
    const paintEmpty = () => {
      body.empty();
      body.createDiv({ cls: "pdw-empty", text: vt("Gộp dữ liệu ra rỗng — kiểm tra nguồn/field") });
    };

    // Có nguồn → dữ liệu thật qua engine chung (AD-10): aggregate() → gaugeModel().
    // `percent-done` là ngữ nghĩa riêng của field cũ (tỉ lệ item done) mà DataSpec không diễn tả được → giữ nguyên.
    if (hasBinding(c)) {
      // dimensions:0 → ép về 1 dòng `__all__`, chỉ giữ measure đầu.
      const spec: DataSpec = { measures: [firstMeasure(specOf(c))] };
      const onItems = (items: CollectionItem[]) => {
        if (c.dataMode === "percent-done") {
          if (!items.length) return paintEmpty();
          return paint(percentDone(items));
        }
        // sourceConfigured=true: rows rỗng (items rỗng HOẶC measure/field mất khớp khi tổng hợp)
        // ⇒ gaugeModel trả null (rỗng thật), KHÔNG suy ra cfg.value tĩnh.
        const g = gaugeModel(aggregate(items, spec), c, true);
        if (!g) return paintEmpty();
        paint(g.percent);
      };
      if (!ctx.data) return void onItems([]);
      // Ô `limit` của biểu đồ = Top N NHÓM (cắt sau khi tổng hợp), không phải số mục được tải → bỏ khỏi truy vấn.
      // Đã gắn nguồn mà tải LỖI → khung lỗi thật (không số mẫu giả).
      return loadBound(body, "gauge", c, ctx, onItems, { query: (q) => { const { limit: _itemLimit, ...rest } = q ?? {}; return rest; } });
    }
    // Chưa cấu hình nguồn → giữ hành vi static cũ (thiếu `value` thì vẫn là mẫu 68%).
    // sourceConfigured mặc định false → gaugeModel([], c) không bao giờ null ở nhánh này.
    const g0 = Number.isFinite(Number(c.value)) ? gaugeModel([], c) : null;
    paint(g0 ? g0.percent : 68);
  },
};

/** Mẫu wActivityRings của prototype (hiện khi CHƯA cấu hình nguồn lẫn ringsJson). */
export const SAMPLE_RINGS: Array<RingSpec & { sub: string }> = [
  { label: vt("Vận động"), percent: 86, sub: "520/600 kcal" },
  { label: vt("Bài tập"), percent: 72, sub: vt("43/60 phút") },
  { label: vt("Đứng dậy"), percent: 58, sub: vt("7/12 giờ") },
];
/** Mẫu wCourse ("Course rings") — kiểu hiển thị `ringStyle: course`. */
export const SAMPLE_COURSES: Array<RingSpec & { sub?: string }> = [
  { label: "UX Design", percent: 90 },
  { label: "Python", percent: 62 },
  { label: vt("Tài chính"), percent: 100 },
  { label: vt("Nhiếp ảnh"), percent: 35 },
];
/** Màu 3 vòng theo đúng thứ tự prototype (đậm → nhạt trên Thang dữ liệu). */
const RING_COLORS = ["var(--pd-t1)", "var(--pd-t3)", "var(--pd-t4)"];

/** #42 — vẽ vòng (Activity 3 vòng lồng / Khóa học lưới 6 vòng) — tách khỏi Kiểu rings cũ để `rings` hợp đồng dùng lại. */
export function paintRingSet(body: HTMLElement, rings: Array<{ label: string; percent: number | null; sub?: string }>, course: boolean): void {
  const paintCourse = (rings: Array<{ label: string; percent: number | null }>) => {
    body.empty();
    const grid = h(body, "div", "display:grid;grid-template-columns:1fr 1fr;gap:16px 12px");
    const R = 38;
    const C = 2 * Math.PI * R;
    rings.slice(0, 6).forEach((r, i) => {
      const cell = h(grid, "div", "display:flex;flex-direction:column;align-items:center;gap:6px");
      const svg = cell.createSvg("svg", { attr: { viewBox: "0 0 96 96", "aria-hidden": "true" } });
      svg.addClass("pd-u-svg-96");
      svg.createSvg("circle", { attr: { cx: 48, cy: 48, r: R, fill: "none", stroke: "var(--pd-hair)", "stroke-width": 9 } });
      const pct = r.percent === null ? 0 : Math.max(0, Math.min(100, r.percent));
      if (pct > 0) {
        const len = (pct / 100) * C;
        svg.createSvg("circle", {
          attr: {
            cx: 48, cy: 48, r: R, fill: "none", stroke: pct >= 100 ? "var(--pd-ok)" : categoryColor(i),
            "stroke-width": 9, "stroke-linecap": "round", "stroke-dasharray": `${len.toFixed(1)} ${(C - len).toFixed(1)}`, transform: "rotate(-90 48 48)",
          },
        });
      }
      svg.createSvg("text", { attr: { x: 48, y: 52, "text-anchor": "middle", "font-size": 17, "font-weight": 700, "font-family": "var(--font-mono)", fill: "var(--pd-text)" } })
        .setText(r.percent === null ? "—" : Math.round(r.percent) + "%");
      h(cell, "span", "font-size:11.5px;font-weight:500;text-align:center", r.label);
    });
  };

  /**
   * S18.3 (AD-12 R14) — `percent === null` (percent-of-total mẫu-0) → vòng rỗng + nhãn "—".
   * `sub` = dòng phụ dưới tên (mẫu: "520/600 kcal"; dữ liệu thật: giá trị measure).
   */
  const paint = (rings: Array<{ label: string; percent: number | null; sub?: string }>) => {
    if (course) return paintCourse(rings);
    body.empty();
    const shown = rings.slice(0, 3);
    const wrap = h(body, "div", "display:flex;align-items:center;gap:20px");
    const svg = wrap.createSvg("svg", { attr: { viewBox: "0 0 176 176", "aria-hidden": "true" } });
    svg.addClass("pd-u-svg-150", "pd-u-noflex");
    const radii = [72, 54, 36];
    shown.forEach((r, i) => {
      const radius = radii[i];
      const C = 2 * Math.PI * radius;
      const color = RING_COLORS[i];
      svg.createSvg("circle", { attr: { cx: 88, cy: 88, r: radius, fill: "none", stroke: color, "stroke-width": 13, "stroke-opacity": 0.16 } });
      const pct = r.percent === null ? 0 : Math.max(0, Math.min(100, r.percent));
      if (r.percent === null || pct <= 0) return;
      const len = (pct / 100) * C;
      svg.createSvg("circle", {
        attr: {
          cx: 88, cy: 88, r: radius, fill: "none", stroke: color, "stroke-width": 13, "stroke-linecap": "round",
          "stroke-dasharray": `${len.toFixed(1)} ${(C - len).toFixed(1)}`, transform: "rotate(-90 88 88)",
        },
      });
    });
    const legend = h(wrap, "div", "flex:1;display:flex;flex-direction:column;gap:12px");
    shown.forEach((r, i) => {
      const row = h(legend, "div", "display:flex;align-items:center;gap:9px;font-size:12px");
      h(row, "i", `width:10px;height:10px;border-radius:99px;background:${RING_COLORS[i]};flex:0 0 auto`);
      const name = h(row, "div", "flex:1");
      h(name, "div", "font-weight:600", r.label);
      if (r.sub) mono(h(name, "div", "font-size:10.5px;color:var(--pd-muted)", r.sub));
      // S18.3 (AD-12 R14) — null (percent-of-total mẫu-0) hiện "—", KHÔNG "0%"/"NaN%" (AC3).
      mono(h(row, "b", "", r.percent === null ? "—" : Math.round(r.percent) + "%"));
    });
  };

  paint(rings);
}

export const chartPackWidgets: WidgetDef[] = [
  contractPie,
  contractBar,
  contractLine,
];
