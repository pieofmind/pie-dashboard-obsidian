// #38 (ADR-0012) — các Kiểu dc-* còn lại của nhóm Đường/Số liệu chuyển lên hợp đồng biểu đồ chung, GIỮ id Kiểu
// (không có Kiểu trùng để gộp): dc-scorecard (nhóm con Số liệu), dc-funnel, dc-grouped-bars, dc-databar.
// Số gộp bằng aggregate() chung; hình vẽ giữ nguyên hàm vẽ của Kiểu cũ (dc-*-pack.ts).
import { dateBucketKeys, type AggRow } from "../data/query";
import { chartWidget, type ChartDef } from "./chart-contract";
import { lifeCard, str } from "./life-kit";
import { propList } from "./dc-pure";
import type { MetricRow } from "./dc-1-models";
import type { GroupBarsModel } from "./dc-2-models";
import type { DataBarModel, FunnelModel } from "./dc-5-models";
import { metricSeries } from "./line-chart";
import { paintScorecard } from "./dc-1-pack";
import { paintGroup } from "./dc-2-pack";
import { paintDataBar, paintFunnel } from "./dc-5-pack";
import { vt, monthShort } from "../i18n";

const titleOf = (c: Record<string, unknown>, fb: string) => str(c.title, fb);
const monthLabel = (ym: string) => monthShort(Number(ym.slice(5)));
const prevYear = (ym: string) => `${Number(ym.slice(0, 4)) - 1}${ym.slice(4)}`;
const TITLE = { key: "title", label: vt("Tiêu đề (trống = tiêu đề mặc định)"), type: "text" as const };
const QUIET = { key: "quiet", label: vt("Gọn: ẩn nhãn loại và dòng mô tả"), type: "toggle" as const };

/* ---------- Scorecard: mỗi Chỉ số = 1 ô (giá trị kỳ mới nhất + Δ + sparkline) ---------- */
export const scorecardChart: ChartDef<{ rows: MetricRow[] }> = {
  type: "dc-scorecard",
  title: vt("Chỉ số then chốt"),
  icon: "dollar-sign",
  desc: vt("KPI + delta + sparkline — Phương diện ngày, mỗi Chỉ số một ô"),
  defaultSize: { w: 4, h: 4 },
  group: "metrics",
  data: { dimensions: 1, measures: [1, 6], dimensionKind: "date" },
  fields: [TITLE, QUIET, { key: "days", label: vt("Số kỳ trên sparkline (mặc định 8)"), type: "number", group: "style" }],
  sample: dateBucketKeys(8, "day").map((k, i) => ({ dimension: k, values: [820 + i * 66] })),
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "day" }, measures: [{ agg: "count", label: vt("Bản ghi") }] }),
  model(rows, ctx) {
    if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
    const out = metricSeries(rows, ctx.spec, Number(ctx.config.days) > 0 ? Math.round(Number(ctx.config.days)) : 8);
    return out.length ? { kind: "ok", model: { rows: out } } : { kind: "empty", reason: "allNull" };
  },
  paint(el, m, io) {
    paintScorecard(lifeCard(el, { title: titleOf(io.config, vt("Chỉ số then chốt")), icon: "dollar-sign", type: vt("Chỉ số"), sub: "KPI + delta + sparkline", cls: "pdw-lp-dc-scorecard" }), m.rows);
  },
};

/* ---------- Phễu: Đếm theo giai đoạn, cộng dồn từ dưới lên ---------- */
const FUNNEL_STAGES = [vt("Tiếp cận"), vt("Quan tâm"), vt("Tư vấn"), vt("Báo giá"), vt("Chốt đơn")];
export const funnelChart: ChartDef<FunnelModel> = {
  type: "dc-funnel",
  title: vt("Phễu chuyển đổi bán hàng"),
  icon: "filter",
  desc: vt("Quy trình giảm dần qua từng giai đoạn + tỉ lệ chuyển đổi; note ở giai đoạn sau tính là đã qua giai đoạn trước"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: { dimensions: 1, measures: [1, 1], dimensionKind: "any" },
  fields: [TITLE, QUIET, { key: "stages", label: vt("Các giai đoạn theo thứ tự (phân cách phẩy)"), type: "text", placeholder: FUNNEL_STAGES.join(", "), group: "style" }],
  // Số tại từng giai đoạn → cộng dồn ra 5000 / 3200 / 1800 / 900 / 420 như mẫu cũ.
  sample: [1800, 1400, 900, 480, 420].map((v, i) => ({ dimension: FUNNEL_STAGES[i], values: [v] })),
  defaultSpec: () => ({ dimension: { prop: "stage" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
    const stages = propList(ctx.config.stages, FUNNEL_STAGES);
    const at = stages.map((s) => rows.filter((r) => r.dimension.trim().toLowerCase() === s.toLowerCase()).reduce((a, r) => a + (r.values[0] ?? 0), 0));
    const model = { stages: stages.map((label, i) => { const count = at.slice(i).reduce((a, b) => a + b, 0); return { label, count, ...(ctx.formatExplicit ? { text: ctx.format(count) } : {}) }; }) };
    return model.stages[0]?.count ? { kind: "ok", model } : { kind: "empty", reason: "allNull" };
  },
  paint(el, m, io) {
    paintFunnel(lifeCard(el, { title: titleOf(io.config, vt("Phễu chuyển đổi bán hàng")), icon: "filter", type: vt("Phễu"), sub: vt("Quy trình giảm dần qua từng giai đoạn + tỉ lệ chuyển đổi"), cls: "pdw-dc-funnel" }), m);
  },
};

/* ---------- So sánh theo tháng: 6 tháng gần nhất, năm nay vs cùng tháng năm trước ---------- */
export const groupedBarsChart: ChartDef<GroupBarsModel> = {
  type: "dc-grouped-bars",
  title: vt("So sánh theo tháng"),
  icon: "bar-chart-3",
  desc: vt("Cột nhóm 6 tháng gần nhất: năm nay vs cùng tháng năm trước"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: { dimensions: 1, measures: [1, 1], dimensionKind: "date" },
  fields: [TITLE, QUIET],
  sample: dateBucketKeys(18, "month").map((k, i) => ({ dimension: k, values: [30 + ((i * 7) % 50)] })),
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "month" }, measures: [{ agg: "sum", prop: "amount" }] }),
  model(rows, ctx) {
    if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
    const by = new Map(rows.map((r: AggRow) => [r.dimension, r.values[0] ?? 0]));
    const months = dateBucketKeys(6, "month");
    const a = months.map((m) => by.get(m) ?? 0);
    const b = months.map((m) => by.get(prevYear(m)) ?? 0);
    if (![...a, ...b].some((v) => v)) return { kind: "empty", reason: "allNull" };
    return { kind: "ok", model: { cats: months.map(monthLabel), a, b, max: Math.max(1, ...a, ...b) * 1.1 } };
  },
  paint(el, m, io) {
    paintGroup(lifeCard(el, { title: titleOf(io.config, vt("So sánh theo tháng")), icon: "bar-chart-3", type: vt("So kỳ"), sub: vt("Cột nhóm hai chuỗi"), cls: "pdw-dc-group" }), m);
  },
};

/* ---------- Bảng thanh dữ liệu: tổng theo nhãn + Δ% trung bình ---------- */
export const dataBarChart: ChartDef<DataBarModel> = {
  type: "dc-databar",
  title: vt("Bảng thanh dữ liệu"),
  icon: "bar-chart-3",
  desc: vt("Thanh giá trị trong ô: Chỉ số 1 = giá trị (cộng theo nhãn), Chỉ số 2 = Δ % (trung bình), Chỉ số 3 = có Δ"),
  defaultSize: { w: 4, h: 4 },
  group: "charts",
  data: { dimensions: 1, measures: [1, 3], dimensionKind: "any" },
  fields: [TITLE, QUIET, { key: "valueLabel", label: vt("Tên cột giá trị"), type: "text", placeholder: vt("Doanh thu (trđ)"), group: "style" }],
  sample: [[vt("Hà Nội"), 8420, 12], ["TP.HCM", 9650, 9], [vt("Đà Nẵng"), 3110, 18], [vt("Hải Phòng"), 2240, -4], [vt("Cần Thơ"), 1780, 6]].map(([d, v, g]) => ({ dimension: String(d), values: [Number(v), Number(g), 1] })),
  defaultSpec: () => ({ dimension: { prop: "region" }, measures: [{ agg: "sum", prop: "revenue" }] }),
  model(rows, ctx) {
    if (!rows.length) return { kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" };
    // Chỉ số 3 (đếm giá trị Δ) phân biệt "không có Δ" với Δ = 0 thật — aggregate() trả 0 cho nhóm không có số.
    const deltaOf = (r: AggRow): number | null => {
      const avg = r.values[1];
      return avg === null || avg === undefined || (r.values.length > 2 && !r.values[2]) ? null : Math.round(avg);
    };
    const out = rows.map((r) => {
      const d = deltaOf(r);
      const value = r.values[0] ?? 0;
      return { label: r.dimension, value, delta: d === null ? "—" : `${d > 0 ? "+" : ""}${d}%`, ...(ctx.formatExplicit ? { text: ctx.format(value) } : {}) };
    });
    return { kind: "ok", model: { rows: out } };
  },
  paint(el, m, io) {
    paintDataBar(lifeCard(el, { title: titleOf(io.config, vt("Bảng thanh dữ liệu")), icon: "bar-chart-3", type: vt("Thanh dữ liệu"), sub: vt("Thanh giá trị trong ô"), cls: "pdw-dc-databar" }), m, str(io.config.valueLabel, vt("Doanh thu (trđ)")));
  },
};

export const metricChartWidgets = [chartWidget(scorecardChart), chartWidget(funnelChart), chartWidget(groupedBarsChart), chartWidget(dataBarChart)];
