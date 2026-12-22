import { vt } from "../i18n";
/* Lịch trong ngày — phần thuần (không DOM): đọc dòng "HH:MM việc" và tìm mục đang diễn ra. */

export interface RoutineRow {
  time: string; // "HH:MM"
  minutes: number; // phút từ 00:00
  label: string;
}

/** Mỗi dòng "HH:MM việc" (giờ 0–23). Dòng không có giờ hợp lệ bị bỏ. Sắp theo giờ. */
export function parseRoutine(text: string): RoutineRow[] {
  const rows: RoutineRow[] = [];
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*(\d{1,2}):(\d{2})\s*[-–—:]?\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 23 || min > 59) continue;
    rows.push({ time: `${String(h).padStart(2, "0")}:${m[2]}`, minutes: h * 60 + min, label: m[3] });
  }
  return rows.sort((a, b) => a.minutes - b.minutes);
}

/** Mục cuối cùng có giờ <= bây giờ; -1 nếu chưa tới mục đầu. */
export function currentRoutineIndex(rows: RoutineRow[], now: Date): number {
  const t = now.getHours() * 60 + now.getMinutes();
  let idx = -1;
  rows.forEach((r, i) => {
    if (r.minutes <= t) idx = i;
  });
  return idx;
}

export const SAMPLE_ROUTINE = [
  vt("06:00 Thức dậy"),
  vt("06:30 Tập thể dục"),
  vt("07:30 Ăn sáng"),
  vt("08:00 Làm việc sâu"),
  vt("12:00 Ăn trưa"),
  vt("13:30 Làm việc"),
  vt("17:30 Thời gian tự do"),
  vt("19:00 Đọc sách"),
  vt("21:30 Lên kế hoạch mai"),
  vt("22:30 Đi ngủ"),
].join("\n");
