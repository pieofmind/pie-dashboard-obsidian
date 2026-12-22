// #43 phần 3 (ADR-0012) — 5 loại cuối lên hợp đồng biểu đồ chung, giữ id.
// Biểu đồ: dc-radar, dc-influencers. Chuyên dụng: dc-tilemap (bản đồ ô), dc-narrative (câu tóm tắt), dc-code-visual
// (khung mã + hồi quy) — hình/chữ đặc thù nhưng có Bind và vẽ số đã gộp, nên theo ADR-0012 vẫn đi qua hợp đồng.
import { OTHER_LABEL } from "../data/label-colors";
import type { AggRow } from "../data/query";
import { readDone } from "../data/day-series";
import { todayLocalYmd } from "../data/local-date";
import { formatMeasure } from "../data/format-number";
import type { ChartModelCtx, ModelResult } from "./chart-contract";
import { chartWidget, type ChartDef } from "./chart-contract";
import { lifeCard, num, str } from "./life-kit";
import { ordered } from "./hierarchy-charts";
import { chart, isNum, realValues } from "./flow-charts";
import * as M3 from "./dc-3-models";
import * as M5 from "./dc-5-models";
import * as M6 from "./dc-6-models";
import { paintRadar } from "./dc-3-pack";
import { paintInfluence, paintMap, paintVnMap } from "./dc-5-pack";
import { provinceMap, type ProvinceMap } from "./vn-map";
import { paintCodeSample, paintNarrative, paintRegression } from "./dc-6-pack";
import { vt } from "../i18n";

type Config = Record<string, unknown>;
const titleOf = (c: Config, fb: string) => str(c.title, fb);
const empty = <T>(ctx: ChartModelCtx): ModelResult<T> => ({ kind: "empty", reason: ctx.itemCount ? "allNull" : "noRows" });
const labelOf = (r: AggRow) => r.label ?? r.dimension;
const perNote = (...props: string[]) => () => ({ dimension: { prop: "title" }, measures: props.map((prop) => ({ agg: "sum" as const, prop })) });

/* ---------- Radar ---------- */
export const radarChart = chart<M3.RadarModel>({
  type: "dc-radar",
  title: vt("Hồ sơ năng lực"),
  icon: "radar",
  desc: vt("So sánh nhiều chiều trên một trục tròn: Phương diện = trục, Chỉ số Kỳ này + Kỳ trước (tuỳ chọn) trên thang tối đa"),
  defaultSize: { w: 4, h: 4 },
  data: { dimensions: 1, measures: [1, 2], dimensionKind: "any", measureNames: [vt("Kỳ này"), vt("Kỳ trước")] },
  fields: [
    { key: "max", label: vt("Thang điểm tối đa"), type: "number", placeholder: "10", group: "style" },
    { key: "labelA", label: vt("Nhãn kỳ này"), type: "text", placeholder: vt("Tháng này"), group: "style" },
    { key: "labelB", label: vt("Nhãn kỳ trước"), type: "text", placeholder: vt("Tháng trước"), group: "style" },
  ],
  defaultSpec: perNote("score", "previous"),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: M3.SAMPLE_RADAR };
    const got = ordered(realValues(rows, ctx), ctx).filter((r) => isNum(r.values[0]));
    if (got.length < 3) return empty(ctx);
    const max = num(ctx.config.max, 10);
    const n = (v: number) => Math.max(0, Math.min(1, v / (max > 0 ? max : 1)));
    const hasB = ctx.spec.measures.length > 1 && got.some((r) => isNum(r.values[1]));
    return { kind: "ok", model: { axes: got.map(labelOf), a: got.map((r) => n(r.values[0] as number)), b: hasB ? got.map((r) => n(r.values[1] ?? 0)) : null } };
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Hồ sơ năng lực")), icon: "radar", type: vt("Mạng nhện"), sub: vt("So sánh nhiều chiều trên một trục tròn"), cls: "pdw-lp-dc-radar" });
    paintRadar(body, m, str(io.config.labelA, vt("Tháng này")), str(io.config.labelB, vt("Tháng trước")));
  },
});

/* ---------- Yếu tố ảnh hưởng ---------- */
const doneText = (s: string | undefined) => !!s && readDone({ id: "", title: "", path: "", properties: { v: s } } as never, "v");

export const influencersChart = chart<{ m: M5.InfluenceModel; sample: boolean }>({
  type: "dc-influencers",
  title: vt("Yếu tố ảnh hưởng chính"),
  icon: "zap",
  desc: vt("Thống kê đơn giản (không AI): mỗi giá trị của Phương diện (yếu tố) so tỉ lệ đạt Breakdown (kết quả đúng/sai) khi có và khi không có; 5 hệ số cao nhất"),
  defaultSize: { w: 4, h: 4 },
  data: { dimensions: 1, measures: [1, 1], supportsBreakdown: true, dimensionKind: "any", measureNames: [vt("Số bản ghi")] },
  fields: [{ key: "outcomeLabel", label: vt("Tên kết quả trong câu tóm tắt"), type: "text", placeholder: vt("chốt đơn"), group: "style" }],
  defaultSpec: () => ({ dimension: { prop: "channel" }, breakdown: { prop: "won" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { m: M5.SAMPLE_INFLUENCE, sample: true } };
    const groups = new Map<string, { n: number; won: number }>();
    let total = 0;
    let wonAll = 0;
    for (const r of ordered(rows, ctx)) {
      const c = r.values[0] ?? 0;
      const won = doneText(r.breakdown) ? c : 0;
      total += c;
      wonAll += won;
      const g = groups.get(labelOf(r)) ?? { n: 0, won: 0 };
      groups.set(labelOf(r), { n: g.n + c, won: g.won + won });
    }
    if (!total) return empty(ctx);
    const rate = (won: number, n: number) => (won + 1) / (n + 2);
    const prop = ctx.spec.dimension?.prop ?? "";
    const factors = [...groups.entries()]
      .filter(([v, g]) => v !== OTHER_LABEL && g.n >= 2 && g.n !== total)
      .map(([v, g]) => ({ label: `${prop}: ${v}`, lift: Math.round((rate(g.won, g.n) / rate(wonAll - g.won, total - g.n)) * 10) / 10 }))
      .sort((a, b) => b.lift - a.lift)
      .slice(0, 5);
    return factors.length ? { kind: "ok", model: { m: { factors }, sample: false } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Yếu tố ảnh hưởng chính")), icon: "zap", type: vt("Yếu tố ảnh hưởng"), sub: vt("Yếu tố tác động tới kết quả (thống kê)"), cls: "pdw-dc-influencers" });
    paintInfluence(body, m.m, m.sample ? vt("chốt đơn") : str(io.config.outcomeLabel, vt("chốt đơn")), m.sample);
  },
});

/* ---------- Bản đồ (Chuyên dụng) ---------- */
/** Kiểu dáng: bản đồ Việt Nam 34 tỉnh (mặc định) hoặc lưới ô 14 tỉnh cũ. */
const MAP_STYLES = ["ban-do", "luoi-o"] as const;
type TileMapModel = M5.MapModel & { style: (typeof MAP_STYLES)[number]; prov: ProvinceMap };
export const tileMapChart = chart<TileMapModel>({
  type: "dc-tilemap",
  title: vt("Doanh thu theo vùng"),
  icon: "map",
  desc: vt("Bản đồ Việt Nam 34 tỉnh/thành tô nhiệt theo giá trị (hoặc lưới ô 14 tỉnh): Phương diện = tỉnh (tên mới/cũ, có/không dấu, vd Hà Nội/TP.HCM/Bình Dương), Chỉ số = giá trị; vùng không khớp tỉnh hiện ở danh sách bên dưới"),
  defaultSize: { w: 4, h: 4 },
  group: "special",
  data: { dimensions: 1, measures: [1, 1], dimensionKind: "any", measureNames: [vt("Giá trị")] },
  fields: [{ key: "mapStyle", label: vt("Kiểu dáng"), type: "select", options: [...MAP_STYLES], optionLabels: { "ban-do": vt("Bản đồ Việt Nam"), "luoi-o": vt("Lưới ô 14 tỉnh") }, group: "style" }],
  defaultSpec: () => ({ dimension: { prop: "region" }, measures: [{ agg: "sum", prop: "revenue" }] }),
  model(rows, ctx) {
    const style = ctx.config.mapStyle === "luoi-o" ? "luoi-o" : "ban-do";
    const entries = ctx.items ? ordered(rows, ctx).map((r) => ({ region: labelOf(r), v: r.values[0] ?? null })) : SAMPLE_PROV;
    const prov = provinceMap(entries, ctx.format);
    if (!ctx.items) return { kind: "ok", model: { ...M5.SAMPLE_MAP, style, prov } };
    const raw = M5.mapFrom(entries);
    const m = ctx.formatExplicit ? { ...raw, others: raw.others.map((o) => ({ ...o, text: ctx.format(o.value) })) } : raw;
    const any = style === "ban-do" ? Object.keys(prov.values).length || prov.others.length : Object.keys(m.level).length || m.others.length;
    return any ? { kind: "ok", model: { ...m, style, prov } } : empty(ctx);
  },
  paint(el, m, io) {
    const map = m.style === "ban-do";
    const body = lifeCard(el, { title: titleOf(io.config, vt("Doanh thu theo vùng")), icon: "map", type: map ? vt("Bản đồ") : vt("Bản đồ ô"), sub: map ? vt("Bản đồ nhiệt theo tỉnh/thành") : vt("Bản đồ ô lưới theo địa phương"), cls: "pdw-dc-tilemap" });
    if (map) paintVnMap(body, m.prov);
    else paintMap(body, m);
  },
});
/** Số mẫu khi chưa Bind (cùng mức với lưới ô mẫu). */
const SAMPLE_PROV = [[vt("Hà Nội"), 90], [vt("Hải Phòng"), 60], [vt("Quảng Ninh"), 50], [vt("Thanh Hóa"), 45], [vt("Nghệ An"), 35], [vt("Đà Nẵng"), 70], [vt("Khánh Hòa"), 50], ["TP.HCM", 100], [vt("Đồng Nai"), 65], [vt("Cần Thơ"), 50], [vt("Cà Mau"), 30], [vt("Lâm Đồng"), 25], [vt("Bắc Ninh"), 55]].map(([region, v]) => ({ region: String(region), v: Number(v) }));

/* ---------- Tóm tắt thông minh (Chuyên dụng) ---------- */
type Seg = M6.Seg;

/** Câu tóm tắt tháng này so tháng trước, từ hàng đã gộp theo tháng (+ Breakdown nhóm). Luật câu y narrativeModel cũ. */
function narrativeSegs(rows: AggRow[], ctx: ChartModelCtx, fmt: (n: number) => string): Seg[] {
  const cur = todayLocalYmd().slice(0, 7);
  const prevM = new Date(Date.UTC(+cur.slice(0, 4), +cur.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const inMonth = (m: string) => rows.filter((r) => r.dimension.slice(0, 7) === m && isNum(r.values[0]));
  const total = (rs: AggRow[]) => rs.reduce((a, r) => a + (r.values[0] as number), 0);
  const nowRows = inMonth(cur);
  if (!nowRows.length) return [];
  const now = total(nowRows);
  const prev = total(inMonth(prevM));
  const target = num(ctx.config.target, 0);
  const seg: Seg[] = [{ k: "t", s: vt("{v0} tháng này đạt ", { v0: str(ctx.config.label, vt("Tổng")) }) }, { k: "hl", s: fmt(now) }];
  if (prev > 0) {
    const pct = Math.round(((now - prev) / prev) * 100);
    seg.push({ k: "t", s: pct >= 0 ? vt(", tăng ") : vt(", giảm ") }, { k: "hl", s: `${pct >= 0 ? "+" : ""}${pct}%` }, { k: "t", s: vt(" so với tháng trước") });
  }
  if (target > 0) seg.push({ k: "t", s: vt(" và đạt ") }, { k: "hl", s: `${Math.round((now / target) * 100)}%` }, { k: "t", s: vt(" mục tiêu ") }, { k: "hl", s: fmt(target) });
  seg.push({ k: "t", s: "." });
  if (!ctx.spec.breakdown) return seg;
  const by = (rs: AggRow[]) => rs.reduce((m, r) => m.set(r.breakdown ?? "", (m.get(r.breakdown ?? "") ?? 0) + (r.values[0] as number)), new Map<string, number>());
  const a = by(nowRows);
  const b = by(inMonth(prevM));
  const top = [...a.entries()].sort((x, y) => y[1] - x[1])[0];
  const out: Seg[] = [];
  if (top && now > 0) out.push({ k: "t", s: vt(" Nhóm ") }, { k: "b", s: top[0] }, { k: "t", s: vt(" đóng góp lớn nhất với ") }, { k: "hl", s: `${Math.round((top[1] / now) * 100)}%` });
  const drops = [...b.entries()]
    .filter(([g, v]) => v > 0 && (a.get(g) ?? 0) < v)
    .map(([g, v]) => [g, Math.round((((a.get(g) ?? 0) - v) / v) * 100)] as [string, number])
    .sort((x, y) => x[1] - y[1]);
  if (drops.length) out.push({ k: "t", s: top ? vt(", trong khi ") : vt(" Nhóm ") }, { k: "b", s: drops[0][0] }, { k: "t", s: vt(" giảm ") }, { k: "hl", s: `${Math.abs(drops[0][1])}%` }, { k: "t", s: vt(" — điểm cần lưu ý.") });
  else if (out.length) out.push({ k: "t", s: "." });
  return [...seg, ...out];
}

export const narrativeChart = chart<{ segs: Seg[] }>({
  type: "dc-narrative",
  title: vt("Tóm tắt thông minh"),
  icon: "file-text",
  desc: vt("Câu tóm tắt tính từ số liệu (không AI): tổng tháng này, % so tháng trước, % mục tiêu; có Breakdown thì thêm nhóm đóng góp lớn nhất và nhóm giảm mạnh nhất"),
  defaultSize: { w: 4, h: 3 },
  group: "special",
  data: { dimensions: 1, measures: [1, 1], supportsBreakdown: true, dimensionKind: "date", measureNames: [vt("Giá trị")] },
  fields: [
    { key: "label", label: vt("Tên chỉ số"), type: "text", placeholder: vt("Doanh thu"), group: "style" },
    { key: "target", label: vt("Mục tiêu tháng (tuỳ chọn)"), type: "number", placeholder: "9000000000", group: "style" },
  ],
  defaultSpec: () => ({ dimension: { prop: "date", granularity: "month" }, measures: [{ agg: "count" }] }),
  model(rows, ctx) {
    if (!ctx.items) return { kind: "ok", model: { segs: M6.SAMPLE_NARRATIVE } };
    // Chưa khai Định dạng số thì giữ kiểu gọn cũ (formatMeasure), khai rồi theo kiểu đã khai.
    const segs = narrativeSegs(rows, ctx, ctx.formatExplicit ? (n) => ctx.format(n) : formatMeasure);
    return segs.length ? { kind: "ok", model: { segs } } : empty(ctx);
  },
  paint(el, m, io) {
    paintNarrative(lifeCard(el, { title: titleOf(io.config, vt("Tóm tắt thông minh")), icon: "file-text", type: vt("Tóm tắt tự động"), sub: vt("Tự viết tóm tắt xu hướng từ số liệu báo cáo"), cls: "pdw-dc-narrative" }), m.segs);
  },
});

/* ---------- Trực quan R / Python (Chuyên dụng) ---------- */
export const codeVisualChart = chart<{ reg: M6.RegModel | null; x: string; y: string }>({
  type: "dc-code-visual",
  title: vt("Trực quan hóa R / Python"),
  icon: "code",
  desc: vt("Không chạy mã: scatter Trục X × Trục Y + đường hồi quy tuyến tính (r, n) tính thật; mỗi nhóm Phương diện (mặc định mỗi note) một điểm"),
  defaultSize: { w: 4, h: 3 },
  group: "special",
  data: { dimensions: 1, measures: [2, 2], dimensionKind: "any", measureNames: [vt("Trục X"), vt("Trục Y")] },
  defaultSpec: perNote("spend", "revenue"),
  model(rows, ctx) {
    const [x, y] = ctx.spec.measures.map((m) => m.prop ?? "");
    if (!ctx.items) return { kind: "ok", model: { reg: null, x, y } };
    const pts = ordered(realValues(rows, ctx), ctx)
      .filter((r) => isNum(r.values[0]) && isNum(r.values[1]))
      .map((r) => [r.values[0], r.values[1]] as [number, number]);
    const reg = M6.regressionOf(pts);
    return reg ? { kind: "ok", model: { reg, x, y } } : empty(ctx);
  },
  paint(el, m, io) {
    const body = lifeCard(el, { title: titleOf(io.config, vt("Trực quan hóa R / Python")), icon: "code", type: vt("Trực quan bằng mã"), sub: vt("Ô chạy mã tuỳ biến để vẽ biểu đồ nâng cao"), cls: "pdw-dc-code" });
    if (m.reg) paintRegression(body, m.reg, m.x, m.y);
    else paintCodeSample(body);
  },
});

export const restChartWidgets = [radarChart, influencersChart, tileMapChart, narrativeChart, codeVisualChart].map((d) => ({
  ...chartWidget(d as ChartDef<unknown>),
  // Bản đồ dọc rộng theo bề ngang thẻ: thẻ cao theo nội dung thì thẻ rộng kéo thẻ cao vô hạn → giữ chiều cao ô, SVG co vào.
  hugContent: d === tileMapChart ? (c: Record<string, unknown>) => c.mapStyle === "luoi-o" : true,
}));
