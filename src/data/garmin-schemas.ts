import type { PartialEntitySchema } from "./entity-schema";
import type { ResourceOption } from "./connection-types";
import type { MeasureAgg } from "./source-types";
import { vt } from "../i18n";

const AGG_SUM: MeasureAgg = "sum";
const AGG_AVG: MeasureAgg = "avg";
const AGG_MIN: MeasureAgg = "min";
const AGG_MAX: MeasureAgg = "max";

/* ============================================================
   Schemas cho describeResource
   ============================================================ */

type PublishedField = NonNullable<PartialEntitySchema["fields"]>[number];

export const GARMIN_SCHEMAS: Record<string, { fields: PublishedField[] }> = {
  "daily-summary": {
    fields: [
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "steps", label: vt("Số bước"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "step_goal", label: vt("Mục tiêu bước"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "steps_pct", label: vt("% Mục tiêu bước"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "distance_km", label: vt("Quãng đường (km)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "distance_m", label: vt("Quãng đường (mét)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "floors", label: vt("Số tầng leo"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "floors_goal", label: vt("Mục tiêu tầng leo"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "floors_pct", label: vt("% Mục tiêu tầng leo"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "floors_descended", label: vt("Số tầng xuống"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "calories", label: vt("Calo tiêu hao"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "calories_active", label: vt("Calo hoạt động"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "calories_resting", label: vt("Calo nghỉ ngơi"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "resting_hr", label: vt("Nhịp tim nghỉ"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hr_min", label: vt("Nhịp tim thấp nhất"), type: "number", role: "measure", defaultAgg: AGG_MIN },
      { key: "hr_max", label: vt("Nhịp tim cao nhất"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "stress", label: vt("Mức căng thẳng"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "stress_max", label: vt("Căng thẳng đỉnh"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "stress_qualifier", label: vt("Trạng thái căng thẳng"), type: "text", role: "dimension" },
      { key: "hr_rest", label: vt("Phút vùng nghỉ"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "hr_light", label: vt("Phút vùng nhẹ"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "hr_cardio", label: vt("Phút vùng cardio"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "hr_peak", label: vt("Phút vùng đỉnh"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "body_battery", label: vt("Năng lượng (Body Battery)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bb_min", label: vt("Body Battery thấp nhất"), type: "number", role: "measure", defaultAgg: AGG_MIN },
      { key: "bb_max", label: vt("Body Battery cao nhất"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "bb_charged", label: vt("Mức sạc pin (+)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_drained", label: vt("Tiêu hao pin (-)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_feedback", label: vt("Nhận xét Body Battery"), type: "text", role: "dimension" },
      { key: "readiness", label: vt("Sẵn sàng tập"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "intensity_minutes", label: vt("Số phút cường độ"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "intensity_moderate", label: vt("Phút vừa phải"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "intensity_vigorous", label: vt("Phút mạnh mẽ"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "intensity_goal", label: vt("Mục tiêu phút cường độ"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "water", label: vt("Số ly nước"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "water_ml", label: vt("Lượng nước (ml)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "water_l", label: vt("Lượng nước (Lít)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "water_goal", label: vt("Mục tiêu số ly nước"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "water_goal_l", label: vt("Mục tiêu nước (Lít)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "respiration_avg", label: vt("Hô hấp trung bình (nhịp/phút)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "spo2_avg", label: vt("Nồng độ oxy SpO2 (%)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max", label: "VO2 Max", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max_precise", label: vt("VO2 Max chính xác"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_last_night", label: vt("HRV đêm qua (ms)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_weekly_avg", label: vt("HRV trung bình 7 ngày (ms)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_status", label: vt("Trạng thái HRV"), type: "text", role: "dimension" },
      { key: "weight", label: vt("Cân nặng (kg)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "weight_kg", label: vt("Cân nặng (kg)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bmi", label: vt("Chỉ số khối cơ thể BMI"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "body_fat", label: vt("Tỷ lệ mỡ cơ thể (%)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "body_fat_pct", label: vt("Tỷ lệ mỡ (%)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
    ],
  },
  sleep: {
    fields: [
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "sleep_score", label: vt("Điểm giấc ngủ"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_quality", label: vt("Chất lượng ngủ"), type: "text", role: "dimension" },
      { key: "sleep_hours", label: vt("Thời lượng ngủ (giờ)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_duration_sec", label: vt("Thời lượng ngủ (giây)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "sleep_start", label: vt("Giờ đi ngủ"), type: "text", role: "dimension" },
      { key: "sleep_end", label: vt("Giờ thức dậy"), type: "text", role: "dimension" },
      { key: "sleep_deep", label: vt("Ngủ sâu (phút)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_light", label: vt("Ngủ nông (phút)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_rem", label: vt("Ngủ REM (phút)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_awake", label: vt("Thời gian thức (phút)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "deep_hours", label: vt("Ngủ sâu (giờ)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "light_hours", label: vt("Ngủ nông (giờ)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "rem_hours", label: vt("Ngủ REM (giờ)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "awake_hours", label: vt("Thời gian thức (giờ)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "deep_pct", label: vt("Tỷ lệ ngủ sâu (%)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "light_pct", label: vt("Tỷ lệ ngủ nông (%)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "rem_pct", label: vt("Tỷ lệ ngủ REM (%)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "awake_count", label: vt("Số lần thức giấc"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "avg_sleep_stress", label: vt("Mức căng thẳng khi ngủ"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "avg_sleep_hr", label: vt("Nhịp tim khi ngủ"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_respiration_avg", label: vt("Hô hấp khi ngủ (nhịp/phút)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_need_hours", label: vt("Nhu cầu ngủ (giờ)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_feedback", label: vt("Nhận xét giấc ngủ"), type: "text", role: "dimension" },
      { key: "nap_hours", label: vt("Giấc ngủ ngắn (giờ)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "naps_count", label: vt("Số giấc ngủ ngắn"), type: "number", role: "measure", defaultAgg: AGG_SUM },
    ],
  },
  "body-battery": {
    fields: [
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "body_battery", label: vt("Body Battery hiện tại"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bb_min", label: vt("Body Battery thấp nhất"), type: "number", role: "measure", defaultAgg: AGG_MIN },
      { key: "bb_max", label: vt("Body Battery cao nhất"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "bb_charged", label: vt("Mức sạc (+)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_drained", label: vt("Tiêu hao (-)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_feedback", label: vt("Nhận xét pin cơ thể"), type: "text", role: "dimension" },
    ],
  },
  "activity-rings": {
    fields: [
      { key: "label", label: vt("Mục tiêu"), type: "text", role: "dimension" },
      { key: "progress", label: vt("% Hoàn thành"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "value", label: vt("Giá trị thực tế"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "goal", label: vt("Chỉ tiêu"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "unit", label: vt("Đơn vị"), type: "text", role: "dimension" },
    ],
  },
  "vo2-max": {
    fields: [
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "vo2_max", label: "VO2 Max", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max_precise", label: vt("VO2 Max chính xác"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max_sport", label: vt("Bộ môn"), type: "text", role: "dimension" },
    ],
  },
  hrv: {
    fields: [
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "hrv_last_night", label: vt("HRV đêm qua (ms)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_weekly_avg", label: vt("HRV 7 ngày (ms)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_5min_high", label: vt("HRV 5 phút cao nhất (ms)"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "hrv_status", label: vt("Trạng thái HRV"), type: "text", role: "dimension" },
      { key: "hrv_feedback", label: vt("Nhận xét HRV"), type: "text", role: "dimension" },
    ],
  },
  weight: {
    fields: [
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "weight_kg", label: vt("Cân nặng (kg)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bmi", label: vt("Chỉ số BMI"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "body_fat", label: vt("Tỷ lệ mỡ (%)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "muscle_mass", label: vt("Khối lượng cơ (kg)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bone_mass", label: vt("Khối lượng xương (kg)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
    ],
  },
  activities: {
    fields: [
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "name", label: vt("Tên hoạt động"), type: "text", role: "dimension" },
      { key: "sport", label: vt("Môn thể thao"), type: "text", role: "dimension" },
      { key: "distance_km", label: vt("Cự ly (km)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "duration_min", label: vt("Thời gian (phút)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "avg_pace", label: vt("Pace trung bình"), type: "text", role: "dimension" },
      { key: "avg_speed_kmh", label: vt("Tốc độ TB (km/h)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_speed_kmh", label: vt("Tốc độ tối đa (km/h)"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "avg_hr", label: vt("Nhịp tim TB"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_hr", label: vt("Nhịp tim tối đa"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "calories", label: vt("Calo tiêu hao"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "steps", label: vt("Số bước trong bài tập"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "avg_cadence", label: vt("Cadence TB (bước/phút)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_cadence", label: vt("Cadence tối đa"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "avg_power", label: vt("Công suất TB (W)"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_power", label: vt("Công suất đỉnh (W)"), type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "elevation_gain_m", label: vt("Độ cao tăng (m)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "elevation_loss_m", label: vt("Độ cao giảm (m)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "aerobic_training_effect", label: vt("Hiệu quả Aerobic"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "anaerobic_training_effect", label: vt("Hiệu quả Anaerobic"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "training_effect_label", label: vt("Nhãn hiệu quả tập"), type: "text", role: "dimension" },
      { key: "training_load", label: vt("Tải trọng tập luyện"), type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "water_estimated_ml", label: vt("Nước tiêu hao ước tính (ml)"), type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "location_name", label: vt("Địa điểm"), type: "text", role: "dimension" },
    ],
  },
  // #46 — Body Battery theo mốc giờ của ngày mới nhất (Ô dữ liệu theo giờ: Phương diện = time).
  "body-battery-intraday": {
    fields: [
      { key: "time", label: vt("Mốc giờ"), type: "text", role: "dimension" },
      { key: "date", label: vt("Ngày"), type: "date", role: "dimension" },
      { key: "body_battery", label: "Body Battery", type: "number", role: "measure", defaultAgg: AGG_AVG },
    ],
  },
};

export function describeGarminResource(resourceType: string): PartialEntitySchema | null {
  return GARMIN_SCHEMAS[resourceType] ?? GARMIN_SCHEMAS["daily-summary"] ?? null;
}

export async function listGarminResources(): Promise<ResourceOption[]> {
  return [
    { label: vt("Chỉ số hàng ngày (Daily Summary)"), values: { resourceType: "daily-summary" } },
    { label: vt("Giấc ngủ & Các pha ngủ (Sleep)"), values: { resourceType: "sleep" } },
    { label: vt("Năng lượng cơ thể (Body Battery)"), values: { resourceType: "body-battery" } },
    { label: vt("Vòng vận động (Activity Rings)"), values: { resourceType: "activity-rings" } },
    { label: vt("VO2 Max (Chỉ số VO2 Max)"), values: { resourceType: "vo2-max" } },
    { label: vt("Biến thiên nhịp tim (HRV Status)"), values: { resourceType: "hrv" } },
    { label: vt("Cân nặng & BMI (Weight)"), values: { resourceType: "weight" } },
    { label: vt("Hoạt động & Bài tập (Activities)"), values: { resourceType: "activities" } },
    { label: vt("Body Battery theo giờ (ngày gần nhất)"), values: { resourceType: "body-battery-intraday" } },
  ];
}
