import type { RawRecord } from "./source-types";
import { asArr, at, str } from "./json-read";
import { vt } from "../i18n";

/* ============================================================
   Helper định dạng và tính toán số liệu
   ============================================================ */

export function round2(v: number): number {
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

export function fmtHm(val: unknown): string {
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
    title: date || vt("Chỉ số ngày"),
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
    title: vt("Giấc ngủ {date}", { date }),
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
  const name = (f("activityName") || vt("Hoạt động {v0}", { v0: str(f("activityId")) })) as string;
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
