import { formatEn } from "../data/format-number";
import type { WidgetCtx, WidgetDef, WidgetField } from "../registry";
import type { CollectionItem } from "../data/source-types";
import { h, icon, lifeCard, mono, chip, num, str } from "./life-kit";
import { bindItems, sourceFields } from "./life-tracker-pack";
import { garminCap, garminConfig, garminItems } from "../data/garmin-data-spec";
import type { SeriesPoint } from "../data/garmin";
import { str as toText } from "../data/json-read";

/* ============================================================
   Garmin Pack — 4 Widget chuyên sâu phong cách Garmin Connect
   Thiết kế chuẩn hóa theo Design Tokens của Pie Dashboard.
   
   1. garmin-body-battery: 24h timeline Body Battery (chuỗi thật khi gắn) + Stress bars + Event pins (chỉ ở hình mẫu)
   2. garmin-hypnogram: Biểu đồ bậc thang giấc ngủ 4 tầng (Thức, REM, Nông, Sâu)
   3. garmin-readiness: Sẵn sàng luyện tập (Vòng tròn điểm số + 6 yếu tố)
   4. garmin-training-status: Trạng thái tập luyện (Thanh 4 tuần đa phân đoạn + 3 chỉ số)
   ============================================================ */

/* ------------------------------------------------------------
   1. Models thuần (Pure models, độc lập với DOM để test TDD)
   ------------------------------------------------------------ */

export interface BodyBatteryEvent {
  time: string;
  label: string;
  diff: string;
  tone: string;
}

export interface BodyBatteryModel {
  current: number;
  charged: number;
  drained: number;
  peak: number;
  stress: number;
  events: BodyBatteryEvent[];
  /** #46 — chuỗi trong ngày từ adapter. undefined = hình mẫu (chưa gắn), null = đã gắn nhưng không có chuỗi. */
  curve?: SeriesPoint[] | null;
}

export const SAMPLE_BODY_BATTERY: BodyBatteryModel = {
  current: 21,
  charged: 80,
  drained: 71,
  peak: 69,
  stress: 31,
  events: [
    { time: "00:32", label: "Giấc ngủ", diff: "+44", tone: "var(--pd-t1)" },
    { time: "07:49", label: "Chạy bộ", diff: "-14", tone: "var(--pd-t3)" },
    { time: "14:04", label: "Chợp mắt", diff: "+13", tone: "var(--pd-t2)" },
    { time: "18:18", label: "Căng thẳng", diff: "-8", tone: "var(--pd-t4)" },
  ],
};

export interface HypnogramStage {
  minutes: number;
  pct: number;
}

export interface HypnogramModel {
  score: number;
  qualifier: string;
  qualifierTone: string;
  durationStr: string;
  timeRange: string;
  stages: {
    awake: HypnogramStage;
    rem: HypnogramStage;
    light: HypnogramStage;
    deep: HypnogramStage;
  };
  /** #46 — undefined = hình mẫu; null = đã gắn: Personal API không có chuỗi pha ngủ theo giờ. */
  levels?: null;
}

export const SAMPLE_HYPNOGRAM: HypnogramModel = {
  score: 57,
  qualifier: "Kém (Poor)",
  qualifierTone: "var(--pd-bad)",
  durationStr: "4g 24p",
  timeRange: "00:32 → 05:00",
  stages: {
    awake: { minutes: 3, pct: 1 },
    rem: { minutes: 47, pct: 18 },
    light: { minutes: 159, pct: 60 },
    deep: { minutes: 59, pct: 22 },
  },
};

export interface ReadinessFactor {
  label: string;
  status: string;
  tagClass: "low" | "med" | "good" | "high";
  value?: string;
}

export interface ReadinessModel {
  score: number;
  status: string;
  advice: string;
  factors: ReadinessFactor[];
}

export const SAMPLE_READINESS: ReadinessModel = {
  score: 34,
  status: "Thấp",
  advice: "Được cải thiện bằng cách chợp mắt",
  factors: [
    { label: "Giấc ngủ", status: "Thấp", tagClass: "low", value: "57" },
    { label: "Trạng thái HRV", status: "Cân bằng", tagClass: "good", value: "70ms" },
    { label: "Giấc ngủ gần đây", status: "Khá", tagClass: "med" },
    { label: "Nhu cầu hồi phục", status: "Trung bình", tagClass: "med" },
    { label: "Tải luyện tập", status: "Rất cao", tagClass: "high", value: "90.2" },
    { label: "Căng thẳng gần đây", status: "Trung bình", tagClass: "med" },
  ],
};

export interface TrainingStatusModel {
  status: string;
  statusDesc: string;
  pointerPercent: number;
  vo2Max: number;
  vo2MaxBadge: string;
  load: number;
  loadBadge: string;
  hrvWeekly: number;
  hrvWeeklyBadge: string;
}

export const SAMPLE_TRAINING_STATUS: TrainingStatusModel = {
  status: "Vượt xa (Overreaching)",
  statusDesc: "Tải trọng tăng 13% trong 4 tuần qua · Cần thêm ngày hồi phục",
  pointerPercent: 93,
  vo2Max: 45,
  vo2MaxBadge: "Tốt",
  load: 90.3,
  loadBadge: "Rất cao",
  hrvWeekly: 66,
  hrvWeeklyBadge: "Cân bằng",
};

export interface CaloriesSplitModel {
  total: number;
  active: number;
  resting: number;
  goal: number;
  activePct: number;
  restingPct: number;
  goalPct: number;
}

export const SAMPLE_CALORIES_SPLIT: CaloriesSplitModel = {
  total: 2272,
  active: 473,
  resting: 1799,
  goal: 2000,
  activePct: 21,
  restingPct: 79,
  goalPct: 114,
};

export interface StepsFlowModel {
  total: number;
  goal: number;
  distKm: number;
  currentStreak: number;
  recordStreak: number;
  streakWeek: { day: string; done: boolean }[];
}

export const SAMPLE_STEPS_FLOW: StepsFlowModel = {
  total: 7323,
  goal: 2000,
  distKm: 6.3,
  currentStreak: 9,
  recordStreak: 25,
  streakWeek: [
    { day: "C", done: true },
    { day: "2", done: true },
    { day: "3", done: true },
    { day: "4", done: true },
    { day: "5", done: true },
    { day: "6", done: true },
    { day: "7", done: true },
  ],
};

export interface StressModel {
  avg: number;
  qualifier: string;
  restTime: string;
  lowTime: string;
  medTime: string;
  highTime: string;
  /** Phút từng mức (Nghỉ/Thấp/Vừa/Cao) — chỉ có khi đã gắn; vẽ thanh tỷ lệ. */
  zoneMin?: [number, number, number, number];
  /** #46 — undefined = hình mẫu; null = đã gắn: Personal API không có chuỗi stress theo giờ. */
  bars?: null;
}

export const SAMPLE_STRESS: StressModel = {
  avg: 31,
  qualifier: "Thư thái / Nghỉ ngơi",
  restTime: "10g 12p",
  lowTime: "3g 45p",
  medTime: "1g 20p",
  highTime: "25p",
};

export interface FitnessAgeModel {
  fitnessAge: number;
  actualAge: number;
  targetAge: number;
  bmi: number;
  bodyFat: number;
  intensityMin: number;
}

export const SAMPLE_FITNESS_AGE: FitnessAgeModel = {
  fitnessAge: 30,
  actualAge: 31,
  targetAge: 24,
  bmi: 28.7,
  bodyFat: 25.4,
  intensityMin: 287,
};

export interface Vo2MaxModel {
  value: number;
  precise: number;
  sport: string;
  statusLabel: string;
  statusTone: string;
  fitnessAgeDesc: string;
  tierIndex?: number;
  tierName?: string;
  /** VO2 theo ngày, cũ → mới. */
  history: number[];
  /** Cận dưới–trên của hạng hiện tại (ml/kg/phút). */
  tierRange: [number, number];
}

export const SAMPLE_VO2_MAX: Vo2MaxModel = {
  value: 45.0,
  precise: 44.7,
  sport: "Chạy bộ",
  statusLabel: "Tốt",
  statusTone: "var(--pd-ok)",
  fitnessAgeDesc: "Top 20% cùng lứa tuổi · Thể lực cao",
  tierIndex: 3,
  tierName: "TỐT",
  history: [44, 44, 45, 45, 44, 45, 45, 45],
  tierRange: [42, 47],
};

export interface IntensityMinutesModel {
  totalMinutes: number;
  goalMinutes: number;
  moderateMinutes: number;
  vigorousMinutes: number;
  todayMinutes: number;
  pct: number;
  streakDays: number;
  /** Phút từng ngày T2..CN của tuần chứa ngày mới nhất; ngày chưa tới = null. */
  daily: (number | null)[];
}

export const SAMPLE_INTENSITY: IntensityMinutesModel = {
  totalMinutes: 287,
  goalMinutes: 150,
  moderateMinutes: 117,
  vigorousMinutes: 85,
  todayMinutes: 43,
  pct: 191,
  streakDays: 4,
  daily: [40, 0, 85, 72, 47, 43, null],
};

export interface FloorsModel {
  floors: number;
  goal: number;
  floorsDescended: number;
  metersAscended: number;
  streak: boolean[];
  pct: number;
  /** Tầng leo 7 ngày gần nhất, cũ → mới, kèm nhãn thứ. */
  daily: number[];
  days: string[];
}

export const SAMPLE_FLOORS: FloorsModel = {
  floors: 52,
  goal: 10,
  floorsDescended: 48,
  metersAscended: 156,
  streak: [true, true, true, true, true, true, true],
  pct: 520,
  daily: [14, 22, 11, 16, 13, 18, 52],
  days: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"],
};

export interface HrvModel {
  lastNight: number;
  weeklyAvg: number;
  status: string;
  statusTone: string;
  baselineLow: number;
  baselineHigh: number;
  feedback: string;
  /** HRV 7 đêm gần nhất, cũ → mới, kèm nhãn thứ. */
  nights: number[];
  days: string[];
}

export const SAMPLE_HRV: HrvModel = {
  lastNight: 70,
  weeklyAvg: 66,
  status: "Cân bằng",
  statusTone: "var(--pd-ok)",
  baselineLow: 38,
  baselineHigh: 52,
  feedback: "HRV đêm qua nằm trong phạm vi cân bằng, cho thấy cơ thể đang phục hồi tốt.",
  nights: [62, 70, 68, 61, 66, 71, 70],
  days: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"],
};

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

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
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

const NO_BB_SERIES = "Garmin chưa trả chuỗi Body Battery theo giờ cho ngày này — số trên là tổng theo ngày";
const NO_SLEEP_SERIES = "Garmin Personal API không có chuỗi pha ngủ theo giờ — chỉ có tổng từng pha theo ngày (bên dưới)";
const NO_STRESS_SERIES = "Garmin Personal API không có chuỗi stress theo giờ — chỉ có tổng thời lượng từng mức theo ngày (bên dưới)";
const noSeries = (parent: HTMLElement, height: number, text: string): void => {
  h(parent, "div", `height:${height}px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--pd-muted);text-align:center`, text, "pd-chart-empty");
};

/** Thanh tỷ lệ 100% từ tổng phút thật theo ngày; đoạn 0 bị bỏ. false = toàn 0 (để caller giữ lý do rỗng). */
function propBar(parent: HTMLElement, caption: string, segs: { tone: string; min: number }[]): boolean {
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
function xScale(lo: number, hi: number, width: number): (ms: number) => number {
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
  let qualifier = "Tốt";
  let qualifierTone = "var(--pd-ok)";
  if (qualRaw === "POOR" || score < 60) {
    qualifier = "Kém (Poor)";
    qualifierTone = "var(--pd-bad)";
  } else if (qualRaw === "FAIR" || score < 75) {
    qualifier = "Khá (Fair)";
    qualifierTone = "var(--pd-warn)";
  }

  const hours = Number(p.sleep_hours ?? 4.4);
  const totalMin = Math.round(hours * 60);
  const hPart = Math.floor(totalMin / 60);
  const mPart = totalMin % 60;
  const durationStr = `${hPart}g ${mPart}p`;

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
  let status = "Tốt";
  if (score < 40) status = "Thấp";
  else if (score < 65) status = "Trung bình";
  else if (score >= 85) status = "Sẵn sàng cao";

  const sleepScore = p.sleep_score ? toText(p.sleep_score) : "57";
  const hrvVal = p.hrv_last_night ? `${toText(p.hrv_last_night)}ms` : "70ms";

  return {
    score,
    status,
    advice: score < 50 ? "Được cải thiện bằng cách chợp mắt" : "Cơ thể đã hồi phục tốt, sẵn sàng cho bài tập nặng",
    factors: [
      { label: "Giấc ngủ", status: Number(sleepScore) < 60 ? "Thấp" : "Tốt", tagClass: Number(sleepScore) < 60 ? "low" : "good", value: sleepScore },
      { label: "Trạng thái HRV", status: "Cân bằng", tagClass: "good", value: hrvVal },
      { label: "Giấc ngủ gần đây", status: "Khá", tagClass: "med" },
      { label: "Nhu cầu hồi phục", status: "Trung bình", tagClass: "med" },
      { label: "Tải luyện tập", status: "Rất cao", tagClass: "high", value: "90.2" },
      { label: "Căng thẳng gần đây", status: "Trung bình", tagClass: "med" },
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
    vo2MaxBadge: vo2Max >= 45 ? "Tốt" : "Trung bình",
    load: SAMPLE_TRAINING_STATUS.load,
    loadBadge: SAMPLE_TRAINING_STATUS.loadBadge,
    hrvWeekly,
    hrvWeeklyBadge: "Cân bằng",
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
    return h > 0 ? `${h}g ${min}p` : `${min}p`;
  };

  let qualifier = "Thư thái / Nghỉ ngơi";
  if (avg > 50) qualifier = "Căng thẳng cao";
  else if (avg > 35) qualifier = "Căng thẳng vừa";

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
  const sport = rawSport.includes("CYCL") ? "Đạp xe" : "Chạy bộ";

  let statusLabel = "Tốt";
  let statusTone = "var(--pd-ok)";
  let fitnessAgeDesc = "Top 20% cùng lứa tuổi · Thể lực cao";
  let tierIndex = 3;
  let tierName = "TỐT";
  if (val < 35) {
    statusLabel = "Kém";
    statusTone = "var(--pd-bad)";
    fitnessAgeDesc = "Dưới trung bình cùng lứa tuổi";
    tierIndex = 1;
    tierName = "KÉM";
  } else if (val < 42) {
    statusLabel = "Khá";
    statusTone = "var(--pd-warn)";
    fitnessAgeDesc = "Mức trung bình cùng lứa tuổi";
    tierIndex = 2;
    tierName = "KHÁ";
  } else if (val < 47) {
    statusLabel = "Tốt";
    statusTone = "var(--pd-ok)";
    fitnessAgeDesc = "Top 20% cùng lứa tuổi · Thể lực cao";
    tierIndex = 3;
    tierName = "TỐT";
  } else if (val < 52) {
    statusLabel = "Tuyệt vời";
    statusTone = "var(--pd-ok)";
    fitnessAgeDesc = "Top 10% cùng lứa tuổi · Rất cao";
    tierIndex = 4;
    tierName = "TUYỆT VỜI";
  } else {
    statusLabel = "Xuất sắc";
    statusTone = "var(--pd-over)";
    fitnessAgeDesc = "Top 5% vận động viên đỉnh cao";
    tierIndex = 5;
    tierName = "XUẤT SẮC";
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
    return "HRV cao hơn dải chuẩn thông thường, cơ thể đang phục hồi tích cực sau các phiên vận động.";
  }
  if (code.includes("UNBALANCED") || (code.includes("LOW") && lastNight < baselineLow)) {
    return "HRV thấp hơn dải chuẩn sinh học, cơ thể có dấu hiệu tích tụ mệt mỏi, nên ưu tiên nghỉ ngơi.";
  }
  if (code.includes("POOR") || code.includes("KEM")) {
    return "HRV duy trì ở mức kém trong nhiều ngày, nguy cơ quá tải luyện tập, hãy giảm cường độ.";
  }
  if (code.includes("BALANCED") || code.includes("CAN_BANG")) {
    return "HRV đêm qua nằm trong dải chuẩn cá nhân, hệ thần kinh tự chủ đang phục hồi lý tưởng.";
  }
  if (!code || code === "NONE" || code.includes("NO_DATA")) {
    return "Đang ghi nhận thêm dữ liệu giấc ngủ để hoàn thiện dải chuẩn cá nhân.";
  }
  if (!code.startsWith("HRV_") && !code.includes("_") && rawFeedback.length > 10) {
    return rawFeedback;
  }
  if (lastNight >= baselineLow && lastNight <= baselineHigh) {
    return "HRV đêm qua nằm trong dải cân bằng, trạng thái phục hồi thể chất đạt mức tốt.";
  } else if (lastNight < baselineLow) {
    return `HRV thấp hơn cận dưới chuẩn (${lastNight} < ${baselineLow} ms), cần ngủ đủ và giãn cơ phục hồi.`;
  } else {
    return `HRV cao hơn cận trên chuẩn (${lastNight} > ${baselineHigh} ms), cơ thể đáp ứng phục hồi mạnh mẽ.`;
  }
}

export function hrvModel(items: CollectionItem[], today?: string): HrvModel {
  const item = findLatestItem(items, today);
  if (!item) return SAMPLE_HRV;
  const p = item.properties;

  const lastNight = Number(p.hrv_last_night ?? SAMPLE_HRV.lastNight);
  const weeklyAvg = Number(p.hrv_weekly_avg ?? SAMPLE_HRV.weeklyAvg);
  const rawStatus = toText(p.hrv_status ?? "BALANCED").toUpperCase();

  let status = "Cân bằng";
  let statusTone = "var(--pd-ok)";
  if (rawStatus.includes("UNBALANCED") || rawStatus.includes("KHONG")) {
    status = "Không cân bằng";
    statusTone = "var(--pd-warn)";
  } else if (rawStatus.includes("LOW") || rawStatus.includes("POOR") || rawStatus.includes("THAP")) {
    status = "Thấp";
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

/* ------------------------------------------------------------
   2. DOM & SVG Renderers (Port 1:1 từ prototype)
   ------------------------------------------------------------ */

/* ---------- 1. Body Battery Timeline ---------- */
function paintBodyBattery(body: HTMLElement, m: BodyBatteryModel): void {
  // Hero: số lớn + thống kê nạp/tiêu hao
  const hero = h(body, "div", "display:flex;align-items:baseline;gap:16px;margin-bottom:14px");
  mono(h(hero, "div", "font-size:36px;font-weight:800;line-height:1;color:var(--pd-text);letter-spacing:-0.02em", String(m.current)));
  
  const stats = h(hero, "div", "display:flex;gap:12px;font-size:12.5px");
  mono(h(stats, "div", "color:var(--pd-accent);font-weight:600", `+${m.charged} Đã sạc`));
  mono(h(stats, "div", "color:var(--pd-muted);font-weight:600", `-${m.drained} Tiêu hao`));

  // Biểu đồ SVG
  if (m.curve === null) noSeries(body, 150, NO_BB_SERIES);
  else paintBodyBatteryChart(body, m);

  // Pin sự kiện phía dưới (chỉ khi có sự kiện — đã gắn dữ liệu thì không vẽ sự kiện mẫu)
  if (!m.events.length) return;
  const pins = h(body, "div", "display:flex;justify-content:space-between;margin-top:10px;padding-top:8px;border-top:1px solid var(--pd-hair);font-size:11px;color:var(--pd-muted)");
  m.events.forEach((ev) => {
    const pin = h(pins, "div", "display:inline-flex;align-items:center;gap:5px;padding:3px 7px;border-radius:99px;background:var(--pd-card-2)");
    h(pin, "span", `width:7px;height:7px;border-radius:50%;background:${ev.tone}`);
    pin.createEl("b", { text: ev.time });
    pin.appendText(` ${ev.label} (${ev.diff})`);
  });
}

function paintBodyBatteryChart(body: HTMLElement, m: BodyBatteryModel): void {
  const wrap = h(body, "div", "position:relative;width:100%;height:150px;margin-top:6px");
  const svg = wrap.createSvg("svg", {
    attr: {
      viewBox: "0 0 500 160",
      preserveAspectRatio: "none",
      style: "width:100%;height:100%;overflow:visible",
    },
  });

  // Gradient định nghĩa
  const defs = svg.createSvg("defs");
  const grad = defs.createSvg("linearGradient", {
    attr: { id: "bb-curve-grad", x1: "0", y1: "0", x2: "0", y2: "1" },
  });
  grad.createSvg("stop", { attr: { offset: "0%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.35" } });
  grad.createSvg("stop", { attr: { offset: "100%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.0" } });

  // 4 đường kẻ trục giờ
  [50, 160, 280, 400].forEach((x) => {
    svg.createSvg("line", {
      attr: { x1: String(x), y1: "10", x2: String(x), y2: "140", stroke: "var(--pd-hair)", "stroke-dasharray": "3 3" },
    });
  });

  if (m.curve) {
    const pts = m.curve;
    const x = xScale(pts[0].ms, pts[pts.length - 1].ms, 500);
    const y = (v: number) => Math.round(140 - (Math.min(100, Math.max(0, v)) / 100) * 130);
    const line = pts.map((p, i) => `${i ? "L" : "M"} ${x(p.ms)} ${y(p.v)}`).join(" ");
    svg.createSvg("path", { attr: { d: `${line} L ${x(pts[pts.length - 1].ms)} 145 L ${x(pts[0].ms)} 145 Z`, fill: "url(#bb-curve-grad)" } });
    svg.createSvg("path", { attr: { d: line, fill: "none", stroke: "var(--pd-text)", "stroke-width": "2.5", "stroke-linecap": "round" } });
    const top = pts.reduce((a, b) => (b.v > a.v ? b : a));
    const last = pts[pts.length - 1];
    svg.createSvg("circle", { attr: { cx: String(x(top.ms)), cy: String(y(top.v)), r: "4.5", fill: "var(--pd-text)" } });
    svg.createSvg("circle", { attr: { cx: String(x(last.ms)), cy: String(y(last.v)), r: "5", fill: "var(--pd-accent)" } });
    // Nhãn đầu/cuối neo vào trong khung (start/end) để không tràn lề card.
    [pts[0], pts[Math.floor(pts.length / 2)], last].forEach((p, i) => {
      const txt = svg.createSvg("text", {
        attr: { x: String(x(p.ms)), y: "155", fill: "var(--pd-faint)", "font-size": "9.5", "text-anchor": i === 0 ? "start" : i === 2 ? "end" : "middle", "font-family": "var(--font-mono)" },
      });
      txt.textContent = p.t;
    });
    return;
  }

  // Cột Stress nền bên dưới
  const stressBars = [
    { x: 20, y: 95, w: 80, h: 45, fill: "var(--pd-t4)", op: "0.4" },
    { x: 110, y: 70, w: 12, h: 70, fill: "var(--pd-t2)", op: "0.6" },
    { x: 130, y: 60, w: 14, h: 80, fill: "var(--pd-t1)", op: "0.75" },
    { x: 150, y: 40, w: 16, h: 100, fill: "var(--pd-t1)", op: "0.8" },
    { x: 170, y: 50, w: 15, h: 90, fill: "var(--pd-t2)", op: "0.7" },
    { x: 190, y: 80, w: 14, h: 60, fill: "var(--pd-t3)", op: "0.5" },
    { x: 220, y: 105, w: 70, h: 35, fill: "var(--pd-t4)", op: "0.5" },
    { x: 300, y: 55, w: 16, h: 85, fill: "var(--pd-t2)", op: "0.7" },
    { x: 320, y: 35, w: 18, h: 105, fill: "var(--pd-t1)", op: "0.85" },
    { x: 345, y: 65, w: 15, h: 75, fill: "var(--pd-t2)", op: "0.6" },
    { x: 370, y: 85, w: 14, h: 55, fill: "var(--pd-t3)", op: "0.5" },
    { x: 420, y: 100, w: 40, h: 40, fill: "var(--pd-t4)", op: "0.4" },
  ];
  stressBars.forEach((b) => {
    svg.createSvg("rect", {
      attr: { x: String(b.x), y: String(b.y), width: String(b.w), height: String(b.h), fill: b.fill, opacity: b.op, rx: "2" },
    });
  });

  // Đường cong sóng Body Battery
  svg.createSvg("path", {
    attr: {
      d: "M 0 100 Q 50 35, 100 40 T 160 85 T 220 115 T 260 90 T 320 120 T 400 130 T 500 140 L 500 145 L 0 145 Z",
      fill: "url(#bb-curve-grad)",
    },
  });
  svg.createSvg("path", {
    attr: {
      d: "M 0 100 Q 50 35, 100 40 T 160 85 T 220 115 T 260 90 T 320 120 T 400 130 T 500 140",
      fill: "none",
      stroke: "var(--pd-text)",
      "stroke-width": "2.5",
      "stroke-linecap": "round",
    },
  });

  // Điểm đỉnh (Peak)
  svg.createSvg("circle", { attr: { cx: "100", cy: "40", r: "4.5", fill: "var(--pd-text)" } });
  const peakTxt = svg.createSvg("text", {
    attr: { x: "100", y: "28", fill: "var(--pd-text)", "font-size": "11", "font-weight": "700", "text-anchor": "middle", "font-family": "var(--font-mono)" },
  });
  peakTxt.textContent = String(m.peak);

  // Điểm hiện tại (Current)
  svg.createSvg("circle", { attr: { cx: "500", cy: "140", r: "5", fill: "var(--pd-accent)" } });

  // Nhãn giờ
  const hours = [
    { x: 50, t: "00:00" },
    { x: 160, t: "06:00" },
    { x: 280, t: "12:00" },
    { x: 400, t: "18:00" },
  ];
  hours.forEach((hr) => {
    const txt = svg.createSvg("text", {
      attr: { x: String(hr.x), y: "155", fill: "var(--pd-faint)", "font-size": "9.5", "text-anchor": "middle", "font-family": "var(--font-mono)" },
    });
    txt.textContent = hr.t;
  });
}

/* ---------- 2. Hypnogram ---------- */
function paintHypnogram(body: HTMLElement, m: HypnogramModel): void {
  // Hero: Điểm số + qualifier + thời lượng & khung giờ
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px");
  const scoreBox = h(hero, "div", "display:flex;align-items:baseline;gap:10px");
  mono(h(scoreBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", String(m.score)));
  chip(scoreBox, m.qualifier, m.qualifierTone, "text-transform:uppercase");

  const timeBox = h(hero, "div", "font-size:12px;color:var(--pd-muted);text-align:right");
  const timeVal = h(timeBox, "div");
  mono(h(timeVal, "b", "color:var(--pd-text);font-size:14.5px", m.durationStr));
  mono(h(timeBox, "div", "font-size:11px;color:var(--pd-faint)", m.timeRange));

  // Biểu đồ bậc thang 4 tầng
  const st = m.stages;
  if (m.levels === null) {
    const drawn = propBar(body, "Tổng cả đêm — Garmin không cung cấp diễn biến theo giờ", [
      { tone: "var(--pd-t4)", min: st.awake.minutes }, { tone: "var(--pd-t3)", min: st.rem.minutes },
      { tone: "var(--pd-t2)", min: st.light.minutes }, { tone: "var(--pd-t1)", min: st.deep.minutes },
    ]);
    if (!drawn) noSeries(body, 130, NO_SLEEP_SERIES);
  }
  else paintHypnogramChart(body);

  paintHypnogramLegend(body, m);
}

function paintHypnogramChart(body: HTMLElement): void {
  const chart = h(body, "div", "position:relative;width:100%;height:130px;margin-top:8px;display:flex;gap:8px");
  
  // Trục Y
  const yAxis = h(chart, "div", "display:flex;flex-direction:column;justify-content:space-between;font-size:10.5px;color:var(--pd-faint);width:40px;flex:none;text-align:right;padding:4px 0");
  ["Thức", "REM", "Nông", "Sâu"].forEach((lbl) => h(yAxis, "span", "", lbl));

  // Khu vực vẽ thanh bậc thang
  const barsWrap = h(chart, "div", "flex:1;height:100%;position:relative");
  const svg = barsWrap.createSvg("svg", {
    attr: {
      viewBox: "0 0 420 130",
      preserveAspectRatio: "none",
      style: "width:100%;height:100%;overflow:visible",
    },
  });

  // 4 đường kẻ ngang
  [14, 48, 82, 116].forEach((y) => {
    svg.createSvg("line", { attr: { x1: "0", y1: String(y), x2: "420", y2: String(y), stroke: "var(--pd-hair)" } });
  });

  // Khối Sâu (Deep) - tầng đáy
  svg.createSvg("rect", { attr: { x: "0", y: "84", width: "55", height: "46", fill: "var(--pd-t1)", opacity: "0.85", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "180", y: "84", width: "45", height: "46", fill: "var(--pd-t1)", opacity: "0.85", rx: "3" } });

  // Khối Nông (Light) - tầng 2
  svg.createSvg("rect", { attr: { x: "55", y: "50", width: "80", height: "80", fill: "var(--pd-t2)", opacity: "0.75", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "225", y: "50", width: "115", height: "80", fill: "var(--pd-t2)", opacity: "0.75", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "385", y: "50", width: "35", height: "80", fill: "var(--pd-t2)", opacity: "0.75", rx: "3" } });

  // Khối REM - tầng 3
  svg.createSvg("rect", { attr: { x: "135", y: "20", width: "45", height: "110", fill: "var(--pd-t3)", opacity: "0.85", rx: "3" } });
  svg.createSvg("rect", { attr: { x: "340", y: "20", width: "45", height: "110", fill: "var(--pd-t3)", opacity: "0.85", rx: "3" } });

  // Vạch Thức (Awake) - gai nhọn đỏ ở đỉnh
  svg.createSvg("rect", { attr: { x: "132", y: "2", width: "4", height: "128", fill: "var(--pd-t4)", rx: "2" } });
  svg.createSvg("rect", { attr: { x: "222", y: "2", width: "4", height: "128", fill: "var(--pd-t4)", rx: "2" } });
  svg.createSvg("rect", { attr: { x: "338", y: "2", width: "4", height: "128", fill: "var(--pd-t4)", rx: "2" } });

}

function paintHypnogramLegend(body: HTMLElement, m: HypnogramModel): void {
  // Legend 4 pha
  const leg = h(body, "div", "display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px;padding-top:10px;border-top:1px solid var(--pd-hair);text-align:center");
  
  const stageDefs = [
    { name: "Thức", tone: "var(--pd-t4)", d: m.stages.awake },
    { name: "REM", tone: "var(--pd-t3)", d: m.stages.rem },
    { name: "Nông", tone: "var(--pd-t2)", d: m.stages.light },
    { name: "Sâu", tone: "var(--pd-t1)", d: m.stages.deep },
  ];

  stageDefs.forEach((st) => {
    const item = h(leg, "div", "display:flex;flex-direction:column;gap:2px");
    const label = h(item, "span", "font-size:10.5px;color:var(--pd-muted);display:flex;align-items:center;justify-content:center;gap:5px");
    h(label, "span", `width:8px;height:8px;border-radius:2px;background:${st.tone}`);
    label.appendText(st.name);

    const valStr = st.d.minutes >= 60 ? `${Math.floor(st.d.minutes / 60)}g ${st.d.minutes % 60}p` : `${st.d.minutes}p`;
    const val = mono(h(item, "span", "font-size:11.5px;font-weight:700;color:var(--pd-text)", valStr));
    h(val, "small", "color:var(--pd-faint);font-weight:400;margin-left:3px", `(${st.d.pct}%)`);
  });
}

/* ---------- 3. Training Readiness Detail ---------- */
function paintReadiness(body: HTMLElement, m: ReadinessModel): void {
  const wrap = h(body, "div", "display:grid;grid-template-columns:130px 1fr;gap:18px;align-items:center");

  // Bên trái: Vòng tròn điểm số SVG + khuyên
  const left = h(wrap, "div", "display:flex;flex-direction:column;align-items:center;text-align:center");
  const circleWrap = h(left, "div", "position:relative;width:105px;height:105px");
  const svg = circleWrap.createSvg("svg", {
    attr: { viewBox: "0 0 100 100", style: "width:100%;height:100%;transform:rotate(-90deg)" },
  });
  svg.createSvg("circle", { attr: { cx: "50", cy: "50", r: "42", fill: "none", stroke: "var(--pd-hair)", "stroke-width": "8" } });

  // Tính stroke-dashoffset: chu vi = 2 * pi * 42 ~= 264
  const strokeLen = 264;
  const pct = Math.max(0, Math.min(100, m.score)) / 100;
  const offset = Math.round(strokeLen * (1 - pct));
  const tone = m.score < 40 ? "var(--pd-bad)" : m.score < 65 ? "var(--pd-warn)" : "var(--pd-ok)";

  svg.createSvg("circle", {
    attr: {
      cx: "50",
      cy: "50",
      r: "42",
      fill: "none",
      stroke: tone,
      "stroke-width": "8",
      "stroke-linecap": "round",
      "stroke-dasharray": String(strokeLen),
      "stroke-dashoffset": String(offset),
    },
  });

  const mid = h(circleWrap, "div", "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center");
  mono(h(mid, "span", `font-size:30px;font-weight:800;line-height:1;color:${tone}`, String(m.score)));
  h(mid, "span", "font-size:11px;font-weight:600;color:var(--pd-muted);margin-top:3px", m.status);

  h(left, "div", "font-size:10.5px;color:var(--pd-faint);margin-top:8px;line-height:1.35", m.advice);

  // Bên phải: 6 yếu tố thành phần
  const factors = h(wrap, "div", "display:flex;flex-direction:column;gap:7px");
  m.factors.forEach((f) => {
    const row = h(factors, "div", "display:flex;align-items:center;justify-content:space-between;font-size:11.5px;padding:4px 8px;background:var(--pd-card-2);border-radius:6px");
    h(row, "span", "color:var(--pd-muted)", f.label);
    
    const valBox = h(row, "div", "font-weight:600;display:flex;align-items:center;gap:6px");
    const tagTones: Record<string, string> = {
      low: "var(--pd-warn)",
      good: "var(--pd-ok)",
      med: "var(--pd-warn)",
      high: "var(--pd-bad)",
    };
    const tTone = tagTones[f.tagClass] || "var(--pd-muted)";
    chip(valBox, f.status, tTone, "font-size:10px");
    if (f.value) {
      mono(h(valBox, "span", "font-size:11.5px", f.value));
    }
  });
}

/* ---------- 4. Training Status 4-Week ---------- */
function paintTrainingStatus(body: HTMLElement, m: TrainingStatusModel): void {
  // Hero: Icon + Tiêu đề + Mô tả
  const hero = h(body, "div", "display:flex;align-items:center;gap:14px;margin-bottom:14px");
  const iconBox = h(hero, "div", "width:40px;height:40px;border-radius:50%;background:color-mix(in srgb, var(--pd-accent) 18%, transparent);display:flex;align-items:center;justify-content:center;color:var(--pd-accent);flex:none");
  icon(iconBox, "trending-up", 20, "color:var(--pd-accent)");

  const titleBlock = h(hero, "div");
  h(titleBlock, "h3", "margin:0;font-size:18px;font-weight:800;color:var(--pd-text)", m.status);
  h(titleBlock, "p", "margin:2px 0 0;font-size:11.5px;color:var(--pd-muted)", m.statusDesc);

  // Thanh dải màu 6 phân đoạn
  const barContainer = h(body, "div", "margin:14px 0");
  const track = h(barContainer, "div", "display:flex;height:10px;border-radius:99px;overflow:hidden;background:var(--pd-card-2);position:relative");

  const segments = [
    { title: "Kém", w: "14%", bg: "var(--pd-faint)" },
    { title: "Phục hồi", w: "14%", bg: "var(--pd-t5)" },
    { title: "Duy trì", w: "22%", bg: "var(--pd-t4)" },
    { title: "Hiệu quả", w: "22%", bg: "var(--pd-t3)" },
    { title: "Đạt đỉnh", w: "14%", bg: "var(--pd-t2)" },
    { title: "Vượt xa", w: "14%", bg: "var(--pd-t1)" },
  ];
  segments.forEach((s) => {
    h(track, "div", `height:100%;width:${s.w};background:${s.bg}`, undefined);
  });

  // Con trỏ
  const ptrWrap = h(barContainer, "div", "position:relative;height:12px;margin-top:4px");
  h(ptrWrap, "div", `position:absolute;top:0;left:${m.pointerPercent}%;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:7px solid var(--pd-accent)`);

  // 3 chỉ số vệ tinh
  const submetrics = h(body, "div", "display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--pd-hair)");
  
  const metrics = [
    { name: "VO2 Max", val: String(m.vo2Max), badge: m.vo2MaxBadge, badgeTone: "var(--pd-ok)" },
    { name: "Tải trọng", val: String(m.load), badge: m.loadBadge, badgeTone: "var(--pd-warn)" },
    { name: "HRV 7 ngày", val: `${m.hrvWeekly} ms`, badge: m.hrvWeeklyBadge, badgeTone: "var(--pd-ok)" },
  ];

  metrics.forEach((met) => {
    const card = h(submetrics, "div", "background:var(--pd-card-2);padding:7px 10px;border-radius:8px");
    h(card, "div", "font-size:11px;color:var(--pd-muted);margin-bottom:2px", met.name);
    const valRow = h(card, "div", "font-size:13px;font-weight:700;color:var(--pd-text);display:flex;align-items:center;justify-content:space-between");
    mono(h(valRow, "span", "", met.val));
    chip(valRow, met.badge, met.badgeTone, "font-size:9.5px");
  });
}

/* ------------------------------------------------------------
   3. Widget Definitions
   ------------------------------------------------------------ */

export const garminBodyBatteryWidget: WidgetDef = {
  type: "garmin-body-battery",
  title: "Năng lượng cơ thể (Body Battery)",
  icon: "zap",
  desc: "Đường sóng Body Battery 24h kết hợp các cột Stress và sự kiện phục hồi/tiêu hao",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-body-battery"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Năng lượng cơ thể (Body Battery Timeline)"),
      icon: "zap",
      type: "24H TIMELINE",
      sub: "Đường sóng Body Battery kết hợp các cột Stress và sự kiện",
      cls: "pdw-lp-garmin-bb",
    });

    return bindItems(
      body,
      "garmin-body-battery",
      c,
      ctx,
      () => paintBodyBattery(body, SAMPLE_BODY_BATTERY),
      (items, today) => paintBodyBattery(body, bodyBatteryModel(garminItems("garmin-body-battery", c, items), today))
    );
  },
};

export const garminHypnogramWidget: WidgetDef = {
  type: "garmin-hypnogram",
  title: "Giai đoạn giấc ngủ (Hypnogram)",
  icon: "moon",
  desc: "Biểu đồ bậc thang giấc ngủ 4 tầng (Thức, REM, Nông, Sâu) theo thời gian",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-hypnogram"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Giai đoạn giấc ngủ (Garmin Hypnogram)"),
      icon: "moon",
      type: "HYPNOGRAM",
      sub: "Biểu đồ bậc thang phân tầng 4 mức theo dòng thời gian thực",
      cls: "pdw-lp-garmin-hypno",
    });

    return bindItems(
      body,
      "garmin-hypnogram",
      c,
      ctx,
      () => paintHypnogram(body, SAMPLE_HYPNOGRAM),
      (items, today) => paintHypnogram(body, hypnogramModel(garminItems("garmin-hypnogram", c, items), today))
    );
  },
};

export const garminReadinessWidget: WidgetDef = {
  type: "garmin-readiness",
  title: "Sẵn sàng luyện tập (Readiness Detail)",
  icon: "activity",
  desc: "Vòng tròn điểm số Sẵn sàng luyện tập kèm chi tiết 6 yếu tố thành phần",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-readiness"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Sẵn sàng luyện tập (Training Readiness Detail)"),
      icon: "activity",
      type: "READINESS 6-FACTOR",
      sub: "Vòng tròn điểm số và phân tích 6 yếu tố thành phần",
      cls: "pdw-lp-garmin-readiness",
    });

    return bindItems(
      body,
      "garmin-readiness",
      c,
      ctx,
      () => paintReadiness(body, SAMPLE_READINESS),
      (items, today) => paintReadiness(body, readinessModel(garminItems("garmin-readiness", c, items), today))
    );
  },
};

export const garminTrainingStatusWidget: WidgetDef = {
  type: "garmin-training-status",
  title: "Trạng thái tập luyện (Training Status)",
  icon: "trending-up",
  desc: "Thanh đa phân đoạn 4 tuần (Kém, Phục hồi, Duy trì, Hiệu quả, Đạt đỉnh, Vượt xa) kèm 3 chỉ số vệ tinh",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-training-status"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Trạng thái tập luyện (Training Status 4 Tuần)"),
      icon: "trending-up",
      type: "STATUS & LOAD",
      sub: "Đánh giá hiệu quả tập luyện 4 tuần và tải trọng",
      cls: "pdw-lp-garmin-status",
    });

    return bindItems(
      body,
      "garmin-training-status",
      c,
      ctx,
      () => paintTrainingStatus(body, SAMPLE_TRAINING_STATUS),
      (items, today) => paintTrainingStatus(body, trainingStatusModel(garminItems("garmin-training-status", c, items), today))
    );
  },
};

/* ---------- 5. Calo bị đốt cháy (Calorie Split) ---------- */
function paintCalories(body: HTMLElement, m: CaloriesSplitModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px");
  const totBox = h(hero, "div");
  mono(h(totBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", formatEn(m.total)));
  h(totBox, "span", "font-size:13px;font-weight:500;color:var(--pd-muted);margin-left:4px", "kcal");

  const pctTone = m.goalPct >= 100 ? "var(--pd-ok)" : "var(--pd-warn)";
  chip(hero, `${m.goalPct}% Mục tiêu`, pctTone, "font-size:11px;font-weight:700");

  // Thanh phân đoạn kép
  const track = h(body, "div", "height:12px;border-radius:99px;display:flex;overflow:hidden;background:var(--pd-card-2);margin:8px 0 14px;border:1px solid var(--pd-hair)");
  h(track, "div", `height:100%;width:${m.activePct}%;background:var(--pd-accent)`);
  h(track, "div", `height:100%;width:${m.restingPct}%;background:var(--pd-t4)`);

  const grid = h(body, "div", "display:grid;grid-template-columns:repeat(2,1fr);gap:10px");
  
  // Card Active
  const c1 = h(grid, "div", "background:var(--pd-card-2);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);padding:9px 12px;display:flex;flex-direction:column;gap:3px");
  const h1 = h(c1, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted)");
  h(h1, "span", "width:8px;height:8px;border-radius:50%;background:var(--pd-accent)");
  h1.appendText("Hoạt động (Active)");
  const v1 = h(c1, "div", "font-size:17px;font-weight:800;color:var(--pd-text)");
  mono(v1).appendText(String(m.active));
  h(v1, "small", "font-size:11px;font-weight:400;color:var(--pd-muted);margin-left:4px", "kcal");
  h(c1, "div", "font-size:10.5px;color:var(--pd-faint)", "Cardio, chạy & bước chân");

  // Card Resting
  const c2 = h(grid, "div", "background:var(--pd-card-2);border:1px solid var(--pd-card-border);border-radius:var(--pd-radius-sm);padding:9px 12px;display:flex;flex-direction:column;gap:3px");
  const h2 = h(c2, "div", "display:flex;align-items:center;gap:6px;font-size:11px;color:var(--pd-muted)");
  h(h2, "span", "width:8px;height:8px;border-radius:50%;background:var(--pd-t4)");
  h2.appendText("Nghỉ ngơi (Resting)");
  const v2 = h(c2, "div", "font-size:17px;font-weight:800;color:var(--pd-text)");
  mono(v2).appendText(formatEn(m.resting));
  h(v2, "small", "font-size:11px;font-weight:400;color:var(--pd-muted);margin-left:4px", "kcal");
  h(c2, "div", "font-size:10.5px;color:var(--pd-faint)", "Trao đổi chất cơ bản BMR");
}

/* ---------- 6. Bước chân & Tích lũy trong ngày ---------- */
function paintStepsFlow(body: HTMLElement, m: StepsFlowModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px");
  const valBox = h(hero, "div", "display:flex;align-items:baseline;gap:8px");
  mono(h(valBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", formatEn(m.total)));
  mono(h(valBox, "span", "font-size:12px;color:var(--pd-muted)", `/ ${formatEn(m.goal)}`));

  const mult = m.goal > 0 ? Math.round((m.total / m.goal) * 10) / 10 : 1;
  h(hero, "span", "font-size:11px;font-weight:700;padding:2px 8px;border-radius:4px;background:color-mix(in srgb, var(--pd-accent) 15%, transparent);color:var(--pd-accent)", `${m.distKm} km · ${mult}x Mục tiêu`);

  // Biểu đồ SVG đường tích lũy
  const wrap = h(body, "div", "position:relative;width:100%;height:120px;margin-top:4px");
  const svg = wrap.createSvg("svg", {
    attr: { viewBox: "0 0 420 120", preserveAspectRatio: "none", style: "width:100%;height:100%;overflow:visible" },
  });

  const defs = svg.createSvg("defs");
  const grad = defs.createSvg("linearGradient", {
    attr: { id: "step-flow-grad", x1: "0", y1: "0", x2: "0", y2: "1" },
  });
  grad.createSvg("stop", { attr: { offset: "0%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.3" } });
  grad.createSvg("stop", { attr: { offset: "100%", "stop-color": "var(--pd-accent)", "stop-opacity": "0.0" } });

  // Vạch mục tiêu
  svg.createSvg("line", {
    attr: { x1: "0", y1: "75", x2: "420", y2: "75", stroke: "var(--pd-faint)", "stroke-dasharray": "4 4", "stroke-width": "1.2" },
  });
  const goalTxt = svg.createSvg("text", {
    attr: { x: "415", y: "70", fill: "var(--pd-faint)", "font-size": "9.5", "text-anchor": "end", "font-family": "var(--font-mono)" },
  });
  goalTxt.textContent = `Mục tiêu: ${formatEn(m.goal)}`;

  // Đường cong bước lũy kế
  svg.createSvg("path", {
    attr: {
      d: "M 0 115 Q 60 115, 100 110 T 140 90 T 200 45 T 280 40 T 360 20 T 420 12 L 420 120 L 0 120 Z",
      fill: "url(#step-flow-grad)",
    },
  });
  svg.createSvg("path", {
    attr: {
      d: "M 0 115 Q 60 115, 100 110 T 140 90 T 200 45 T 280 40 T 360 20 T 420 12",
      fill: "none",
      stroke: "var(--pd-accent)",
      "stroke-width": "2.5",
      "stroke-linecap": "round",
    },
  });

  svg.createSvg("circle", { attr: { cx: "160", cy: "75", r: "3.5", fill: "var(--pd-text)", stroke: "var(--pd-accent)", "stroke-width": "2" } });
  svg.createSvg("circle", { attr: { cx: "420", cy: "12", r: "5", fill: "var(--pd-accent)" } });

  // Hàng streak checkmark 7 ngày
  const streakRow = h(body, "div", "display:flex;align-items:center;justify-content:space-between;margin-top:12px;padding-top:10px;border-top:1px solid var(--pd-hair)");
  const daysBox = h(streakRow, "div", "display:flex;gap:6px");
  m.streakWeek.forEach((d) => {
    const dItem = h(daysBox, "div", "display:flex;flex-direction:column;align-items:center;gap:3px");
    h(dItem, "div", "width:20px;height:20px;border-radius:50%;background:color-mix(in srgb, var(--pd-ok) 20%, transparent);color:var(--pd-ok);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800", "✓");
    h(dItem, "span", "font-size:9.5px;color:var(--pd-faint);font-weight:600", d.day);
  });

  const sumBox = h(streakRow, "div", "font-size:11px;color:var(--pd-muted);text-align:right");
  const cLine = h(sumBox, "div");
  cLine.appendText("Chuỗi: ");
  mono(h(cLine, "b", "color:var(--pd-ok)", `${m.currentStreak} ngày`));
  const rLine = h(sumBox, "div", "font-size:10px;color:var(--pd-faint)");
  rLine.appendText("Kỷ lục: ");
  mono(h(rLine, "b", "color:var(--pd-text)", `${m.recordStreak} ngày`));
}

/* ---------- 7. All-Day Stress 24h ---------- */
function paintStress(body: HTMLElement, m: StressModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px");
  const scBox = h(hero, "div", "display:flex;align-items:baseline;gap:8px");
  mono(h(scBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", String(m.avg)));
  h(scBox, "span", "font-size:11px;font-weight:700;padding:2px 7px;border-radius:4px;background:color-mix(in srgb, var(--pd-accent) 15%, transparent);color:var(--pd-accent)", m.qualifier);
  h(hero, "span", "font-size:11px;color:var(--pd-muted)", "0:00 → 24:00");

  // SVG Cột stress 24h
  if (m.bars === null) {
    const tones = ["var(--pd-t4)", "var(--pd-t3)", "var(--pd-t2)", "var(--pd-t1)"];
    const drawn = propBar(body, "Tổng cả ngày — Garmin không cung cấp diễn biến theo giờ", (m.zoneMin ?? [0, 0, 0, 0]).map((min, i) => ({ tone: tones[i], min })));
    if (!drawn) noSeries(body, 110, NO_STRESS_SERIES);
  }
  else paintStressChart(body);
  paintStressZones(body, m);
}

function paintStressChart(body: HTMLElement): void {
  const wrap = h(body, "div", "position:relative;width:100%;height:110px;margin:4px 0");
  const svg = wrap.createSvg("svg", {
    attr: { viewBox: "0 0 420 110", preserveAspectRatio: "none", style: "width:100%;height:100%;overflow:visible" },
  });

  [20, 50, 80].forEach((y) => {
    svg.createSvg("line", { attr: { x1: "0", y1: String(y), x2: "420", y2: String(y), stroke: "var(--pd-hair)" } });
  });

  const bars = [
    { x: 10, y: 80, h: 28, fill: "var(--pd-t4)" },
    { x: 25, y: 85, h: 23, fill: "var(--pd-t4)" },
    { x: 40, y: 75, h: 33, fill: "var(--pd-t4)" },
    { x: 55, y: 82, h: 26, fill: "var(--pd-t4)" },
    { x: 70, y: 90, h: 18, fill: "var(--pd-t4)" },
    { x: 100, y: 55, h: 53, fill: "var(--pd-t3)" },
    { x: 115, y: 45, h: 63, fill: "var(--pd-t2)" },
    { x: 130, y: 30, h: 78, fill: "var(--pd-t1)" },
    { x: 145, y: 40, h: 68, fill: "var(--pd-t2)" },
    { x: 160, y: 60, h: 48, fill: "var(--pd-t3)" },
    { x: 190, y: 85, h: 23, fill: "var(--pd-t4)" },
    { x: 205, y: 80, h: 28, fill: "var(--pd-t4)" },
    { x: 220, y: 88, h: 20, fill: "var(--pd-t4)" },
    { x: 250, y: 45, h: 63, fill: "var(--pd-t2)" },
    { x: 265, y: 25, h: 83, fill: "var(--pd-t1)" },
    { x: 280, y: 35, h: 73, fill: "var(--pd-t1)" },
    { x: 295, y: 50, h: 58, fill: "var(--pd-t2)" },
    { x: 310, y: 65, h: 43, fill: "var(--pd-t3)" },
    { x: 340, y: 85, h: 23, fill: "var(--pd-t4)" },
    { x: 360, y: 80, h: 28, fill: "var(--pd-t4)" },
    { x: 380, y: 90, h: 18, fill: "var(--pd-t4)" },
    { x: 400, y: 85, h: 23, fill: "var(--pd-t4)" },
  ];
  bars.forEach((b) => {
    svg.createSvg("rect", { attr: { x: String(b.x), y: String(b.y), width: "8", height: String(b.h), fill: b.fill, rx: "2" } });
  });

}

function paintStressZones(body: HTMLElement, m: StressModel): void {
  // Phân bổ thời lượng
  const bdown = h(body, "div", "display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--pd-hair);text-align:center");
  const zones = [
    { name: "Nghỉ", val: m.restTime, tone: "var(--pd-t4)" },
    { name: "Thấp", val: m.lowTime, tone: "var(--pd-t3)" },
    { name: "Vừa", val: m.medTime, tone: "var(--pd-t2)" },
    { name: "Cao", val: m.highTime, tone: "var(--pd-t1)" },
  ];
  zones.forEach((z) => {
    const item = h(bdown, "div", "display:flex;flex-direction:column;gap:2px");
    const lbl = h(item, "span", "font-size:10px;color:var(--pd-muted);display:flex;align-items:center;justify-content:center;gap:4px");
    h(lbl, "span", `width:7px;height:7px;border-radius:2px;background:${z.tone}`);
    lbl.appendText(z.name);
    mono(h(item, "span", "font-size:11.5px;font-weight:700;color:var(--pd-text)", z.val));
  });
}

/* ---------- 8. Tuổi thể chất & Thành phần cơ thể ---------- */
function paintFitnessAge(body: HTMLElement, m: FitnessAgeModel): void {
  const hero = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px");
  const ageBox = h(hero, "div", "display:flex;align-items:baseline;gap:8px");
  mono(h(ageBox, "span", "font-size:32px;font-weight:800;line-height:1;color:var(--pd-text)", String(m.fitnessAge)));
  const rAge = h(ageBox, "span", "font-size:12px;color:var(--pd-muted)");
  rAge.appendText("Tuổi của bạn: ");
  mono(h(rAge, "b", "color:var(--pd-text)", String(m.actualAge)));

  chip(hero, `Mục tiêu: ${m.targetAge}`, "var(--pd-ok)", "font-size:11px;font-weight:700");

  // Thanh trượt tuổi
  const track = h(body, "div", "position:relative;height:8px;background:var(--pd-card-2);border-radius:99px;margin:10px 0 14px");
  h(track, "div", "height:100%;width:75%;background:linear-gradient(90deg, var(--pd-t4) 0%, var(--pd-accent) 70%, var(--pd-t1) 100%);border-radius:99px");
  h(track, "div", "position:absolute;top:50%;left:75%;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:50%;background:var(--pd-text);border:3px solid var(--pd-accent)");

  const drivers = h(body, "div", "display:flex;flex-direction:column;gap:6px");
  const rows = [
    { name: "Tỷ lệ mỡ cơ thể", val: `${m.bodyFat}%`, sub: "Cần giảm < 20%", subTone: "var(--pd-warn)" },
    { name: "Số phút cường độ", val: `${m.intensityMin} / 150p`, sub: "Xuất sắc", subTone: "var(--pd-ok)" },
    { name: "Chỉ số BMI", val: String(m.bmi), sub: "Mục tiêu: 24.0", subTone: "var(--pd-muted)" },
  ];
  rows.forEach((r) => {
    const row = h(drivers, "div", "display:flex;align-items:center;justify-content:space-between;padding:5px 8px;background:var(--pd-card-2);border-radius:6px;font-size:11.5px");
    h(row, "span", "color:var(--pd-muted)", r.name);
    const vBox = h(row, "div", "font-weight:600;display:flex;align-items:center;gap:6px");
    mono(h(vBox, "span", "", r.val));
    h(vBox, "small", `font-size:10px;color:${r.subTone}`, r.sub);
  });
}

export const garminCaloriesWidget: WidgetDef = {
  type: "garmin-calories",
  title: "Calo bị đốt cháy (Calorie Split)",
  icon: "flame",
  desc: "Phân tách Calo Hoạt động và Calo Nghỉ ngơi kèm thanh phân đoạn kép",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-calories"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Calo bị đốt cháy (Calorie Split)"),
      icon: "flame",
      type: "CALORIE DUAL",
      sub: "Phân bổ Calo Hoạt động và Calo Nghỉ ngơi BMR",
      cls: "pdw-lp-garmin-cal",
    });

    return bindItems(
      body,
      "garmin-calories",
      c,
      ctx,
      () => paintCalories(body, SAMPLE_CALORIES_SPLIT),
      (items, today) => paintCalories(body, caloriesSplitModel(garminItems("garmin-calories", c, items), today))
    );
  },
};

export const garminStepsFlowWidget: WidgetDef = {
  type: "garmin-steps-flow",
  title: "Bước chân & Tích lũy trong ngày",
  icon: "footprints",
  desc: "Đường tích lũy bước trong ngày cắt qua vạch mục tiêu kèm chuỗi streak 7 ngày",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-steps-flow"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Bước chân & Tích lũy trong ngày"),
      icon: "footprints",
      type: "INTRADAY FLOW",
      sub: "Tiến trình bước tích lũy theo giờ kèm chuỗi hoàn thành 7 ngày",
      cls: "pdw-lp-garmin-steps-flow",
    });

    return bindItems(
      body,
      "garmin-steps-flow",
      c,
      ctx,
      () => paintStepsFlow(body, SAMPLE_STEPS_FLOW),
      (items, today) => paintStepsFlow(body, stepsFlowModel(garminItems("garmin-steps-flow", c, items), today))
    );
  },
};

export const garminStressWidget: WidgetDef = {
  type: "garmin-stress",
  title: "Mức độ căng thẳng cả ngày (All-Day Stress)",
  icon: "smile",
  desc: "Biểu đồ cột Stress 24h phân tầng 4 mức kèm phân bổ thời lượng",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-stress"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Mức độ căng thẳng cả ngày (All-Day Stress)"),
      icon: "smile",
      type: "24H STRESS",
      sub: "Điểm số căng thẳng và biểu đồ cột phân bố 24 giờ",
      cls: "pdw-lp-garmin-stress",
    });

    return bindItems(
      body,
      "garmin-stress",
      c,
      ctx,
      () => paintStress(body, SAMPLE_STRESS),
      (items, today) => paintStress(body, stressModel(garminItems("garmin-stress", c, items), today))
    );
  },
};

/* ---------- Nhóm 1 · phong cách "Bảng đo": số lớn + một câu + một biểu đồ tuần ---------- */
const CW = 260;
const CH = 90;

/** Hàng số chính: số + đơn vị bên trái, trạng thái bằng chữ bên phải, một dòng phụ bên dưới. */
function statHead(body: HTMLElement, value: string, unit: string, state: string, tone: string, sub: string): void {
  const top = h(body, "div", "display:flex;justify-content:space-between;align-items:baseline;gap:8px");
  const n = h(top, "div", "font-size:34px;font-weight:400;letter-spacing:-.03em;line-height:1.1;color:var(--pd-text);font-variant-numeric:tabular-nums", value);
  h(n, "span", "font-size:12px;letter-spacing:0;color:var(--pd-muted);margin-left:4px", unit);
  const st = h(top, "span", `display:inline-flex;align-items:center;gap:5px;font-size:12px;color:${tone};white-space:nowrap`);
  if (/^var\(--pd-(over|ok|warn|bad)\)$/.test(tone)) h(st, "span", `width:6px;height:6px;border-radius:50%;background:${tone};flex:none`);
  st.appendText(state);
  h(body, "div", "font-size:12px;color:var(--pd-muted);margin:2px 0 14px", sub);
}

function chart(body: HTMLElement): SVGSVGElement {
  return body.createSvg("svg", {
    attr: { viewBox: `0 0 ${CW} ${CH + 18}`, style: "width:100%;height:auto;display:block;overflow:visible" },
  });
}

function svgText(svg: SVGSVGElement, x: number, y: number, text: string, fill = "var(--pd-faint)", anchor = "middle"): void {
  const t = svg.createSvg("text", { attr: { x: x.toFixed(1), y: y.toFixed(1), "font-size": "10", fill, "text-anchor": anchor } });
  t.textContent = text;
}

/** Thang dọc [lo, hi] → toạ độ y, chừa 4px trên dưới. */
function yScale(lo: number, hi: number): (v: number) => number {
  const span = hi - lo || 1;
  return (v) => CH - 4 - ((v - lo) / span) * (CH - 8);
}

const xSlot = (n: number) => (i: number): number => (n > 1 ? (i * CW) / (n - 1) : CW);

function dashed(svg: SVGSVGElement, y: number, stroke = "var(--pd-accent)"): void {
  svg.createSvg("line", { attr: { x1: "0", x2: String(CW), y1: y.toFixed(1), y2: y.toFixed(1), stroke, "stroke-dasharray": "2 3" } });
}

/** Đường số liệu + chấm nhấn ở điểm mới nhất. */
function polyline(svg: SVGSVGElement, vals: number[], X: (i: number) => number, Y: (v: number) => number): void {
  if (!vals.length) return;
  svg.createSvg("polyline", {
    attr: { fill: "none", stroke: "var(--pd-text)", "stroke-width": "1.5", points: vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ") },
  });
  const last = vals.length - 1;
  svg.createSvg("circle", { attr: { cx: X(last).toFixed(1), cy: Y(vals[last]).toFixed(1), r: "3.5", fill: "var(--pd-accent)" } });
}

function band(svg: SVGSVGElement, Y: (v: number) => number, lo: number, hi: number): void {
  const top = Math.max(0, Y(hi));
  const bot = Math.min(CH, Y(lo));
  if (bot > top) svg.createSvg("rect", { attr: { x: "0", y: top.toFixed(1), width: String(CW), height: (bot - top).toFixed(1), fill: "var(--pd-text)", "fill-opacity": "0.05" } });
}

function paintVo2Max(body: HTMLElement, m: Vo2MaxModel): void {
  const [tLo, tHi] = m.tierRange;
  statHead(body, String(m.value), "ml/kg/phút", m.statusLabel, m.statusTone, `${m.sport} · ${m.fitnessAgeDesc.split(" · ")[0]}`);
  const hist = m.history.length ? m.history : [m.value];
  const svg = chart(body);
  const Y = yScale(Math.min(...hist, tLo) - 1, Math.max(...hist, tHi) + 1);
  const X = xSlot(hist.length);
  band(svg, Y, tLo, tHi);
  polyline(svg, hist, X, Y);
  svgText(svg, 0, CH + 14, `${hist.length - 1} ngày trước`, undefined, "start");
  svgText(svg, CW, CH + 14, "nay", undefined, "end");
}

function paintIntensityMinutes(body: HTMLElement, m: IntensityMinutesModel): void {
  const reached = m.totalMinutes >= m.goalMinutes;
  statHead(
    body,
    String(m.totalMinutes),
    `/ ${m.goalMinutes} phút tuần`,
    reached ? "Đạt mục tiêu" : `Còn ${m.goalMinutes - m.totalMinutes} phút`,
    reached ? "var(--pd-ok)" : "var(--pd-muted)",
    `Hôm nay ${m.todayMinutes} · Mạnh ${m.vigorousMinutes}×2 + Vừa ${m.moderateMinutes}`
  );
  // Biểu đồ cộng dồn: thấy ngày nào cắt vạch mục tiêu.
  const cum: number[] = [];
  m.daily.forEach((v) => { if (v != null) cum.push((cum[cum.length - 1] ?? 0) + v); });
  const svg = chart(body);
  const Y = yScale(0, Math.max(m.totalMinutes, m.goalMinutes) * 1.1);
  const X = xSlot(7);
  dashed(svg, Y(m.goalMinutes));
  polyline(svg, cum, X, Y);
  const cross = cum.findIndex((c) => c >= m.goalMinutes);
  if (cross >= 0) svgText(svg, X(cross), Y(cum[cross]) - 8, `đạt ${WEEKDAY[(cross + 1) % 7]}`, "var(--pd-accent)", cross === 6 ? "end" : "middle");
  for (let i = 0; i < 7; i++) svgText(svg, X(i), CH + 14, WEEKDAY[(i + 1) % 7], undefined, i === 0 ? "start" : i === 6 ? "end" : "middle");
}

function paintFloors(body: HTMLElement, m: FloorsModel): void {
  const hit = m.streak.filter(Boolean).length;
  const n = m.daily.length;
  statHead(
    body,
    String(m.floors),
    "tầng hôm nay",
    `${hit}/${n} ngày ≥ ${m.goal}`,
    hit === n ? "var(--pd-ok)" : "var(--pd-muted)",
    `Xuống ${m.floorsDescended} tầng · leo ≈ ${Math.round(m.metersAscended)} m`
  );
  const svg = chart(body);
  const vals = n ? m.daily : [m.floors];
  const Y = yScale(0, Math.max(...vals, m.goal) * 1.1);
  const bw = CW / vals.length;
  vals.forEach((v, i) => {
    const y = Y(v);
    svg.createSvg("rect", {
      attr: { x: (i * bw + 3).toFixed(1), y: y.toFixed(1), width: (bw - 6).toFixed(1), height: (CH - 4 - y).toFixed(1), fill: i === vals.length - 1 ? "var(--pd-accent)" : "var(--pd-t4)" },
    });
    svgText(svg, i * bw + bw / 2, CH + 14, m.days[i] ?? "");
  });
  dashed(svg, Y(m.goal));
}

function paintHrv(body: HTMLElement, m: HrvModel): void {
  statHead(body, String(m.lastNight), "ms", m.status, m.statusTone, `TB 7 đêm ${m.weeklyAvg} ms · dải chuẩn ${m.baselineLow}–${m.baselineHigh}`);
  const vals = m.nights.length ? m.nights : [m.lastNight];
  const svg = chart(body);
  const Y = yScale(Math.min(...vals, m.weeklyAvg) - 5, Math.max(...vals, m.weeklyAvg) + 5);
  const X = xSlot(vals.length);
  band(svg, Y, m.baselineLow, m.baselineHigh);
  dashed(svg, Y(m.weeklyAvg), "var(--pd-muted)");
  polyline(svg, vals, X, Y);
  vals.forEach((_, i) => svgText(svg, X(i), CH + 14, m.days[i] ?? "", undefined, i === 0 ? "start" : i === vals.length - 1 ? "end" : "middle"));
}

export const garminVo2MaxWidget: WidgetDef = {
  type: "garmin-vo2max",
  title: "VO2 Max khi chạy",
  icon: "activity",
  desc: "VO2 Max hiện tại, hạng thể lực Cooper và đường VO2 theo ngày so với dải của hạng",
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-vo2max"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "VO2 Max khi chạy"),
      icon: "activity",
      type: "VO2 MAX",
      sub: "Dung tích oxy tối đa & Thể lực tim mạch",
      cls: "pdw-lp-garmin-vo2",
    });

    return bindItems(
      body,
      "garmin-vo2max",
      c,
      ctx,
      () => paintVo2Max(body, SAMPLE_VO2_MAX),
      (items, today) => paintVo2Max(body, vo2MaxModel(garminItems("garmin-vo2max", c, items), today))
    );
  },
};

export const garminIntensityMinutesWidget: WidgetDef = {
  type: "garmin-intensity-minutes",
  title: "Số phút cường độ",
  icon: "zap",
  desc: "Tổng phút cường độ tuần (Mạnh tính ×2), đường cộng dồn T2–CN cắt vạch mục tiêu tuần",
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-intensity-minutes"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Số phút cường độ"),
      icon: "zap",
      type: "INTENSITY",
      sub: "Phút vận động Vừa (1x) & Mạnh (2x) trong tuần",
      cls: "pdw-lp-garmin-int",
    });

    return bindItems(
      body,
      "garmin-intensity-minutes",
      c,
      ctx,
      () => paintIntensityMinutes(body, SAMPLE_INTENSITY),
      (items, today) => paintIntensityMinutes(body, intensityMinutesModel(garminItems("garmin-intensity-minutes", c, items), today))
    );
  },
};

export const garminFloorsWidget: WidgetDef = {
  type: "garmin-floors",
  title: "Số tầng leo",
  icon: "trending-up",
  desc: "Số tầng leo hôm nay, cột 7 ngày gần nhất so với mốc mục tiêu mỗi ngày",
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-floors"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Số tầng leo"),
      icon: "trending-up",
      type: "FLOORS",
      sub: "Số tầng leo lên, đi xuống & Chuỗi 7 ngày",
      cls: "pdw-lp-garmin-floors",
    });

    return bindItems(
      body,
      "garmin-floors",
      c,
      ctx,
      () => paintFloors(body, SAMPLE_FLOORS),
      (items, today) => paintFloors(body, floorsModel(garminItems("garmin-floors", c, items), today))
    );
  },
};

export const garminHrvWidget: WidgetDef = {
  type: "garmin-hrv",
  title: "Biến thiên nhịp tim (HRV)",
  icon: "heart",
  desc: "HRV đêm qua, đường 7 đêm gần nhất so với trung bình tuần và dải chuẩn cá nhân",
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-hrv"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Biến thiên nhịp tim (HRV)"),
      icon: "heart",
      type: "HRV STATUS",
      sub: "Chỉ số đêm qua, TB 7 ngày & Dải baseline",
      cls: "pdw-lp-garmin-hrv",
    });

    return bindItems(
      body,
      "garmin-hrv",
      c,
      ctx,
      () => paintHrv(body, SAMPLE_HRV),
      (items, today) => paintHrv(body, hrvModel(garminItems("garmin-hrv", c, items), today))
    );
  },
};

export const garminFitnessAgeWidget: WidgetDef = {
  type: "garmin-fitness-age",
  title: "Tuổi thể chất & Thành phần cơ thể",
  icon: "heart-pulse",
  desc: "Tuổi thể chất, thanh trượt mục tiêu và 3 đòn bẩy cải thiện sức khỏe",
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  switchGroup: "special",
  data: garminCap("garmin-fitness-age"),
  hugContent: true,
  fields: [
    { key: "title", label: "Tiêu đề", type: "text" },
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = garminConfig(inst.config);
    const body = lifeCard(el, {
      title: str(c.title, "Tuổi thể chất & Thành phần cơ thể"),
      icon: "heart-pulse",
      type: "FITNESS AGE",
      sub: "Ước tính tuổi sinh học theo vận động và chỉ số cơ thể",
      cls: "pdw-lp-garmin-fit",
    });

    return bindItems(
      body,
      "garmin-fitness-age",
      c,
      ctx,
      () => paintFitnessAge(body, SAMPLE_FITNESS_AGE),
      (items, today) => paintFitnessAge(body, fitnessAgeModel(garminItems("garmin-fitness-age", c, items), today))
    );
  },
};

export const garminPackWidgets: WidgetDef[] = [
  garminBodyBatteryWidget,
  garminHypnogramWidget,
  garminReadinessWidget,
  garminTrainingStatusWidget,
  garminCaloriesWidget,
  garminStepsFlowWidget,
  garminStressWidget,
  garminFitnessAgeWidget,
  garminVo2MaxWidget,
  garminIntensityMinutesWidget,
  garminFloorsWidget,
  garminHrvWidget,
];
