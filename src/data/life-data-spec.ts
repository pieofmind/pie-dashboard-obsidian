// #47 (ADR-0012) — widget Life (Chuyên dụng) khai Ô dữ liệu: Phương diện = Field ngày, Chỉ số = các property số.
// Vẽ riêng giữ nguyên: `lifeConfig()` đọc dataSpec ra lại các khoá property cũ mà hàm mô hình Life đang dùng,
// nên số hiển thị y như trước migration. Migration (`migrateLifeConfig`) chỉ ghi dataSpec, chạy lại không đổi gì.
import type { DataCapability } from "./data-panel";
import type { DataSpec } from "./source-types";
import { vt } from "../i18n";

/** "prop:Nhãn, …" → cặp (bỏ phần thiếu prop). life-models re-export hàm này. */
export function parsePropLabels(v: unknown): { prop: string; label: string }[] {
  if (typeof v !== "string") return [];
  return v.split(",").map((part) => {
    const [prop, ...rest] = part.split(":");
    return { prop: prop.trim(), label: rest.join(":").trim() || prop.trim() };
  }).filter((x) => x.prop);
}

type Config = Record<string, unknown>;

interface LifeData {
  /** Khoá config cũ của từng Chỉ số, theo thứ tự; `list` = một khoá "prop:Nhãn, …" thành nhiều Chỉ số. */
  measures: Array<{ key: string; fallback: string; agg?: "sum" | "avg"; label?: string }>;
  /** Danh sách "prop:Nhãn" nối SAU các Chỉ số cố định; `listFallback` = giá trị khi ô trống (như render cũ). */
  list?: "habits" | "categories" | "zones";
  listFallback?: string;
  agg: "sum" | "avg";
  /** Phương diện không phải ngày: khoá config cũ (hoặc Field cố định `fixed`). Không khai = Field ngày (dateProp). */
  dimension?: { key?: string; fallback: string };
  /** Giữ ô dateProp riêng (Phương diện không phải ngày nhưng mô hình vẫn lọc theo tháng). */
  keepDate?: boolean;
  /** Ô cũ trống = đếm bản ghi (heatmap) thay vì Field mặc định. */
  countWhenEmpty?: boolean;
  breakdown?: { key: string; fallback: string };
  cap: DataCapability;
}

const one = (names: string[]): DataCapability => ({ dimensions: 1, measures: [names.length, names.length], dimensionKind: "date", measureNames: names });
const byLabel = (n: [number, number], breakdown = false): DataCapability => ({ dimensions: 1, measures: n, dimensionKind: "any", supportsBreakdown: breakdown });
const many: DataCapability = { dimensions: 1, measures: [1, 12], dimensionKind: "date" };

export const LIFE_DATA: Record<string, LifeData> = {
  "life-water": { measures: [{ key: "valueProp", fallback: "water" }], agg: "sum", cap: one([vt("Số ly")]) },
  "life-workout": { measures: [{ key: "valueProp", fallback: "workout" }], agg: "sum", cap: one([vt("Phút tập")]) },
  "life-focus": { measures: [{ key: "minutesProp", fallback: "focus" }, { key: "sessionsProp", fallback: "pomodoros" }], agg: "sum", cap: one([vt("Phút tập trung"), vt("Số phiên")]) },
  "life-streak": { measures: [{ key: "valueProp", fallback: "" }], agg: "sum", countWhenEmpty: true, cap: one([vt("Thói quen")]) },
  "life-heatmap": { measures: [{ key: "valueProp", fallback: "" }], agg: "sum", countWhenEmpty: true, cap: one([vt("Giá trị")]) },
  "life-mood-week": { measures: [{ key: "valueProp", fallback: "mood" }], agg: "avg", cap: one([vt("Tâm trạng")]) },
  "life-mood-month": { measures: [{ key: "valueProp", fallback: "mood" }], agg: "avg", cap: one([vt("Tâm trạng")]) },
  "life-lang-streak": { measures: [{ key: "valueProp", fallback: "xp" }], agg: "sum", cap: one(["XP"]) },
  "life-cashflow": { measures: [{ key: "amountProp", fallback: "amount" }], agg: "sum", breakdown: { key: "typeProp", fallback: "type" }, cap: { ...one([vt("Số tiền")]), supportsBreakdown: true } },
  "life-habit-grid": { measures: [], list: "habits", agg: "sum", cap: many },
  "life-screen-time": { measures: [], list: "categories", agg: "sum", cap: many },
  // phần 2 — giờ ngủ/dậy là chữ HH:mm (widget tự đổi ra phút) nên ở lại ô riêng; Chỉ số = phút từng pha.
  "life-sleep": { measures: [{ key: "deepProp", fallback: "sleep_deep", label: vt("Sâu") }, { key: "remProp", fallback: "sleep_rem", label: "REM" }, { key: "lightProp", fallback: "sleep_light", label: vt("Nông") }, { key: "awakeProp", fallback: "sleep_awake", label: vt("Thức") }], agg: "sum", cap: one([vt("Sâu"), "REM", vt("Nông"), vt("Thức")]) },
  "life-heart": { measures: [{ key: "restProp", fallback: "heart_rest", agg: "avg" }], list: "zones", listFallback: vt("hr_rest:Nghỉ, hr_light:Nhẹ, hr_cardio:Cardio, hr_peak:Đỉnh"), agg: "sum", cap: { ...many, measureNames: [vt("Nhịp nghỉ")] } },
  "life-steps": { measures: [{ key: "valueProp", fallback: "steps" }], agg: "sum", cap: one([vt("Số bước")]) },
  "life-weight": { measures: [{ key: "valueProp", fallback: "weight" }], agg: "avg", cap: one([vt("Cân nặng")]) },
  "life-networth": { measures: [{ key: "valueProp", fallback: "net_worth" }], agg: "avg", cap: one([vt("Tài sản ròng")]) },
  "life-energy": { measures: [{ key: "valueProp", fallback: "energy" }], agg: "avg", cap: one([vt("Năng lượng")]) },
  "life-budget": { measures: [{ key: "amountProp", fallback: "amount" }], agg: "sum", dimension: { key: "categoryProp", fallback: "category" }, keepDate: true, breakdown: { key: "typeProp", fallback: "type" }, cap: { ...byLabel([1, 1], true), measureNames: [vt("Số tiền")] } },
  "life-savings": { measures: [{ key: "savedProp", fallback: "saved" }, { key: "targetProp", fallback: "target" }], agg: "sum", dimension: { fallback: "title" }, cap: { ...byLabel([2, 2]), measureNames: [vt("Đã để dành"), vt("Số tiền đích")] } },
  // #48 — widget Chuyên dụng ngoài bộ Life đi cùng khuôn (ô property cũ → dataSpec, vẽ riêng giữ nguyên).
  "dc-stacked": { measures: [], list: "categories", agg: "sum", cap: many },
  "heatmap-cal": { measures: [{ key: "valueProp", fallback: "" }], agg: "sum", countWhenEmpty: true, cap: one([vt("Giá trị")]) },
  "goal-tracker": { measures: [{ key: "valueProp", fallback: "progress" }], agg: "sum", dimension: { fallback: "title" }, cap: { ...byLabel([1, 1]), measureNames: [vt("Tiến độ %")] } },
  radar: { measures: [{ key: "valueProp", fallback: "score" }], agg: "sum", dimension: { fallback: "title" }, cap: { ...byLabel([1, 1]), measureNames: [vt("Điểm")] } },
};

/** Life thuộc nhóm Bản ghi (vẽ từng bản ghi, không khai Chỉ số). */
export const LIFE_RECORD_TYPES = ["life-bills", "life-gratitude", "life-reading"];

const text = (v: unknown, fb: string): string => (typeof v === "string" && v.trim() ? v.trim() : fb);
const keysOf = (d: LifeData): string[] => [...(d.keepDate ? [] : ["dateProp"]), ...(d.dimension?.key ? [d.dimension.key] : []), ...d.measures.map((m) => m.key), ...(d.breakdown ? [d.breakdown.key] : []), ...(d.list ? [d.list] : [])];

/** Ô cũ → dataSpec (mặc định từng ô = mặc định render cũ). Đã có dataSpec, hoặc danh sách trống, thì giữ nguyên. */
export function migrateLifeConfig(type: string, cfg: Config): Config {
  const d = LIFE_DATA[type];
  if (!d || cfg.dataSpec !== undefined) return cfg;
  const fixed = d.measures.map((m) => {
    const prop = text(cfg[m.key], m.fallback);
    if (!prop && d.countWhenEmpty) return { agg: "count" };
    return { agg: m.agg ?? d.agg, prop, ...(m.label ? { label: m.label } : {}) };
  });
  const listed = d.list ? parsePropLabels(text(cfg[d.list], d.listFallback ?? "")).map((p) => ({ agg: d.agg, prop: p.prop, label: p.label })) : [];
  const measures = [...fixed, ...listed];
  if (!measures.length) return cfg;
  const spec: Config = { dimension: d.dimension ? { prop: d.dimension.key ? text(cfg[d.dimension.key], d.dimension.fallback) : d.dimension.fallback } : { prop: text(cfg.dateProp, "date"), granularity: "day" } };
  if (d.breakdown) spec.breakdown = { prop: text(cfg[d.breakdown.key], d.breakdown.fallback) };
  spec.measures = measures;
  const drop = keysOf(d);
  return { ...Object.fromEntries(Object.entries(cfg).filter(([k]) => !drop.includes(k))), dataSpec: spec };
}

/** dataSpec → khoá property cũ cho hàm mô hình Life. Chưa có dataSpec (chưa migrate) thì config giữ nguyên. */
export function lifeConfig(type: string, cfg: Config): Config {
  const d = LIFE_DATA[type];
  const spec = cfg.dataSpec as DataSpec | undefined;
  if (!d || !spec || !Array.isArray(spec.measures)) return cfg;
  const out: Config = { ...cfg };
  if (!d.dimension) out.dateProp = spec.dimension?.prop ?? "date";
  else if (d.dimension.key) out[d.dimension.key] = spec.dimension?.prop ?? "";
  if (d.list) out[d.list] = spec.measures.slice(d.measures.length).filter((m) => m.prop).map((m) => `${m.prop}:${m.label || m.prop}`).join(", ");
  d.measures.forEach((m, i) => (out[m.key] = spec.measures[i]?.prop ?? ""));
  if (d.breakdown) out[d.breakdown.key] = spec.breakdown?.prop ?? "";
  return out;
}

/** #44 — Life "Hợp" chỉ khi Entity có Field đúng nghĩa (Field mặc định của Chỉ số đầu). */
export function lifeFitHint(type: string, fieldKeys: string[] | undefined): string | undefined {
  const key = LIFE_DATA[type]?.measures[0]?.fallback;
  return key && fieldKeys?.includes(key) ? vt("Có Field {key}", { key }) : undefined;
}
