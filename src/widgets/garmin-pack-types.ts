import type { SeriesPoint } from "../data/garmin";
import { vt, weekdayShort } from "../i18n";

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
    { time: "00:32", label: vt("Giấc ngủ"), diff: "+44", tone: "var(--pd-t1)" },
    { time: "07:49", label: vt("Chạy bộ"), diff: "-14", tone: "var(--pd-t3)" },
    { time: "14:04", label: vt("Chợp mắt"), diff: "+13", tone: "var(--pd-t2)" },
    { time: "18:18", label: vt("Căng thẳng"), diff: "-8", tone: "var(--pd-t4)" },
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
  qualifier: vt("Kém (Poor)"),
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
  status: vt("Thấp"),
  advice: vt("Được cải thiện bằng cách chợp mắt"),
  factors: [
    { label: vt("Giấc ngủ"), status: vt("Thấp"), tagClass: "low", value: "57" },
    { label: vt("Trạng thái HRV"), status: vt("Cân bằng"), tagClass: "good", value: "70ms" },
    { label: vt("Giấc ngủ gần đây"), status: vt("Khá"), tagClass: "med" },
    { label: vt("Nhu cầu hồi phục"), status: vt("Trung bình"), tagClass: "med" },
    { label: vt("Tải luyện tập"), status: vt("Rất cao"), tagClass: "high", value: "90.2" },
    { label: vt("Căng thẳng gần đây"), status: vt("Trung bình"), tagClass: "med" },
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
  status: vt("Vượt xa (Overreaching)"),
  statusDesc: vt("Tải trọng tăng 13% trong 4 tuần qua · Cần thêm ngày hồi phục"),
  pointerPercent: 93,
  vo2Max: 45,
  vo2MaxBadge: vt("Tốt"),
  load: 90.3,
  loadBadge: vt("Rất cao"),
  hrvWeekly: 66,
  hrvWeeklyBadge: vt("Cân bằng"),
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
  qualifier: vt("Thư thái / Nghỉ ngơi"),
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
  sport: vt("Chạy bộ"),
  statusLabel: vt("Tốt"),
  statusTone: "var(--pd-ok)",
  fitnessAgeDesc: vt("Top 20% cùng lứa tuổi · Thể lực cao"),
  tierIndex: 3,
  tierName: vt("TỐT"),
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
  days: [0, 1, 2, 3, 4, 5, 6].map(weekdayShort),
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
  status: vt("Cân bằng"),
  statusTone: "var(--pd-ok)",
  baselineLow: 38,
  baselineHigh: 52,
  feedback: vt("HRV đêm qua nằm trong phạm vi cân bằng, cho thấy cơ thể đang phục hồi tốt."),
  nights: [62, 70, 68, 61, 66, 71, 70],
  days: [0, 1, 2, 3, 4, 5, 6].map(weekdayShort),
};

