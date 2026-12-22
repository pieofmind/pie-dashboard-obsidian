import type { PartialEntitySchema } from "./entity-schema";
import type { ResourceOption } from "./connection-types";
import type { MeasureAgg } from "./source-types";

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
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "steps", label: "Số bước", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "step_goal", label: "Mục tiêu bước", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "steps_pct", label: "% Mục tiêu bước", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "distance_km", label: "Quãng đường (km)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "distance_m", label: "Quãng đường (mét)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "floors", label: "Số tầng leo", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "floors_goal", label: "Mục tiêu tầng leo", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "floors_pct", label: "% Mục tiêu tầng leo", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "floors_descended", label: "Số tầng xuống", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "calories", label: "Calo tiêu hao", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "calories_active", label: "Calo hoạt động", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "calories_resting", label: "Calo nghỉ ngơi", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "resting_hr", label: "Nhịp tim nghỉ", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hr_min", label: "Nhịp tim thấp nhất", type: "number", role: "measure", defaultAgg: AGG_MIN },
      { key: "hr_max", label: "Nhịp tim cao nhất", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "stress", label: "Mức căng thẳng", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "stress_max", label: "Căng thẳng đỉnh", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "stress_qualifier", label: "Trạng thái căng thẳng", type: "text", role: "dimension" },
      { key: "hr_rest", label: "Phút vùng nghỉ", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "hr_light", label: "Phút vùng nhẹ", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "hr_cardio", label: "Phút vùng cardio", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "hr_peak", label: "Phút vùng đỉnh", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "body_battery", label: "Năng lượng (Body Battery)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bb_min", label: "Body Battery thấp nhất", type: "number", role: "measure", defaultAgg: AGG_MIN },
      { key: "bb_max", label: "Body Battery cao nhất", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "bb_charged", label: "Mức sạc pin (+)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_drained", label: "Tiêu hao pin (-)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_feedback", label: "Nhận xét Body Battery", type: "text", role: "dimension" },
      { key: "readiness", label: "Sẵn sàng tập", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "intensity_minutes", label: "Số phút cường độ", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "intensity_moderate", label: "Phút vừa phải", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "intensity_vigorous", label: "Phút mạnh mẽ", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "intensity_goal", label: "Mục tiêu phút cường độ", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "water", label: "Số ly nước", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "water_ml", label: "Lượng nước (ml)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "water_l", label: "Lượng nước (Lít)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "water_goal", label: "Mục tiêu số ly nước", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "water_goal_l", label: "Mục tiêu nước (Lít)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "respiration_avg", label: "Hô hấp trung bình (nhịp/phút)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "spo2_avg", label: "Nồng độ oxy SpO2 (%)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max", label: "VO2 Max", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max_precise", label: "VO2 Max chính xác", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_last_night", label: "HRV đêm qua (ms)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_weekly_avg", label: "HRV trung bình 7 ngày (ms)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_status", label: "Trạng thái HRV", type: "text", role: "dimension" },
      { key: "weight", label: "Cân nặng (kg)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "weight_kg", label: "Cân nặng (kg)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bmi", label: "Chỉ số khối cơ thể BMI", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "body_fat", label: "Tỷ lệ mỡ cơ thể (%)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "body_fat_pct", label: "Tỷ lệ mỡ (%)", type: "number", role: "measure", defaultAgg: AGG_AVG },
    ],
  },
  sleep: {
    fields: [
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "sleep_score", label: "Điểm giấc ngủ", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_quality", label: "Chất lượng ngủ", type: "text", role: "dimension" },
      { key: "sleep_hours", label: "Thời lượng ngủ (giờ)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_duration_sec", label: "Thời lượng ngủ (giây)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "sleep_start", label: "Giờ đi ngủ", type: "text", role: "dimension" },
      { key: "sleep_end", label: "Giờ thức dậy", type: "text", role: "dimension" },
      { key: "sleep_deep", label: "Ngủ sâu (phút)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_light", label: "Ngủ nông (phút)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_rem", label: "Ngủ REM (phút)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_awake", label: "Thời gian thức (phút)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "deep_hours", label: "Ngủ sâu (giờ)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "light_hours", label: "Ngủ nông (giờ)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "rem_hours", label: "Ngủ REM (giờ)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "awake_hours", label: "Thời gian thức (giờ)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "deep_pct", label: "Tỷ lệ ngủ sâu (%)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "light_pct", label: "Tỷ lệ ngủ nông (%)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "rem_pct", label: "Tỷ lệ ngủ REM (%)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "awake_count", label: "Số lần thức giấc", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "avg_sleep_stress", label: "Mức căng thẳng khi ngủ", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "avg_sleep_hr", label: "Nhịp tim khi ngủ", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_respiration_avg", label: "Hô hấp khi ngủ (nhịp/phút)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_need_hours", label: "Nhu cầu ngủ (giờ)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "sleep_feedback", label: "Nhận xét giấc ngủ", type: "text", role: "dimension" },
      { key: "nap_hours", label: "Giấc ngủ ngắn (giờ)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "naps_count", label: "Số giấc ngủ ngắn", type: "number", role: "measure", defaultAgg: AGG_SUM },
    ],
  },
  "body-battery": {
    fields: [
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "body_battery", label: "Body Battery hiện tại", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bb_min", label: "Body Battery thấp nhất", type: "number", role: "measure", defaultAgg: AGG_MIN },
      { key: "bb_max", label: "Body Battery cao nhất", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "bb_charged", label: "Mức sạc (+)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_drained", label: "Tiêu hao (-)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "bb_feedback", label: "Nhận xét pin cơ thể", type: "text", role: "dimension" },
    ],
  },
  "activity-rings": {
    fields: [
      { key: "label", label: "Mục tiêu", type: "text", role: "dimension" },
      { key: "progress", label: "% Hoàn thành", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "value", label: "Giá trị thực tế", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "goal", label: "Chỉ tiêu", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "unit", label: "Đơn vị", type: "text", role: "dimension" },
    ],
  },
  "vo2-max": {
    fields: [
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "vo2_max", label: "VO2 Max", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max_precise", label: "VO2 Max chính xác", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "vo2_max_sport", label: "Bộ môn", type: "text", role: "dimension" },
    ],
  },
  hrv: {
    fields: [
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "hrv_last_night", label: "HRV đêm qua (ms)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_weekly_avg", label: "HRV 7 ngày (ms)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "hrv_5min_high", label: "HRV 5 phút cao nhất (ms)", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "hrv_status", label: "Trạng thái HRV", type: "text", role: "dimension" },
      { key: "hrv_feedback", label: "Nhận xét HRV", type: "text", role: "dimension" },
    ],
  },
  weight: {
    fields: [
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "weight_kg", label: "Cân nặng (kg)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bmi", label: "Chỉ số BMI", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "body_fat", label: "Tỷ lệ mỡ (%)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "muscle_mass", label: "Khối lượng cơ (kg)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "bone_mass", label: "Khối lượng xương (kg)", type: "number", role: "measure", defaultAgg: AGG_AVG },
    ],
  },
  activities: {
    fields: [
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "name", label: "Tên hoạt động", type: "text", role: "dimension" },
      { key: "sport", label: "Môn thể thao", type: "text", role: "dimension" },
      { key: "distance_km", label: "Cự ly (km)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "duration_min", label: "Thời gian (phút)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "avg_pace", label: "Pace trung bình", type: "text", role: "dimension" },
      { key: "avg_speed_kmh", label: "Tốc độ TB (km/h)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_speed_kmh", label: "Tốc độ tối đa (km/h)", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "avg_hr", label: "Nhịp tim TB", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_hr", label: "Nhịp tim tối đa", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "calories", label: "Calo tiêu hao", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "steps", label: "Số bước trong bài tập", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "avg_cadence", label: "Cadence TB (bước/phút)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_cadence", label: "Cadence tối đa", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "avg_power", label: "Công suất TB (W)", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "max_power", label: "Công suất đỉnh (W)", type: "number", role: "measure", defaultAgg: AGG_MAX },
      { key: "elevation_gain_m", label: "Độ cao tăng (m)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "elevation_loss_m", label: "Độ cao giảm (m)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "aerobic_training_effect", label: "Hiệu quả Aerobic", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "anaerobic_training_effect", label: "Hiệu quả Anaerobic", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "training_effect_label", label: "Nhãn hiệu quả tập", type: "text", role: "dimension" },
      { key: "training_load", label: "Tải trọng tập luyện", type: "number", role: "measure", defaultAgg: AGG_AVG },
      { key: "water_estimated_ml", label: "Nước tiêu hao ước tính (ml)", type: "number", role: "measure", defaultAgg: AGG_SUM },
      { key: "location_name", label: "Địa điểm", type: "text", role: "dimension" },
    ],
  },
  // #46 — Body Battery theo mốc giờ của ngày mới nhất (Ô dữ liệu theo giờ: Phương diện = time).
  "body-battery-intraday": {
    fields: [
      { key: "time", label: "Mốc giờ", type: "text", role: "dimension" },
      { key: "date", label: "Ngày", type: "date", role: "dimension" },
      { key: "body_battery", label: "Body Battery", type: "number", role: "measure", defaultAgg: AGG_AVG },
    ],
  },
};

export function describeGarminResource(resourceType: string): PartialEntitySchema | null {
  return GARMIN_SCHEMAS[resourceType] ?? GARMIN_SCHEMAS["daily-summary"] ?? null;
}

export async function listGarminResources(): Promise<ResourceOption[]> {
  return [
    { label: "Chỉ số hàng ngày (Daily Summary)", values: { resourceType: "daily-summary" } },
    { label: "Giấc ngủ & Các pha ngủ (Sleep)", values: { resourceType: "sleep" } },
    { label: "Năng lượng cơ thể (Body Battery)", values: { resourceType: "body-battery" } },
    { label: "Vòng vận động (Activity Rings)", values: { resourceType: "activity-rings" } },
    { label: "VO2 Max (Chỉ số VO2 Max)", values: { resourceType: "vo2-max" } },
    { label: "Biến thiên nhịp tim (HRV Status)", values: { resourceType: "hrv" } },
    { label: "Cân nặng & BMI (Weight)", values: { resourceType: "weight" } },
    { label: "Hoạt động & Bài tập (Activities)", values: { resourceType: "activities" } },
    { label: "Body Battery theo giờ (ngày gần nhất)", values: { resourceType: "body-battery-intraday" } },
  ];
}
