import { SOURCE_FIELD } from "../registry";
// #34 (ADR-0012) — KPI trên hợp đồng biểu đồ chung: 0 Phương diện, 1 Chỉ số. Nhánh `dataMode` static/percent-done
// là cấu hình cũ chưa diễn tả được bằng DataSpec (nhập tay → ticket bảng markdown; tỉ lệ done) nên giữ cách vẽ cũ.
import type { WidgetField } from "../registry";
import { chartWidget, COND_RULES_FIELD, type ChartDef } from "./chart-contract";
import { FOLLOW_FIELD, NUMBER_FORMATS } from "../data/number-format";
import { kpiTile } from "./workspace-render";
import { ACCENT_ROLES, accentRole } from "./chart-models";
import { deltaOf, type Delta } from "../data/compare-period";
import { paintDelta } from "./compare-delta";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

interface KpiModel {
  label: string;
  value: string;
  trend?: string;
  /** #59 — chênh so kỳ trước, tự tính từ dữ liệu. */
  delta?: Delta;
  accent: string;
  /** #65 — màu số theo quy tắc định dạng có điều kiện của Field (biến Vai trò); không khớp = màu nhấn. */
  ink?: string;
  /** Thanh tỷ lệ: số hiện / mốc khi bỏ bộ lọc riêng. */
  meter?: { ratio: number; total: string; unit: string };
}

/** "red"/"bad" = số xấu thật (Quá hạn); tên sắc cũ → ô Theme gần nhất. */
export function kpiAccent(c: Record<string, unknown>): string {
  return c.accent === "red" || c.accent === "bad" ? "bad" : accentRole(c.accent);
}

const FIELDS: WidgetField[] = [
  { key: "label", label: vt("Nhãn"), type: "text" },
  { key: "dataMode", label: vt("Kiểu số"), type: "select", options: ["count", "static", "percent-done"] },
  { key: "value", label: vt("Giá trị (khi static)"), type: "text", placeholder: "1.24B", dependsOn: { key: "dataMode", values: ["static"] } },
  SOURCE_FIELD,
  { key: "trend", label: vt("Xu hướng (chỉ khi chưa Bind; đã Bind thì dùng So sánh)"), type: "text", placeholder: "▲ 18%" },
  { key: "unit", label: vt("Đơn vị tổng (thanh tỷ lệ)"), type: "text", placeholder: vt("việc") },
  { key: "measure", label: vt("Measure tô Trạng thái (theo ngưỡng của Entity)"), type: "text", placeholder: "doanh_so", dependsOn: { key: "dataMode", values: ["percent-done"] } }, // i18n-ignore: tên property mẫu
  { key: "statusJson", label: vt("Ghi đè ngưỡng Trạng thái (JSON)"), type: "text", placeholder: '{"doanh_so":{"dir":"up","ok":90,"warn":80}}', dependsOn: { key: "dataMode", values: ["percent-done"] } }, // i18n-ignore: JSON mẫu
  { key: "numberFormat", label: vt("Định dạng số"), type: "select", options: [FOLLOW_FIELD, ...NUMBER_FORMATS], group: "style" },
  COND_RULES_FIELD,
  { key: "accent", label: vt("Màu nhấn"), type: "select", options: [...ACCENT_ROLES, "bad"], group: "style" },
];

/** Định nghĩa KPI trên hợp đồng. */
export const kpiChart: ChartDef<KpiModel> = {
  type: "kpi",
  title: vt("Chỉ số (KPI)"),
  icon: "gauge",
  desc: vt("Ô chỉ số lớn (số + nhãn + xu hướng)"),
  defaultSize: { w: 3, h: 2 },
  group: "metrics",
  data: { dimensions: 0, measures: [1, 1] },
  fields: FIELDS,
  baseline: true,
  sample: [{ dimension: "__all__", values: [128] }],
  // Chưa đặt numberFormat → in số thô như KPI trước #34 (String(n)), để số sau migration trông y hệt.
  model(rows, ctx) {
    if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
    const v = rows[0].values[0];
    if (v === null || v === undefined) return { kind: "empty", reason: "allNull" };
    const c = ctx.config;
    const total = ctx.baseline?.[0]?.values[0];
    const text = (n: number) => (ctx.formatExplicit ? ctx.format(n) : String(n));
    // "mục" chỉ đúng khi Đếm; tổng tiền/điểm không phải số mục.
    const unit = toText(c.unit || (ctx.spec.measures[0]?.agg === "count" ? vt("mục") : ""));
    const meter = typeof total === "number" && total > 0 ? { ratio: Math.min(1, v / total), total: text(total), unit } : undefined;
    // #59 — Xu hướng gõ tay chỉ cho KPI chưa Bind (mẫu, không có `items`); đã Bind thì % tự tính khi So sánh bật.
    const cmp = ctx.compare;
    const label = toText(c.label || vt("Nhãn")) + (cmp?.currentText ? ` · ${cmp.currentText}` : "");
    const delta = cmp ? deltaOf(v, cmp.rows?.[0]?.values[0], cmp) : undefined;
    const trend = !ctx.rollup && !ctx.items && c.trend ? toText(c.trend) : undefined;
    return { kind: "ok", model: { label, value: text(v), trend, delta, accent: kpiAccent(c), ink: ctx.color?.rule?.(v, 0), meter } };
  },
  paint(el, m) {
    el.setAttribute("data-accent", m.accent);
    if (m.ink) el.style.setProperty("--k", m.ink);
    kpiTile(el, { label: m.label, value: m.value, trend: m.trend, accent: m.accent });
    if (m.delta) paintDelta(el.createDiv({ cls: "pdw-kpi-trend" }), m.delta);
    if (!m.meter) return;
    el.createDiv({ cls: "pdw-kpi-meter" }).createEl("i").style.width = `${m.meter.ratio * 100}%`;
    if (!m.trend && !m.delta) el.querySelector(".pdw-kpi-row")?.createSpan({ cls: "pdw-kpi-trend", text: vt("trên {total} {unit}", { total: m.meter.total, unit: m.meter.unit }).trim() });
  },
};

/** KPI hợp đồng dưới dạng WidgetDef (builtin-widgets.ts bọc thêm nhánh cấu hình cũ). */
export const contractKpi = chartWidget(kpiChart);

/** Cấu hình cũ chưa đi qua hợp đồng: số nhập tay hoặc tỉ lệ done. */
export function isLegacyKpi(c: Record<string, unknown>): boolean {
  return c.dataMode === "static" || c.dataMode === "percent-done";
}
