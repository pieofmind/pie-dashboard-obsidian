// #46 (ADR-0012) — 12 widget Garmin (Chuyên dụng) khai Ô dữ liệu: Phương diện = Field ngày, Chỉ số = Field Garmin.
// Mặc định từng Chỉ số = property hàm mô hình Garmin đang đọc, nên số hiển thị y như trước migration v31.
// Đổi Field ở Ô dữ liệu → `garminItems()` chép giá trị Field mới vào khoá mô hình đọc (bản sao, không sửa item gốc).
import type { DataCapability } from "./data-panel";
import type { CollectionItem, DataSpec, MeasureAgg } from "./source-types";
import { vt } from "../i18n";

type Config = Record<string, unknown>;
type Measure = [prop: string, label: string, agg: MeasureAgg];

const S: MeasureAgg = "sum";
const A: MeasureAgg = "avg";

const MEASURES: Record<string, Measure[]> = {
  "garmin-body-battery": [["body_battery", "Body Battery", A], ["bb_charged", vt("Đã sạc"), S], ["bb_drained", vt("Tiêu hao"), S], ["bb_max", vt("Đỉnh"), A], ["stress", vt("Căng thẳng"), A]],
  "garmin-hypnogram": [["sleep_score", vt("Điểm ngủ"), A], ["sleep_hours", vt("Giờ ngủ"), A], ["sleep_deep", vt("Sâu"), S], ["sleep_light", vt("Nông"), S], ["sleep_rem", "REM", S], ["sleep_awake", vt("Thức"), S]],
  "garmin-readiness": [["readiness", vt("Sẵn sàng"), A], ["sleep_score", vt("Điểm ngủ"), A], ["hrv_last_night", vt("HRV đêm qua"), A]],
  "garmin-training-status": [["vo2_max", "VO2 Max", A], ["hrv_weekly_avg", vt("HRV tuần"), A]],
  "garmin-calories": [["calories", vt("Tổng calo"), S], ["calories_active", vt("Calo vận động"), S], ["calories_resting", vt("Calo nghỉ"), S], ["calories_goal", vt("Mục tiêu"), A]],
  "garmin-steps-flow": [["steps", vt("Số bước"), S], ["step_goal", vt("Mục tiêu bước"), A], ["distance_km", vt("Quãng đường (km)"), S]],
  "garmin-stress": [["stress", vt("Căng thẳng"), A], ["stress_rest_min", vt("Phút nghỉ"), S], ["stress_low_min", vt("Phút thấp"), S], ["stress_med_min", vt("Phút vừa"), S], ["stress_high_min", vt("Phút cao"), S]],
  "garmin-fitness-age": [["bmi", "BMI", A], ["body_fat", vt("% mỡ"), A], ["intensity_minutes", vt("Phút cường độ"), S]],
  "garmin-vo2max": [["vo2_max", "VO2 Max", A]],
  "garmin-intensity-minutes": [["intensity_minutes", vt("Phút cường độ"), S], ["intensity_goal", vt("Mục tiêu"), A]],
  "garmin-floors": [["floors", vt("Tầng leo"), S], ["floors_goal", vt("Mục tiêu"), A], ["floors_descended", vt("Tầng xuống"), S]],
  "garmin-hrv": [["hrv_last_night", vt("HRV đêm qua"), A], ["hrv_weekly_avg", vt("HRV tuần"), A]],
};

export const GARMIN_TYPES = Object.keys(MEASURES);

export function garminCap(type: string): DataCapability {
  const m = MEASURES[type];
  return { dimensions: 1, measures: [m.length, m.length], dimensionKind: "date", measureNames: m.map(([, label]) => label) };
}

const text = (v: unknown, fb: string): string => (typeof v === "string" && v.trim() ? v.trim() : fb);

/** Ô cũ (chỉ có dateProp) → dataSpec mặc định. Đã có dataSpec thì giữ nguyên (chạy lại không đổi). */
export function migrateGarminConfig(type: string, cfg: Config): Config {
  const m = MEASURES[type];
  if (!m || cfg.dataSpec !== undefined) return cfg;
  const rest = Object.fromEntries(Object.entries(cfg).filter(([k]) => k !== "dateProp"));
  return {
    ...rest,
    dataSpec: { dimension: { prop: text(cfg.dateProp, "date"), granularity: "day" }, measures: m.map(([prop, label, agg]) => ({ agg, prop, label })) },
  };
}

/** dataSpec → dateProp cho bindItems (tải theo Field ngày của Phương diện). */
export function garminConfig(cfg: Config): Config {
  const prop = (cfg.dataSpec as DataSpec | undefined)?.dimension?.prop;
  return prop ? { ...cfg, dateProp: prop } : cfg;
}

/** Item → bản sao có khoá mô hình (date + Field mặc định) lấy từ Field đang khai ở Ô dữ liệu. */
export function garminItems(type: string, cfg: Config, items: CollectionItem[]): CollectionItem[] {
  const spec = cfg.dataSpec as DataSpec | undefined;
  const m = MEASURES[type];
  if (!m || !spec || !Array.isArray(spec.measures)) return items;
  const all: Array<[string, string]> = [["date", spec.dimension?.prop ?? "date"], ...m.map(([key], i): [string, string] => [key, spec.measures[i]?.prop ?? key])];
  const pairs = all.filter(([k, p]) => p && p !== k);
  if (!pairs.length) return items;
  return items.map((it) => ({ ...it, properties: { ...it.properties, ...Object.fromEntries(pairs.map(([k, p]) => [k, it.properties[p]])) } }));
}

/** "Hợp" chỉ khi Entity có Field đúng nghĩa (Field mặc định của Chỉ số đầu). */
export function garminFitHint(type: string, fieldKeys: string[] | undefined): string | undefined {
  const key = MEASURES[type]?.[0]?.[0];
  return key && fieldKeys?.includes(key) ? vt("Có Field {key}", { key }) : undefined;
}
