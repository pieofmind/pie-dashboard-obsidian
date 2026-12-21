import { httpJson, httpReq } from "./remote-http";
import type { ConnectionType, ConnResolver, ResourceOption } from "./connection-types";
import type { PartialEntitySchema } from "./entity-schema";
import type { DataSourceAdapter, GarminSource, MeasureAgg, RawRecord } from "./source-types";
import { asArr, at, isObj, str } from "./json-read";

const AGG_SUM: MeasureAgg = "sum";
const AGG_AVG: MeasureAgg = "avg";
const AGG_MIN: MeasureAgg = "min";
const AGG_MAX: MeasureAgg = "max";

/** Base URL của Garmin Connect Personal API (bản quốc tế). */
export const GARMIN_BASE_URL = "https://personal.connectapi.garmin.com";
export const GARMIN_TOKEN_URL = `${GARMIN_BASE_URL}/personalapitoken-service/personal-api/personal-api-key/token`;

/** Cache lưu Bearer token tạm trong bộ nhớ (23.5 giờ). */
interface TokenCacheEntry {
  token: string;
  expiresAt: number;
}

const tokenCache = new Map<string, TokenCacheEntry>();

export function clearGarminTokenCache(): void {
  tokenCache.clear();
}

/** Cache dữ liệu query để tránh gọi API liên tục mỗi khi chuyển dashboard. */
interface DataCacheEntry {
  data: RawRecord[];
  expiresAt: number;
}

const dataCache = new Map<string, DataCacheEntry>();

/** Xoá cache truy vấn. Nếu truyền connectionId thì xoá của connection đó, ngược lại xoá hết. */
export function clearGarminCache(connectionId?: string): void {
  if (connectionId) {
    for (const key of dataCache.keys()) {
      if (key.startsWith(`${connectionId}:`)) {
        dataCache.delete(key);
      }
    }
  } else {
    dataCache.clear();
    clearGarminTokenCache();
  }
}

/** Đổi Personal API Key lấy 24h Bearer token từ endpoint chính thức của Garmin. */
export async function exchangeGarminToken(apiKey: string): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new Error("Garmin API: Chưa cấu hình Personal API Key");

  const cached = tokenCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  const res = await httpReq({
    url: GARMIN_TOKEN_URL,
    method: "POST",
    headers: {
      Authorization: `ApiKey ${key}`,
    },
  });

  const raw = (res.text ?? "").trim();
  let token = raw;
  if (raw.startsWith("{")) {
    try {
      const json: unknown = typeof res.json === "object" && res.json ? res.json : JSON.parse(raw);
      token = (at(json, "accessToken") || at(json, "access_token") || at(json, "token") || raw) as string;
    } catch {
      token = raw;
    }
  }

  if (!token) {
    throw new Error("Garmin API: Không lấy được Bearer token từ phản hồi server");
  }

  tokenCache.set(key, {
    token,
    expiresAt: Date.now() + 23.5 * 3600 * 1000,
  });

  return token;
}

/* ============================================================
   Helper định dạng và tính toán số liệu
   ============================================================ */

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function formatPace(speedMps?: number): string {
  if (!speedMps || speedMps <= 0) return "0:00 /km";
  const secPerKm = 1000 / speedMps;
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs} /km`;
}

function formatDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fmtHm(val: unknown): string {
  if (!val) return "";
  const d = typeof val === "number" ? new Date(val) : new Date(val as string);
  if (isNaN(d.getTime())) return "";
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function computeDateRange(daysBack: number = 7): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - Math.max(1, Math.min(30, daysBack)));
  return {
    startDate: formatDateIso(start),
    endDate: formatDateIso(end),
  };
}

/* ============================================================
   Mappers chuẩn hoá RawRecord - BÓC TOÀN DIỆN MỌI TRƯỜNG
   ============================================================ */

export function mapGarminDaily(row: unknown): RawRecord {
  const f = (...keys: string[]): unknown => at(row, ...keys);
  const date = (f("calendarDate") || "") as string;

  // 1. Bước chân & Quãng đường di chuyển
  const steps = Number(f("movement", "steps", "value") ?? f("totalSteps") ?? f("steps") ?? 0);
  const stepGoal = Number(f("movement", "steps", "goal") ?? f("stepGoal") ?? 10000);
  const stepsPct = Math.round((steps / (stepGoal || 1)) * 100);
  const distMeters = Number(f("movement", "steps", "distanceInMeters") ?? f("totalDistanceMeters") ?? f("distanceInMeters") ?? 0);
  const distKm = round2(distMeters / 1000);

  // 2. Số tầng leo (Ascended / Descended)
  const floors = Number(f("movement", "floorsAscended", "value") ?? f("floorsAscended") ?? 0);
  const floorsGoal = Number(f("movement", "floorsAscended", "goal") ?? 10);
  const floorsPct = Math.round((floors / (floorsGoal || 1)) * 100);
  const floorsDescended = Number(f("movement", "floorsDescended", "value") ?? f("floorsDescended") ?? 0);
  const floorsAscendedM = round2(Number(f("movement", "floorsAscended", "distanceInMeters") ?? 0));
  const floorsDescendedM = round2(Number(f("movement", "floorsDescended", "distanceInMeters") ?? 0));

  // 3. Calo tiêu thụ & Nghỉ ngơi
  const calories = Number(f("calories", "burnedTotal") ?? f("totalKilocalories") ?? f("activeKilocalories") ?? 0);
  const calActive = Number(f("calories", "burnedActive") ?? f("activeKilocalories") ?? 0);
  const calResting = Number(f("calories", "burnedResting") ?? f("restingKilocalories") ?? (calories > calActive ? calories - calActive : 0));
  const calGoal = Number(f("calories", "goal") ?? 2000);
  const caloriesPct = Math.round((calories / (calGoal || 1)) * 100);

  // 4. Nhịp tim & Nhịp tim nghỉ
  const restingHr = f("heartRate", "restingValue") ?? f("restingHeartRate") ?? null;
  const hrMin = f("heartRate", "minValue") ?? null;
  const hrMax = f("heartRate", "maxValue") ?? null;

  // 5. Căng thẳng (Stress) & Thời lượng các phân vùng
  const stress = f("stress", "avgLevel") ?? f("averageStressLevel") ?? null;
  const stressMax = f("stress", "maxLevel") ?? null;
  const stressQualifier = f("stress", "qualifier") ?? "";
  const stressRestMin = Math.round(Number(f("stress", "restDurationInMillis") ?? 0) / 60000);
  const stressActivityMin = Math.round(Number(f("stress", "activityDurationInMillis") ?? 0) / 60000);
  const stressLowMin = Math.round(Number(f("stress", "lowStressDurationInMillis") ?? 0) / 60000);
  const stressMedMin = Math.round(Number(f("stress", "mediumStressDurationInMillis") ?? 0) / 60000);
  const stressHighMin = Math.round(Number(f("stress", "highStressDurationInMillis") ?? 0) / 60000);
  const stressRestPct = round2(Number(f("stress", "restProportion") ?? 0) * 100);
  const stressActivityPct = round2(Number(f("stress", "activityProportion") ?? 0) * 100);
  const stressLowPct = round2(Number(f("stress", "lowStressProportion") ?? 0) * 100);
  const stressMedPct = round2(Number(f("stress", "mediumStressProportion") ?? 0) * 100);
  const stressHighPct = round2(Number(f("stress", "highStressProportion") ?? 0) * 100);

  // Phân vùng nhịp tim cho widget life-heart
  const hrRest = stressRestMin;
  const hrLight = stressLowMin;
  const hrCardio = stressMedMin;
  const hrPeak = stressHighMin;

  // 6. Body Battery (Năng lượng cơ thể)
  const bbCurrent = f("bodyBattery", "latestValue") ?? f("bodyBatteryMostRecentValue") ?? f("bodyBattery", "maxValue") ?? null;
  const bbMin = f("bodyBattery", "minValue") ?? null;
  const bbMax = f("bodyBattery", "maxValue") ?? null;
  const bbCharged = f("bodyBattery", "chargedValue") ?? f("bodyBatteryChargedValue") ?? null;
  const bbDrained = f("bodyBattery", "drainedValue") ?? f("bodyBatteryDrainedValue") ?? null;
  const bbFeedback = f("bodyBattery", "dynamicFeedbackEvent", "feedbackShortType") ?? "";
  const bbEodFeedback = f("bodyBattery", "endOfDayDynamicFeedbackEvent", "feedbackShortType") ?? "";
  const bbEvents = f("bodyBattery", "activityEvents");
  const bbEventsCount = Array.isArray(bbEvents) ? bbEvents.length : 0;

  // 7. Sẵn sàng luyện tập (Training Readiness)
  const readiness = f("trainingReadiness") ?? f("trainingReadinessScore") ?? (bbCurrent !== null ? Math.round(((bbCurrent as number) + (stress !== null ? Math.max(0, 100 - (stress as number)) : 50)) / 2) : null);

  // 8. Số phút cường độ (Intensity Minutes)
  const intModerate = Number(f("intensityMinutes", "moderate") ?? 0);
  const intVigorous = Number(f("intensityMinutes", "vigorous") ?? 0);
  const intensityMin = intModerate + intVigorous * 2;
  const intensityGoal = Number(f("intensityMinutes", "goal") ?? 150);
  const intensityPct = Math.round((intensityMin / (intensityGoal || 1)) * 100);

  // 9. Lượng nước uống (Hydration)
  const waterConsumedMl = Number(f("hydration", "consumedInMl") ?? 0);
  const waterGoalMl = Number(f("hydration", "goalInMl") ?? 2000);
  const waterGlasses = Math.round(waterConsumedMl / 250);
  const waterL = round2(waterConsumedMl / 1000);
  const waterGoalL = round2(waterGoalMl / 1000);
  const waterGoalGlasses = Math.max(1, Math.round(waterGoalMl / 250));
  const waterPct = Math.round((waterConsumedMl / (waterGoalMl || 1)) * 100);

  // 10. Hô hấp (Respiration) & SpO2 (Pulse Ox)
  const respAvg = f("respiration", "avgValue") ?? f("respiration", "average") ?? f("averageRespirationValue") ?? null;
  const respMin = f("respiration", "minValue") ?? null;
  const respMax = f("respiration", "maxValue") ?? null;
  const respLatest = f("respiration", "latestValue") ?? null;
  const spo2Avg = f("pulseOx", "avg") ?? f("pulseOx", "avgSpO2") ?? null;
  const spo2Latest = f("pulseOx", "latestValue") ?? null;
  const spo2AltitudeM = f("pulseOx", "avgAltitudeInMeters") ?? null;

  // 11. VO2 Max (Được gộp từ metrics service)
  const vo2Max = f("vo2_max") ?? f("vo2MaxValue") ?? f("generic", "vo2MaxValue") ?? null;
  const vo2Precise = f("vo2_max_precise") ?? f("generic", "vo2MaxPreciseValue") ?? null;
  const vo2Sport = f("vo2_max_sport") ?? f("generic", "sport") ?? "RUNNING";

  // 12. HRV (Được gộp từ HRV service)
  const hrvLastNight = f("hrv_last_night") ?? null;
  const hrvWeeklyAvg = f("hrv_weekly_avg") ?? null;
  const hrv5minHigh = f("hrv_5min_high") ?? null;
  const hrvStatus = f("hrv_status") ?? "";
  const hrvLow = f("hrv_baseline_low") ?? null;
  const hrvHigh = f("hrv_baseline_high") ?? null;
  const hrvFeedback = f("hrv_feedback") ?? "";

  // 13. Cân nặng & Thành phần cơ thể (Được gộp từ weight service)
  const weightKg = f("weight_kg") ?? (f("minWeight") ? round2(Number(f("minWeight")) / 1000) : null);
  const bmi = f("bmi") ?? null;
  const rawBodyFat = f("body_fat") ?? f("latestWeight", "bodyFat") ?? null;
  // Sử dụng tỷ lệ mỡ đo từ cân điện tử, hoặc ước tính chuẩn theo Deurenberg từ BMI
  const bodyFat = rawBodyFat !== null ? round2(Number(rawBodyFat)) : (bmi ? round2(1.2 * Number(bmi) + 0.23 * 31 - 10.8 - 5.4) : null);
  const muscleMass = f("muscle_mass") ?? null;
  const boneMass = f("bone_mass") ?? null;
  const bodyWater = f("body_water") ?? null;

  return {
    title: date || "Chỉ số ngày",
    frontmatter: {
      // Giữ nguyên các thuộc tính gốc làm fallback
      ...(row as object),
      date,
      // Bước chân & Di chuyển
      steps,
      step_goal: stepGoal,
      steps_pct: stepsPct,
      distance_km: distKm,
      distance_m: distMeters,
      // Tầng leo
      floors,
      floors_goal: floorsGoal,
      floors_pct: floorsPct,
      floors_descended: floorsDescended,
      floors_ascended_m: floorsAscendedM,
      floors_descended_m: floorsDescendedM,
      // Calo
      calories,
      calories_total: calories,
      calories_active: calActive,
      calories_resting: calResting,
      calories_goal: calGoal,
      calories_pct: caloriesPct,
      // Nhịp tim
      resting_hr: restingHr,
      heart_rest: restingHr,
      hr_min: hrMin,
      hr_max: hrMax,
      hr_avg: restingHr,
      // Stress & zones
      stress,
      stress_avg: stress,
      stress_max: stressMax,
      stress_qualifier: stressQualifier,
      stress_rest_min: stressRestMin,
      stress_activity_min: stressActivityMin,
      stress_low_min: stressLowMin,
      stress_med_min: stressMedMin,
      stress_high_min: stressHighMin,
      stress_rest_pct: stressRestPct,
      stress_activity_pct: stressActivityPct,
      stress_low_pct: stressLowPct,
      stress_med_pct: stressMedPct,
      stress_high_pct: stressHighPct,
      hr_rest: hrRest,
      hr_light: hrLight,
      hr_cardio: hrCardio,
      hr_peak: hrPeak,
      // Body Battery
      body_battery: bbCurrent,
      bb_latest: bbCurrent,
      bb_min: bbMin,
      bb_max: bbMax,
      bb_charged: bbCharged,
      bb_drained: bbDrained,
      bb_feedback: bbFeedback,
      bb_end_of_day_feedback: bbEodFeedback,
      bb_activity_events_count: bbEventsCount,
      // Sẵn sàng luyện tập
      readiness,
      training_readiness: readiness,
      // Số phút cường độ
      intensity_minutes: intensityMin,
      intensity_moderate: intModerate,
      intensity_vigorous: intVigorous,
      intensity_goal: intensityGoal,
      intensity_pct: intensityPct,
      // Nước
      water: waterGlasses,
      water_ml: waterConsumedMl,
      water_l: waterL,
      water_goal: waterGoalGlasses,
      water_goal_ml: waterGoalMl,
      water_goal_l: waterGoalL,
      water_pct: waterPct,
      // Hô hấp & SpO2
      respiration_avg: respAvg,
      respiration_min: respMin,
      respiration_max: respMax,
      respiration_latest: respLatest,
      spo2_avg: spo2Avg,
      spo2_latest: spo2Latest,
      spo2_altitude_m: spo2AltitudeM,
      // VO2 Max
      vo2_max: vo2Max,
      vo2_max_precise: vo2Precise,
      vo2_max_sport: vo2Sport,
      // HRV
      hrv_last_night: hrvLastNight,
      hrv_weekly_avg: hrvWeeklyAvg,
      hrv_5min_high: hrv5minHigh,
      hrv_status: hrvStatus,
      hrv_baseline_low: hrvLow,
      hrv_baseline_high: hrvHigh,
      hrv_feedback: hrvFeedback,
      // Cân nặng
      weight: weightKg,
      weight_kg: weightKg,
      bmi,
      body_fat: bodyFat,
      body_fat_pct: bodyFat,
      fat_pct: bodyFat,
      muscle_mass: muscleMass,
      bone_mass: boneMass,
      body_water: bodyWater,
    },
    tags: ["garmin", "daily"],
    links: [],
  };
}

export function mapGarminSleep(row: unknown): RawRecord {
  const f = (...keys: string[]): unknown => at(row, ...keys);
  const date = (f("calendarDate") || "") as string;

  // 1. Điểm số & Chất lượng
  const score = f("sleepScores", "overall", "value") ?? f("overallSleepScore") ?? f("sleepScore") ?? null;
  const quality = f("sleepScores", "overall", "qualifierKey") ?? "";
  const scoreDurationQual = f("sleepScores", "totalDuration", "qualifierKey") ?? "";
  const scoreStressQual = f("sleepScores", "stress", "qualifierKey") ?? "";
  const scoreAwakeQual = f("sleepScores", "awakeCount", "qualifierKey") ?? "";
  const scoreRemQual = f("sleepScores", "remPercentage", "qualifierKey") ?? "";
  const scoreLightQual = f("sleepScores", "lightPercentage", "qualifierKey") ?? "";
  const scoreDeepQual = f("sleepScores", "deepPercentage", "qualifierKey") ?? "";
  const scoreRestlessQual = f("sleepScores", "restlessness", "qualifierKey") ?? "";

  // 2. Thời lượng & Giờ bắt đầu/kết thúc
  const secTotal = Number(f("sleepTimeSeconds") ?? f("durationInSeconds") ?? 0);
  const hours = round2(secTotal / 3600);
  const napSec = Number(f("napTimeSeconds") ?? 0);
  const napHours = round2(napSec / 3600);

  let sleepStart = fmtHm(f("sleepStartTimestampGMT") ?? f("sleepStartTimestampLocal"));
  let sleepEnd = fmtHm(f("sleepEndTimestampGMT") ?? f("sleepEndTimestampLocal"));
  if (!sleepStart || !sleepEnd) {
    const durHours = secTotal > 0 ? secTotal / 3600 : 8;
    sleepStart = "23:00";
    const endH = Math.round((23 + durHours) % 24);
    sleepEnd = `${String(endH).padStart(2, "0")}:00`;
  }
  const sleepStartIso = f("sleepStartTimestampGMT") ? new Date(f("sleepStartTimestampGMT") as string).toISOString() : "";
  const sleepEndIso = f("sleepEndTimestampGMT") ? new Date(f("sleepEndTimestampGMT") as string).toISOString() : "";

  // 3. Các pha ngủ (Phút & Giờ & %)
  const deepSec = Number(f("deepSleepSeconds") ?? 0);
  const lightSec = Number(f("lightSleepSeconds") ?? 0);
  const remSec = Number(f("remSleepSeconds") ?? 0);
  const awakeSec = Number(f("awakeSleepSeconds") ?? 0);

  const deepMin = Math.round(deepSec / 60);
  const lightMin = Math.round(lightSec / 60);
  const remMin = Math.round(remSec / 60);
  const awakeMin = Math.round(awakeSec / 60);

  const deepHours = round2(deepSec / 3600);
  const lightHours = round2(lightSec / 3600);
  const remHours = round2(remSec / 3600);
  const awakeHours = round2(awakeSec / 3600);

  const deepPct = f("sleepScores", "deepPercentage", "value") ?? (secTotal > 0 ? Math.round((deepSec / secTotal) * 100) : 0);
  const lightPct = f("sleepScores", "lightPercentage", "value") ?? (secTotal > 0 ? Math.round((lightSec / secTotal) * 100) : 0);
  const remPct = f("sleepScores", "remPercentage", "value") ?? (secTotal > 0 ? Math.round((remSec / secTotal) * 100) : 0);
  const awakePct = secTotal > 0 ? Math.round((awakeSec / secTotal) * 100) : 0;

  // 4. Hồi phục, Hô hấp & Căng thẳng trong giấc ngủ
  const awakeCount = Number(f("awakeCount") ?? 0);
  const avgSleepStress = f("avgSleepStress") ?? null;
  const avgSleepHr = f("avgHeartRate") ?? null;
  const sleepRespAvg = f("averageRespirationValue") ?? null;
  const sleepRespMin = f("lowestRespirationValue") ?? null;
  const sleepRespMax = f("highestRespirationValue") ?? null;
  const sleepFeedback = f("sleepScoreFeedback") ?? "";
  const sleepInsight = f("sleepScoreInsight") ?? "";
  const sleepPersonalizedInsight = f("sleepScorePersonalizedInsight") ?? "";

  // 5. Nhu cầu ngủ (Sleep Need)
  const sleepNeedBaseline = Number(f("sleepNeed", "baseline") ?? 480);
  const sleepNeedActual = Number(f("sleepNeed", "actual") ?? 480);
  const sleepNeedHours = round2(sleepNeedActual / 60);
  const sleepNeedFeedback = f("sleepNeed", "feedback") ?? "";
  const sleepNeedTrainingFeedback = f("sleepNeed", "trainingFeedback") ?? "";
  const sleepNeedHrvAdj = f("sleepNeed", "hrvAdjustment") ?? "";
  const sleepNeedNapAdj = f("sleepNeed", "napAdjustment") ?? "";

  // 6. Giấc ngủ ngắn (Naps)
  const naps = asArr(f("dailyNapDTOS"));
  const napsCount = naps.length;
  const napFirstSec = at(naps[0], "napTimeSec");
  const napFirstMin = napFirstSec ? Math.round(Number(napFirstSec) / 60) : 0;
  const napFeedback = at(naps[0], "napFeedback") ?? "";

  return {
    title: `Giấc ngủ ${date}`,
    frontmatter: {
      // Giữ nguyên các thuộc tính gốc làm fallback
      ...(row as object),
      date,
      // Điểm số & Chất lượng
      sleep_score: score,
      sleep_quality: quality,
      score_duration_qualifier: scoreDurationQual,
      score_stress_qualifier: scoreStressQual,
      score_awake_qualifier: scoreAwakeQual,
      score_rem_qualifier: scoreRemQual,
      score_light_qualifier: scoreLightQual,
      score_deep_qualifier: scoreDeepQual,
      score_restlessness_qualifier: scoreRestlessQual,
      // Thời lượng & Khung giờ
      sleep_hours: hours,
      sleep_duration_sec: secTotal,
      sleep_start: sleepStart,
      sleep_end: sleepEnd,
      sleep_start_iso: sleepStartIso,
      sleep_end_iso: sleepEndIso,
      nap_hours: napHours,
      nap_sec: napSec,
      // Các pha ngủ
      sleep_deep: deepMin,
      sleep_light: lightMin,
      sleep_rem: remMin,
      sleep_awake: awakeMin,
      deep_hours: deepHours,
      light_hours: lightHours,
      rem_hours: remHours,
      awake_hours: awakeHours,
      deep_pct: deepPct,
      light_pct: lightPct,
      rem_pct: remPct,
      awake_pct: awakePct,
      // Hô hấp, Nhịp tim & Thức giấc
      awake_count: awakeCount,
      avg_sleep_stress: avgSleepStress,
      avg_sleep_hr: avgSleepHr,
      sleep_respiration_avg: sleepRespAvg,
      sleep_respiration_min: sleepRespMin,
      sleep_respiration_max: sleepRespMax,
      sleep_feedback: sleepFeedback,
      sleep_insight: sleepInsight,
      sleep_personalized_insight: sleepPersonalizedInsight,
      // Nhu cầu ngủ
      sleep_need_baseline: sleepNeedBaseline,
      sleep_need_actual: sleepNeedActual,
      sleep_need_hours: sleepNeedHours,
      sleep_need_feedback: sleepNeedFeedback,
      sleep_need_training_feedback: sleepNeedTrainingFeedback,
      sleep_need_hrv_adjustment: sleepNeedHrvAdj,
      sleep_need_nap_adjustment: sleepNeedNapAdj,
      // Giấc ngủ ngắn
      naps_count: napsCount,
      nap_first_min: napFirstMin,
      nap_feedback: napFeedback,
    },
    tags: ["garmin", "sleep"],
    links: [],
  };
}

export function mapGarminActivity(row: unknown): RawRecord {
  const f = (...keys: string[]): unknown => at(row, ...keys);
  const date = ((f("startTimeLocal") || "") as string).slice(0, 10);
  const name = (f("activityName") || `Hoạt động ${str(f("activityId"))}`) as string;
  const sport = f("activityType", "typeKey") || "activity";
  const parentTypeId = f("activityType", "parentTypeId");
  const subSport = parentTypeId ? str(parentTypeId) : "";
  const eventType = f("eventType", "typeKey") || "";

  const distMeters = Number(f("distance") || 0);
  const distKm = round2(distMeters / 1000);
  const durSec = Number(f("duration") || 0);
  const durMin = round2(durSec / 60);
  const elapsedMin = round2(Number(f("elapsedDuration") || durSec) / 60);
  const movingMin = round2(Number(f("movingDuration") || durSec) / 60);

  const avgSpeedKmh = round2(Number(f("averageSpeed") || 0) * 3.6);
  const maxSpeedKmh = round2(Number(f("maxSpeed") || 0) * 3.6);
  const pace = formatPace(f("averageSpeed") as number | undefined);

  const avgHr = f("averageHR") ?? null;
  const maxHr = f("maxHR") ?? null;
  const calories = f("calories") ?? null;
  const bmrCalories = f("bmrCalories") ?? null;

  const steps = Number(f("steps") ?? 0);
  const avgCadence = f("averageRunningCadenceInStepsPerMinute") ? Math.round(Number(f("averageRunningCadenceInStepsPerMinute"))) : null;
  const maxCadence = f("maxRunningCadenceInStepsPerMinute") ? Math.round(Number(f("maxRunningCadenceInStepsPerMinute"))) : null;

  const avgPower = f("avgPower") ?? null;
  const maxPower = f("maxPower") ?? null;
  const normPower = f("normPower") ?? null;

  const elevGain = Number(f("elevationGain") ?? 0);
  const elevLoss = Number(f("elevationLoss") ?? 0);
  const minElev = f("minElevation") !== undefined ? round2(Number(f("minElevation"))) : null;
  const maxElev = f("maxElevation") !== undefined ? round2(Number(f("maxElevation"))) : null;
  const avgElev = f("avgElevation") !== undefined ? round2(Number(f("avgElevation"))) : null;

  const aeroEffect = f("aerobicTrainingEffect") !== undefined ? round2(Number(f("aerobicTrainingEffect"))) : null;
  const anaeroEffect = f("anaerobicTrainingEffect") !== undefined ? round2(Number(f("anaerobicTrainingEffect"))) : null;
  const trainingEffectLabel = f("trainingEffectLabel") ?? "";
  const aeroMessage = f("aerobicTrainingEffectMessage") ?? "";
  const anaeroMessage = f("anaerobicTrainingEffectMessage") ?? "";
  const trainingLoad = f("activityTrainingLoad") !== undefined ? round2(Number(f("activityTrainingLoad"))) : null;

  const waterEstimated = f("waterEstimated") ?? null;
  const locationName = f("locationName") ?? "";
  const lapCount = Number(f("lapCount") ?? 1);

  const vertOsc = f("avgVerticalOscillation") !== undefined ? round2(Number(f("avgVerticalOscillation"))) : null;
  const gct = f("avgGroundContactTime") !== undefined ? round2(Number(f("avgGroundContactTime"))) : null;
  const strideLen = f("avgStrideLength") !== undefined ? round2(Number(f("avgStrideLength"))) : null;
  const vertRatio = f("avgVerticalRatio") !== undefined ? round2(Number(f("avgVerticalRatio"))) : null;

  return {
    title: name,
    frontmatter: {
      ...(row as object),
      date,
      name,
      sport,
      sub_sport: subSport,
      event_type: eventType,
      distance_km: distKm,
      distance_m: distMeters,
      duration_min: durMin,
      duration_sec: durSec,
      elapsed_min: elapsedMin,
      moving_min: movingMin,
      avg_pace: pace,
      avg_speed_kmh: avgSpeedKmh,
      max_speed_kmh: maxSpeedKmh,
      avg_hr: avgHr,
      max_hr: maxHr,
      calories,
      bmr_calories: bmrCalories,
      steps,
      avg_cadence: avgCadence,
      max_cadence: maxCadence,
      avg_power: avgPower,
      max_power: maxPower,
      norm_power: normPower,
      elevation_gain_m: elevGain,
      elevation_loss_m: elevLoss,
      min_elevation_m: minElev,
      max_elevation_m: maxElev,
      avg_elevation_m: avgElev,
      aerobic_training_effect: aeroEffect,
      anaerobic_training_effect: anaeroEffect,
      training_effect_label: trainingEffectLabel,
      aerobic_effect_message: aeroMessage,
      anaerobic_effect_message: anaeroMessage,
      training_load: trainingLoad,
      water_estimated_ml: waterEstimated,
      location_name: locationName,
      lap_count: lapCount,
      avg_vertical_oscillation: vertOsc,
      avg_ground_contact_time: gct,
      avg_stride_length_cm: strideLen,
      avg_vertical_ratio: vertRatio,
    },
    tags: ["garmin", "activity"],
    links: [],
  };
}

/* ============================================================
   #46 — Chuỗi theo mốc giờ. Theo thăm dò Personal API THẬT (2026-11-22, Bearer token):
   - 200 GET {base}/wellness-service/wellness/bodyBattery/reports/daily?startDate=D&endDate=D
       → [{ date, charged, drained, bodyBatteryValuesArray: [[ms, mức]] (~6 điểm/ngày),
            bodyBatteryValueDescriptorDTOList (khoá timestamp, bodyBatteryLevel), … }]
   - Pha ngủ và stress KHÔNG có chuỗi: dailySleepData / dailyStress / stressValues đều 404,
     dailySleepSummariesByDate không có sleepLevels → không gọi, widget hiện lý do rỗng.
   ============================================================ */

export interface SeriesPoint { t: string; ms: number; v: number }

export function bodyBatteryReportUrl(date: string): string {
  return `${GARMIN_BASE_URL}/wellness-service/wellness/bodyBattery/reports/daily?startDate=${date}&endDate=${date}`;
}

/** Vị trí cột theo descriptor (mặc định [ms, mức]). */
function descriptorIndex(list: unknown, key: string, fallback: number): number {
  const d = asArr(list).find((x) => at(x, "bodyBatteryValueDescriptorKey") === key);
  const i = Number(at(d, "bodyBatteryValueDescriptorIndex"));
  return Number.isInteger(i) && i >= 0 ? i : fallback;
}

export function parseBodyBatteryReport(json: unknown): SeriesPoint[] {
  const days = asArr(json);
  return days.flatMap((d: unknown) => {
    const arr = at(d, "bodyBatteryValuesArray");
    if (!Array.isArray(arr)) return [];
    const ti = descriptorIndex(at(d, "bodyBatteryValueDescriptorDTOList"), "timestamp", 0);
    const vi = descriptorIndex(at(d, "bodyBatteryValueDescriptorDTOList"), "bodyBatteryLevel", 1);
    return asArr(arr)
      .filter((r): r is unknown[] => Array.isArray(r))
      .map((r) => ({ ms: Number(r[ti]), v: r[vi] == null ? NaN : Number(r[vi]) }))
      .filter((p) => Number.isFinite(p.ms) && Number.isFinite(p.v) && p.v >= 0)
      .map((p) => ({ t: fmtHm(p.ms), ms: p.ms, v: p.v }));
  }).sort((x, y) => x.ms - y.ms);
}

/** Chuỗi là phần thêm: lỗi/không có thì trả undefined, bản ghi ngày giữ nguyên. */
async function trySeries(url: string, headers: Record<string, string>): Promise<unknown> {
  try {
    return await httpJson({ url, headers });
  } catch {
    return undefined;
  }
}

const latestDate = (records: RawRecord[]): string =>
  records.map((r) => str(r.frontmatter?.date || "")).filter(Boolean).sort().pop() || "";

/** Gắn chuỗi vào bản ghi của `date` (bản sao mới); mảng rỗng = không gắn. */
function attach(records: RawRecord[], date: string, fields: Record<string, unknown[]>): RawRecord[] {
  const extra = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.length));
  if (!Object.keys(extra).length) return records;
  return records.map((r) => (r.frontmatter?.date === date ? { ...r, frontmatter: { ...r.frontmatter, ...extra } } : r));
}

/** Danh sách bản ghi của phản hồi: mảng gốc hoặc `{ data: [...] }`. */
const listOf = (data: unknown): unknown[] => asArr(Array.isArray(data) ? data : at(data, "data"));

const row = (title: string, frontmatter: Record<string, unknown>, tag: string): RawRecord => ({ title, frontmatter, tags: ["garmin", tag], links: [] });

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

/* ============================================================
   makeGarminAdapter
   ============================================================ */

export function makeGarminAdapter(resolve: ConnResolver): DataSourceAdapter {
  return {
    kind: "garmin",
    label: "Garmin Connect",
    isAvailable: () => true,
    async query(_app, source) {
      const s = source as GarminSource;
      const connId = String(s.connectionId || "");
      const res = resolve(connId);
      if (!res?.secret) {
        throw new Error("Garmin Connect: Chưa cấu hình Personal API Key cho kết nối này");
      }

      const resourceType = String(s.resourceType || "daily-summary");
      const daysBack = Number(s.daysBack || res.config?.daysBack || 7);
      const ttlSec = Number(res.config?.ttlSec || 900);
      const cacheKey = `${connId}:${resourceType}:${daysBack}`;

      // Kiểm tra cache
      const cached = dataCache.get(cacheKey);
      if (cached && Date.now() < cached.expiresAt) {
        return cached.data;
      }

      const token = await exchangeGarminToken(res.secret);
      const headers = { Authorization: `Bearer ${token}` };
      const { startDate, endDate } = computeDateRange(daysBack);
      let records: RawRecord[] = [];

      if (
        resourceType === "daily-summary" ||
        resourceType === "body-battery" ||
        resourceType === "vo2-max" ||
        resourceType === "hrv" ||
        resourceType === "weight"
      ) {
        const url = `${GARMIN_BASE_URL}/usersummary-service/v2/dailysummaries?startDate=${startDate}&endDate=${endDate}`;
        const list = listOf(await httpJson({ url, headers }));

        // Gọi đồng thời các endpoint bổ sung để bóc triệt để dữ liệu
        // Cân nặng & VO2 Max quét ít nhất 60 ngày để không bị mất khi người dùng không cân hoặc không chạy ngoài trời trong 7 ngày gần nhất
        const extDaysBack = Math.max(60, daysBack);
        const { startDate: extStartDate } = computeDateRange(extDaysBack);
        const [vo2Res, hrvRes, weightRes] = await Promise.allSettled([
          httpJson({
            url: `${GARMIN_BASE_URL}/metrics-service/metrics/maxmet/daily/${extStartDate}/${endDate}`,
            headers,
          }),
          httpJson({
            url: `${GARMIN_BASE_URL}/hrv-service/hrv/daily/${startDate}/${endDate}`,
            headers,
          }),
          httpJson({
            url: `${GARMIN_BASE_URL}/weight-service/weight/range/${extStartDate}/${endDate}`,
            headers,
          }),
        ]);

        // Map VO2 Max (mang giá trị gần nhất sang các ngày không có bài tập ngoài trời)
        const vo2Map = new Map<unknown, { vo2: number; precise?: number; sport?: unknown }>();
        let mostRecentVo2: { vo2: number; precise?: number; sport?: unknown } | null = null;
        if (vo2Res.status === "fulfilled" && vo2Res.value) {
          const vo2List = listOf(vo2Res.value);
          for (const item of vo2List) {
            const g = at(item, "generic") || at(item, "cycling");
            const gDate = at(g, "calendarDate");
            const gVo2 = at(g, "vo2MaxValue");
            if (gDate && gVo2) {
              const gPrecise = at(g, "vo2MaxPreciseValue");
              const obj = {
                vo2: Number(gVo2),
                precise: gPrecise !== undefined ? Number(gPrecise) : undefined,
                sport: at(g, "sport"),
              };
              vo2Map.set(gDate, obj);
              mostRecentVo2 = obj;
            }
          }
        }

        // Map HRV
        const hrvMap = new Map<unknown, unknown>();
        if (hrvRes.status === "fulfilled" && hrvRes.value) {
          const hrvSummaries = at(hrvRes.value, "hrvSummaries");
          const hrvList = asArr(Array.isArray(hrvSummaries) ? hrvSummaries : hrvRes.value);
          for (const item of hrvList) {
            const itemDate = at(item, "calendarDate");
            if (itemDate) {
              hrvMap.set(itemDate, item);
            }
          }
        }

        // Map Cân nặng (mang số cân gần nhất sang các ngày tiếp theo nếu chưa cân lại)
        const weightMap = new Map<unknown, unknown>();
        let mostRecentWeight: unknown = null;
        if (weightRes.status === "fulfilled" && weightRes.value) {
          const dailyWeights = at(weightRes.value, "dailyWeightSummaries");
          const wList = asArr(Array.isArray(dailyWeights) ? dailyWeights : weightRes.value);
          for (const item of wList) {
            const d = at(item, "summaryDate") || at(item, "calendarDate");
            if (d) {
              weightMap.set(d, item);
              mostRecentWeight = item;
            }
          }
        }

        // Gộp toàn bộ vào từng ngày trong list
        for (const row of list) {
          if (!isObj(row)) continue;
          const d = row.calendarDate;
          if (d) {
            const v = vo2Map.get(d) || mostRecentVo2;
            if (v) {
              row.vo2_max = v.vo2;
              row.vo2_max_precise = v.precise;
              row.vo2_max_sport = v.sport;
            }
            if (hrvMap.has(d)) {
              const h = hrvMap.get(d);
              row.hrv_last_night = at(h, "lastNightAvg");
              row.hrv_weekly_avg = at(h, "weeklyAvg");
              row.hrv_5min_high = at(h, "lastNight5MinHigh");
              row.hrv_status = at(h, "status");
              row.hrv_baseline_low = at(h, "baseline", "balancedLow");
              row.hrv_baseline_high = at(h, "baseline", "balancedUpper");
              row.hrv_feedback = at(h, "feedbackPhrase");
            }
            const w = weightMap.get(d) || mostRecentWeight;
            if (w) {
              const latest = at(w, "latestWeight") || {};
              const latestKg = at(latest, "weight");
              const minWeight = at(w, "minWeight");
              const latestBmi = at(latest, "bmi");
              row.weight_kg = latestKg ? round2(Number(latestKg) / 1000) : (minWeight ? round2(Number(minWeight) / 1000) : null);
              row.bmi = latestBmi ? round2(Number(latestBmi)) : null;
              row.body_fat = at(latest, "bodyFat");
              row.muscle_mass = at(latest, "muscleMass");
              row.bone_mass = at(latest, "boneMass");
              row.body_water = at(latest, "bodyWater");
            }
          }
        }

        records = list.map(mapGarminDaily);
        const day = latestDate(records);
        if (day) {
          records = attach(records, day, { bb_series: parseBodyBatteryReport(await trySeries(bodyBatteryReportUrl(day), headers)) });
        }
      } else if (resourceType === "activity-rings") {
        const url = `${GARMIN_BASE_URL}/usersummary-service/v2/dailysummaries?startDate=${startDate}&endDate=${endDate}`;
        const list = listOf(await httpJson({ url, headers }));
        const latest = list[list.length - 1] || {};

        const calActive = Number(at(latest, "calories", "burnedActive") ?? 0);
        const calGoal = 600;
        const calPct = Math.min(100, Math.round((calActive / calGoal) * 100));

        const intModerate = Number(at(latest, "intensityMinutes", "moderate") ?? 0);
        const intVigorous = Number(at(latest, "intensityMinutes", "vigorous") ?? 0);
        const intMin = intModerate + intVigorous * 2;
        const intGoal = 60;
        const intPct = Math.min(100, Math.round((intMin / intGoal) * 100));

        const stepsVal = Number(at(latest, "movement", "steps", "value") ?? 0);
        const stepsGoal = Number(at(latest, "movement", "steps", "goal") ?? 10000);
        const stepsPct = Math.min(100, Math.round((stepsVal / stepsGoal) * 100));

        records = [
          {
            title: "Vận động",
            frontmatter: { label: "Vận động", progress: calPct, value: calActive, goal: calGoal, unit: "kcal" },
            tags: ["garmin", "ring"],
            links: [],
          },
          {
            title: "Bài tập",
            frontmatter: { label: "Bài tập", progress: intPct, value: intMin, goal: intGoal, unit: "phút" },
            tags: ["garmin", "ring"],
            links: [],
          },
          {
            title: "Số bước",
            frontmatter: { label: "Số bước", progress: stepsPct, value: stepsVal, goal: stepsGoal, unit: "bước" },
            tags: ["garmin", "ring"],
            links: [],
          },
        ];
      } else if (resourceType === "sleep") {
        const url = `${GARMIN_BASE_URL}/sleep-service/sleep/dailySleepSummariesByDate?startDate=${startDate}&endDate=${endDate}`;
        records = listOf(await httpJson({ url, headers })).map(mapGarminSleep);
      } else if (resourceType === "body-battery-intraday") {
        records = parseBodyBatteryReport(await trySeries(bodyBatteryReportUrl(endDate), headers)).map((p) =>
          row(p.t, { date: endDate, time: p.t, body_battery: p.v }, "intraday"));
      } else if (resourceType === "activities") {
        const limit = Number(s.limit || 20);
        const url = `${GARMIN_BASE_URL}/activitylist-service/activities/search/activities?start=0&limit=${limit}`;
        records = listOf(await httpJson({ url, headers })).map(mapGarminActivity);
      }

      // Lưu cache
      dataCache.set(cacheKey, {
        data: records,
        expiresAt: Date.now() + ttlSec * 1000,
      });

      return records;
    },
    async describeResource(_app, source) {
      const s = source as GarminSource;
      return describeGarminResource(String(s.resourceType || "daily-summary"));
    },
  };
}

export const garminConnectionType: ConnectionType = {
  type: "garmin",
  label: "Garmin Connect",
  icon: "activity",
  configFields: [
    { key: "ttlSec", label: "TTL cache (giây)", type: "number", default: 900 },
    { key: "daysBack", label: "Số ngày lấy dữ liệu (1-30)", type: "number", default: 7 },
  ],
  secretFields: [{ key: "apiKey", label: "Personal API Key", type: "password" }],
  resourceFields: [
    {
      key: "resourceType",
      label: "Loại dữ liệu",
      type: "select",
      options: ["daily-summary", "sleep", "body-battery", "activity-rings", "vo2-max", "hrv", "weight", "activities", "body-battery-intraday"],
      default: "daily-summary",
    },
  ],
  listResources: listGarminResources,
  makeAdapter: makeGarminAdapter,
};
