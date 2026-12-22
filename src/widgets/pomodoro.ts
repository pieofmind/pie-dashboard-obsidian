// Logic pomodoro — thuần, không DOM (registry nối nút + tick). Tách ra để test được.

import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

export interface PomodoroMode {
  id: "focus" | "short" | "long";
  label: string;
  minutes: number;
}

/** 3 chế độ chuẩn. `minutes` là mặc định; config có thể ghi đè (xem modeSeconds). */
export const POMODORO_MODES: PomodoroMode[] = [
  { id: "focus", label: "Pomodoro", minutes: 25 },
  { id: "short", label: vt("Nghỉ ngắn"), minutes: 5 },
  { id: "long", label: vt("Nghỉ dài"), minutes: 15 },
];

/** Giây → "MM:SS". Âm → 00:00 (không hiện số âm); quá 60 phút vẫn hiện phút thô. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

/** Đọc số phút từ config `time` ("MM:SS" hoặc "MM"). Không hợp lệ → null (dùng mặc định chế độ). */
export function parseMinutes(input: unknown): number | null {
  const str = toText(input).trim();
  if (!str) return null;
  const mm = Number(str.split(":")[0]);
  return Number.isFinite(mm) && mm > 0 ? Math.floor(mm) : null;
}

function positiveMin(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

/**
 * Số giây khởi tạo cho một chế độ, theo config widget.
 * Ưu tiên: setting riêng chế độ (focusMin/shortMin/longMin) > config.time (CHỈ áp cho focus —
 * đây là "thời gian làm việc" người dùng gõ) > mặc định 25/5/15.
 */
export function modeSeconds(id: PomodoroMode["id"], cfg: Record<string, unknown>): number {
  const def = POMODORO_MODES.find((m) => m.id === id) ?? POMODORO_MODES[0];
  const perModeKey = id === "focus" ? "focusMin" : id === "short" ? "shortMin" : "longMin";
  const perMode = positiveMin(cfg[perModeKey]);
  if (perMode !== null) return perMode * 60;
  if (id === "focus") {
    const fromTime = parseMinutes(cfg.time);
    if (fromTime !== null) return fromTime * 60;
  }
  return def.minutes * 60;
}

/**
 * Kiểu hiển thị theo config: không có `bg` → "none" (vòng đếm gốc); có ảnh → "top" (ảnh ở trên, mặc định)
 * hoặc "full" (ảnh phủ kín card) khi `photoStyle` = "full".
 */
export function photoMode(cfg: Record<string, unknown>): "none" | "top" | "full" {
  if (!toText(cfg.bg).trim()) return "none";
  return cfg.photoStyle === "full" ? "full" : "top";
}
