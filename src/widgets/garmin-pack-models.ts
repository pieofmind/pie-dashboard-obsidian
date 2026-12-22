import type { CollectionItem } from "../data/source-types";
import { h } from "./life-kit";
import type { SeriesPoint } from "../data/garmin";
import { str as toText } from "../data/json-read";
import { SAMPLE_BODY_BATTERY, SAMPLE_HYPNOGRAM, SAMPLE_READINESS, SAMPLE_TRAINING_STATUS, SAMPLE_CALORIES_SPLIT, SAMPLE_STEPS_FLOW, SAMPLE_STRESS, SAMPLE_FITNESS_AGE, SAMPLE_VO2_MAX, SAMPLE_INTENSITY, SAMPLE_FLOORS, SAMPLE_HRV } from "./garmin-pack-types";
import type { BodyBatteryModel, HypnogramModel, ReadinessModel, TrainingStatusModel, CaloriesSplitModel, StepsFlowModel, StressModel, FitnessAgeModel, Vo2MaxModel, IntensityMinutesModel, FloorsModel, HrvModel } from "./garmin-pack-types";
import { vt, weekdayShort, unitH, unitM } from "../i18n";

/** Tìm item mới nhất hoặc khớp ngày hôm nay */
function findLatestItem(items: CollectionItem[], today?: string): CollectionItem | undefined {
  if (!items || items.length === 0) return undefined;
  if (today) {
    const match = items.find((it) => it.properties.date === today);
    if (match) return match;
  }
  // Sắp xếp theo ngày giảm dần hoặc lấy phần tử cuối
  const sorted = [...items].sort((a, b) => {
    const da = toText(a.properties.date || "");
    const db = toText(b.properties.date || "");
    return db.localeCompare(da);
  });
  return sorted[0];
}

export const WEEKDAY = [6, 0, 1, 2, 3, 4, 5].map(weekdayShort);
const dateOf = (it: CollectionItem): string => toText(it.properties.date || "");
const parseYmd = (ymd: string): Date => new Date(`${ymd}T00:00:00`);
const toYmd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const weekdayOf = (ymd: string): string => WEEKDAY[parseYmd(ymd).getDay()];

/** Item có số ở `key`, sắp theo ngày cũ → mới. */
function series(items: CollectionItem[], key: string): { date: string; v: number }[] {
  return items
    .filter((it) => dateOf(it) && it.properties[key] != null && Number.isFinite(Number(it.properties[key])))
    .map((it) => ({ date: dateOf(it), v: Number(it.properties[key]) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 7 ngày T2..CN của tuần chứa `anchor` (Garmin tính tuần từ thứ Hai). */
function weekDates(anchor: string): string[] {
  const d = parseYmd(anchor);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return toYmd(x);
  });
}

/** Mảng chuỗi adapter gắn vào bản ghi ngày (#46); thiếu/rỗng = null (không vẽ số mẫu). */
function seriesOf<T>(v: unknown): T[] | null {
  return Array.isArray(v) && v.length ? (v as T[]) : null;
}

export const NO_BB_SERIES = vt("Garmin chưa trả chuỗi Body Battery theo giờ cho ngày này — số trên là tổng theo ngày");
export const NO_SLEEP_SERIES = vt("Garmin Personal API không có chuỗi pha ngủ theo giờ — chỉ có tổng từng pha theo ngày (bên dưới)");
export const NO_STRESS_SERIES = vt("Garmin Personal API không có chuỗi stress theo giờ — chỉ có tổng thời lượng từng mức theo ngày (bên dưới)");
export const noSeries = (parent: HTMLElement, height: number, text: string): void => {
  h(parent, "div", `height:${height}px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--pd-muted);text-align:center`, text, "pd-chart-empty");
};

/** Thanh tỷ lệ 100% từ tổng phút thật theo ngày; đoạn 0 bị bỏ. false = toàn 0 (để caller giữ lý do rỗng). */
export function propBar(parent: HTMLElement, caption: string, segs: { tone: string; min: number }[]): boolean {
  const live = segs.filter((s) => s.min > 0);
  const total = live.reduce((a, s) => a + s.min, 0);
  if (!total) return false;
  const wrap = h(parent, "div", "margin:10px 0 4px");
  h(wrap, "div", "font-size:11px;color:var(--pd-muted);margin-bottom:6px", caption);
  const bar = h(wrap, "div", "display:flex;gap:2px;height:22px;border-radius:11px;overflow:hidden", undefined, "pdw-lp-propbar");
  live.forEach((s) => h(bar, "div", `width:${Math.round((s.min / total) * 10000) / 100}%;background:${s.tone}`, undefined, "pdw-lp-propbar-seg"));
  return true;
}

/** ms → x tuyến tính trong [lo, hi] của chuỗi. */
export function xScale(lo: number, hi: number, width: number): (ms: number) => number {
  const span = Math.max(1, hi - lo);
  return (ms) => Math.round(((ms - lo) / span) * width * 10) / 10;
}

export function bodyBatteryModel(items: CollectionItem[], today?: string): BodyBatteryModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_BODY_BATTERY;
  const p = item.properties;

  const current = Number(p.body_battery ?? p.bb_latest ?? SAMPLE_BODY_BATTERY.current);
  const charged = Number(p.bb_charged ?? SAMPLE_BODY_BATTERY.charged);
  const drained = Number(p.bb_drained ?? SAMPLE_BODY_BATTERY.drained);
  const peak = Number(p.bb_max ?? SAMPLE_BODY_BATTERY.peak);
  const stress = Number(p.stress ?? p.stress_avg ?? SAMPLE_BODY_BATTERY.stress);

  return {
    current,
    charged,
    drained,
    peak,
    stress,
    events: [],
    curve: seriesOf<SeriesPoint>(p.bb_series),
  };
}

export function hypnogramModel(items: CollectionItem[], today?: string): HypnogramModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_HYPNOGRAM;
  const p = item.properties;

  const score = Number(p.sleep_score ?? SAMPLE_HYPNOGRAM.score);
  const qualRaw = toText(p.sleep_quality || "").toUpperCase();
  let qualifier = vt("Tốt");
  let qualifierTone = "var(--pd-ok)";
  if (qualRaw === "POOR" || score < 60) {
    qualifier = vt("Kém (Poor)");
    qualifierTone = "var(--pd-bad)";
  } else if (qualRaw === "FAIR" || score < 75) {
    qualifier = vt("Khá (Fair)");
    qualifierTone = "var(--pd-warn)";
  }

  const hours = Number(p.sleep_hours ?? 4.4);
  const totalMin = Math.round(hours * 60);
  const hPart = Math.floor(totalMin / 60);
  const mPart = totalMin % 60;
  const durationStr = `${hPart}${unitH()} ${mPart}${unitM()}`;

  const start = toText(p.sleep_start || "");
  const end = toText(p.sleep_end || "");
  const timeRange = start && end ? `${start} → ${end}` : "";

  const awakeMin = Number(p.sleep_awake ?? 3);
  const remMin = Number(p.sleep_rem ?? 47);
  const lightMin = Number(p.sleep_light ?? 159);
  const deepMin = Number(p.sleep_deep ?? 59);

  const awakePct = Number(p.awake_pct ?? 1);
  const remPct = Number(p.rem_pct ?? 18);
  const lightPct = Number(p.light_pct ?? 60);
  const deepPct = Number(p.deep_pct ?? 22);

  return {
    score,
    qualifier,
    qualifierTone,
    durationStr,
    timeRange,
    stages: {
      awake: { minutes: awakeMin, pct: awakePct },
      rem: { minutes: remMin, pct: remPct },
      light: { minutes: lightMin, pct: lightPct },
      deep: { minutes: deepMin, pct: deepPct },
    },
    levels: null,
  };
}

export function readinessModel(items: CollectionItem[], today?: string): ReadinessModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_READINESS;
  const p = item.properties;

  const score = Number(p.readiness ?? p.training_readiness ?? SAMPLE_READINESS.score);
  let status = vt("Tốt");
  if (score < 40) status = vt("Thấp");
  else if (score < 65) status = vt("Trung bình");
  else if (score >= 85) status = vt("Sẵn sàng cao");

  const sleepScore = p.sleep_score ? toText(p.sleep_score) : "57";
  const hrvVal = p.hrv_last_night ? `${toText(p.hrv_last_night)}ms` : "70ms";

  return {
    score,
    status,
    advice: score < 50 ? vt("Được cải thiện bằng cách chợp mắt") : vt("Cơ thể đã hồi phục tốt, sẵn sàng cho bài tập nặng"),
    factors: [
      { label: vt("Giấc ngủ"), status: Number(sleepScore) < 60 ? vt("Thấp") : vt("Tốt"), tagClass: Number(sleepScore) < 60 ? "low" : "good", value: sleepScore },
      { label: vt("Trạng thái HRV"), status: vt("Cân bằng"), tagClass: "good", value: hrvVal },
      { label: vt("Giấc ngủ gần đây"), status: vt("Khá"), tagClass: "med" },
      { label: vt("Nhu cầu hồi phục"), status: vt("Trung bình"), tagClass: "med" },
      { label: vt("Tải luyện tập"), status: vt("Rất cao"), tagClass: "high", value: "90.2" },
      { label: vt("Căng thẳng gần đây"), status: vt("Trung bình"), tagClass: "med" },
    ],
  };
}

export function trainingStatusModel(items: CollectionItem[], today?: string): TrainingStatusModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_TRAINING_STATUS;
  const p = item.properties;

  const vo2Max = Number(p.vo2_max ?? SAMPLE_TRAINING_STATUS.vo2Max);
  const hrvWeekly = Number(p.hrv_weekly_avg ?? SAMPLE_TRAINING_STATUS.hrvWeekly);

  return {
    status: SAMPLE_TRAINING_STATUS.status,
    statusDesc: SAMPLE_TRAINING_STATUS.statusDesc,
    pointerPercent: SAMPLE_TRAINING_STATUS.pointerPercent,
    vo2Max,
    vo2MaxBadge: vo2Max >= 45 ? vt("Tốt") : vt("Trung bình"),
    load: SAMPLE_TRAINING_STATUS.load,
    loadBadge: SAMPLE_TRAINING_STATUS.loadBadge,
    hrvWeekly,
    hrvWeeklyBadge: vt("Cân bằng"),
  };
}

export function caloriesSplitModel(items: CollectionItem[], today?: string): CaloriesSplitModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_CALORIES_SPLIT;
  const p = item.properties;

  const total = Number(p.calories ?? p.calories_total ?? SAMPLE_CALORIES_SPLIT.total);
  const active = Number(p.calories_active ?? SAMPLE_CALORIES_SPLIT.active);
  const resting = Number(p.calories_resting ?? (total > active ? total - active : SAMPLE_CALORIES_SPLIT.resting));
  const goal = Number(p.calories_goal ?? SAMPLE_CALORIES_SPLIT.goal);
  const sum = active + resting;
  const activePct = sum > 0 ? Math.round((active / sum) * 100) : 21;
  const restingPct = 100 - activePct;
  const goalPct = goal > 0 ? Math.round((total / goal) * 100) : 100;

  return { total, active, resting, goal, activePct, restingPct, goalPct };
}

export function stepsFlowModel(items: CollectionItem[], today?: string): StepsFlowModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_STEPS_FLOW;
  const p = item.properties;

  const total = Number(p.steps ?? SAMPLE_STEPS_FLOW.total);
  const goal = Number(p.step_goal ?? SAMPLE_STEPS_FLOW.goal);
  const distKm = Number(p.distance_km ?? SAMPLE_STEPS_FLOW.distKm);

  return {
    total,
    goal,
    distKm,
    currentStreak: SAMPLE_STEPS_FLOW.currentStreak,
    recordStreak: SAMPLE_STEPS_FLOW.recordStreak,
    streakWeek: SAMPLE_STEPS_FLOW.streakWeek,
  };
}

export function stressModel(items: CollectionItem[], today?: string): StressModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_STRESS;
  const p = item.properties;

  const avg = Number(p.stress ?? p.stress_avg ?? SAMPLE_STRESS.avg);
  const restMin = Number(p.stress_rest_min ?? 612);
  const lowMin = Number(p.stress_low_min ?? 225);
  const medMin = Number(p.stress_med_min ?? 80);
  const highMin = Number(p.stress_high_min ?? 25);

  const fmtMin = (m: number) => {
    const h = Math.floor(m / 60);
    const min = m % 60;
    return h > 0 ? `${h}${unitH()} ${min}${unitM()}` : `${min}${unitM()}`;
  };

  let qualifier = vt("Thư thái / Nghỉ ngơi");
  if (avg > 50) qualifier = vt("Căng thẳng cao");
  else if (avg > 35) qualifier = vt("Căng thẳng vừa");

  return {
    avg,
    qualifier,
    restTime: fmtMin(restMin),
    lowTime: fmtMin(lowMin),
    medTime: fmtMin(medMin),
    highTime: fmtMin(highMin),
    zoneMin: [restMin, lowMin, medMin, highMin],
    bars: null,
  };
}

export function fitnessAgeModel(items: CollectionItem[], today?: string): FitnessAgeModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_FITNESS_AGE;
  const p = item.properties;

  const bmi = Number(p.bmi ?? SAMPLE_FITNESS_AGE.bmi);
  const bodyFat = Number(p.body_fat ?? SAMPLE_FITNESS_AGE.bodyFat);
  const intensityMin = Number(p.intensity_minutes ?? SAMPLE_FITNESS_AGE.intensityMin);

  return {
    fitnessAge: SAMPLE_FITNESS_AGE.fitnessAge,
    actualAge: SAMPLE_FITNESS_AGE.actualAge,
    targetAge: SAMPLE_FITNESS_AGE.targetAge,
    bmi,
    bodyFat,
    intensityMin,
  };
}

export function vo2MaxModel(items: CollectionItem[], today?: string): Vo2MaxModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_VO2_MAX;
  const p = item.properties;

  const val = Number(p.vo2_max ?? SAMPLE_VO2_MAX.value);
  const precise = Number(p.vo2_max_precise ?? val);
  const rawSport = toText(p.vo2_max_sport).toUpperCase();
  const sport = rawSport.includes("CYCL") ? vt("Đạp xe") : vt("Chạy bộ");

  let statusLabel = vt("Tốt");
  let statusTone = "var(--pd-ok)";
  let fitnessAgeDesc = vt("Top 20% cùng lứa tuổi · Thể lực cao");
  let tierIndex = 3;
  let tierName = vt("TỐT");
  if (val < 35) {
    statusLabel = vt("Kém");
    statusTone = "var(--pd-bad)";
    fitnessAgeDesc = vt("Dưới trung bình cùng lứa tuổi");
    tierIndex = 1;
    tierName = vt("KÉM");
  } else if (val < 42) {
    statusLabel = vt("Khá");
    statusTone = "var(--pd-warn)";
    fitnessAgeDesc = vt("Mức trung bình cùng lứa tuổi");
    tierIndex = 2;
    tierName = vt("KHÁ");
  } else if (val < 47) {
    statusLabel = vt("Tốt");
    statusTone = "var(--pd-ok)";
    fitnessAgeDesc = vt("Top 20% cùng lứa tuổi · Thể lực cao");
    tierIndex = 3;
    tierName = vt("TỐT");
  } else if (val < 52) {
    statusLabel = vt("Tuyệt vời");
    statusTone = "var(--pd-ok)";
    fitnessAgeDesc = vt("Top 10% cùng lứa tuổi · Rất cao");
    tierIndex = 4;
    tierName = vt("TUYỆT VỜI");
  } else {
    statusLabel = vt("Xuất sắc");
    statusTone = "var(--pd-over)";
    fitnessAgeDesc = vt("Top 5% vận động viên đỉnh cao");
    tierIndex = 5;
    tierName = vt("XUẤT SẮC");
  }

  const tierRange = ([[30, 35], [35, 42], [42, 47], [47, 52], [52, 60]] as [number, number][])[tierIndex - 1];
  const history = series(items, "vo2_max").map((x) => x.v);
  return { value: val, precise, sport, statusLabel, statusTone, fitnessAgeDesc, tierIndex, tierName, history, tierRange };
}

export function intensityMinutesModel(items: CollectionItem[], today?: string): IntensityMinutesModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_INTENSITY;
  const p = item.properties;

  // Garmin trả phút cường độ THEO NGÀY; mục tiêu là theo tuần → cộng dồn T2..ngày mới nhất.
  const anchor = dateOf(item) || today || "";
  const inWeek = new Set(weekDates(anchor).filter((d) => d <= anchor));
  const byDay = new Map(items.filter((it) => inWeek.has(dateOf(it))).map((it) => [dateOf(it), it.properties]));
  const sum = (pick: (q: Record<string, unknown>) => unknown): number =>
    [...byDay.values()].reduce((a, q) => a + (Number(pick(q)) || 0), 0);
  const daily = weekDates(anchor).map((d) => (inWeek.has(d) ? Number(byDay.get(d)?.intensity_minutes) || 0 : null));
  const totalMinutes = sum((q) => q.intensity_minutes);
  const goalMinutes = Number(p.intensity_goal ?? SAMPLE_INTENSITY.goalMinutes);
  const moderateMinutes = sum((q) => q.intensity_moderate ?? q.moderate_intensity_minutes);
  const vigorousMinutes = sum((q) => q.intensity_vigorous ?? q.vigorous_intensity_minutes);
  const todayMinutes = Number(p.intensity_minutes) || 0;
  const pct = Math.round((totalMinutes / (goalMinutes || 1)) * 100);

  return {
    totalMinutes,
    goalMinutes,
    moderateMinutes,
    vigorousMinutes,
    todayMinutes,
    pct,
    streakDays: 4,
    daily,
  };
}

export function floorsModel(items: CollectionItem[], today?: string): FloorsModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_FLOORS;
  const p = item.properties;

  const floors = Number(p.floors ?? SAMPLE_FLOORS.floors);
  const goal = Number(p.floors_goal ?? SAMPLE_FLOORS.goal);
  const floorsDescended = Number(p.floors_descended ?? SAMPLE_FLOORS.floorsDescended);
  const metersAscended = Number(p.floors_ascended_m ?? Math.round(floors * 3));
  const pct = Math.round((floors / (goal || 1)) * 100);

  const last7 = series(items, "floors").slice(-7);
  const daily = last7.map((x) => x.v);
  const days = last7.map((x) => weekdayOf(x.date));
  const streak = daily.map((v) => v >= goal);

  return {
    floors,
    goal,
    floorsDescended,
    metersAscended,
    streak,
    pct,
    daily,
    days,
  };
}

/** Khử triệt để các mã enum kỹ thuật của Garmin (như HRV_BALANCED_2) thành câu nhận định khoa học thể thao. */
export function formatHrvFeedback(
  rawFeedback: string,
  status: string,
  lastNight: number,
  baselineLow: number,
  baselineHigh: number
): string {
  const code = (rawFeedback || "").trim().toUpperCase();

  if (code.includes("UNBALANCED_HIGH") || (code.includes("HIGH") && lastNight > baselineHigh)) {
    return vt("HRV cao hơn dải chuẩn thông thường, cơ thể đang phục hồi tích cực sau các phiên vận động.");
  }
  if (code.includes("UNBALANCED") || (code.includes("LOW") && lastNight < baselineLow)) {
    return vt("HRV thấp hơn dải chuẩn sinh học, cơ thể có dấu hiệu tích tụ mệt mỏi, nên ưu tiên nghỉ ngơi.");
  }
  if (code.includes("POOR") || code.includes("KEM")) {
    return vt("HRV duy trì ở mức kém trong nhiều ngày, nguy cơ quá tải luyện tập, hãy giảm cường độ.");
  }
  if (code.includes("BALANCED") || code.includes("CAN_BANG")) { // i18n-ignore: mã trạng thái Garmin
    return vt("HRV đêm qua nằm trong dải chuẩn cá nhân, hệ thần kinh tự chủ đang phục hồi lý tưởng.");
  }
  if (!code || code === "NONE" || code.includes("NO_DATA")) {
    return vt("Đang ghi nhận thêm dữ liệu giấc ngủ để hoàn thiện dải chuẩn cá nhân.");
  }
  if (!code.startsWith("HRV_") && !code.includes("_") && rawFeedback.length > 10) {
    return rawFeedback;
  }
  if (lastNight >= baselineLow && lastNight <= baselineHigh) {
    return vt("HRV đêm qua nằm trong dải cân bằng, trạng thái phục hồi thể chất đạt mức tốt.");
  } else if (lastNight < baselineLow) {
    return vt("HRV thấp hơn cận dưới chuẩn ({lastNight} < {baselineLow} ms), cần ngủ đủ và giãn cơ phục hồi.", { lastNight, baselineLow });
  } else {
    return vt("HRV cao hơn cận trên chuẩn ({lastNight} > {baselineHigh} ms), cơ thể đáp ứng phục hồi mạnh mẽ.", { lastNight, baselineHigh });
  }
}

export function hrvModel(items: CollectionItem[], today?: string): HrvModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_HRV;
  const p = item.properties;

  const lastNight = Number(p.hrv_last_night ?? SAMPLE_HRV.lastNight);
  const weeklyAvg = Number(p.hrv_weekly_avg ?? SAMPLE_HRV.weeklyAvg);
  const rawStatus = toText(p.hrv_status ?? "BALANCED").toUpperCase();

  let status = vt("Cân bằng");
  let statusTone = "var(--pd-ok)";
  if (rawStatus.includes("UNBALANCED") || rawStatus.includes("KHONG")) { // i18n-ignore: mã trạng thái Garmin
    status = vt("Không cân bằng");
    statusTone = "var(--pd-warn)";
  } else if (rawStatus.includes("LOW") || rawStatus.includes("POOR") || rawStatus.includes("THAP")) {
    status = vt("Thấp");
    statusTone = "var(--pd-bad)";
  }

  const baselineLow = Number(p.hrv_baseline_low ?? 38);
  const baselineHigh = Number(p.hrv_baseline_high ?? 52);
  const rawFeedback = toText(p.hrv_feedback || "");
  const feedback = formatHrvFeedback(rawFeedback, status, lastNight, baselineLow, baselineHigh);
  const hrv7 = series(items, "hrv_last_night").slice(-7);

  return {
    lastNight,
    weeklyAvg,
    status,
    statusTone,
    baselineLow,
    baselineHigh,
    feedback,
    nights: hrv7.map((x) => x.v),
    days: hrv7.map((x) => weekdayOf(x.date)),
  };
}
