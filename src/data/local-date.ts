// S20.1 — Ngày theo LỊCH ĐỊA PHƯƠNG. File THUẦN, không đụng Obsidian/DOM.
//
// Nguyên 2026-07-24: lịch học tập đặt bài `due: 2026-07-22` vào ô ngày 23, bài ngày cuối tuần
// biến mất khỏi lưới. Nguyên nhân: `d.toISOString().slice(0,10)` quy về UTC, trong khi cột lịch
// dựng bằng nửa đêm GIỜ ĐỊA PHƯƠNG. Ở múi giờ phía đông UTC (VN = UTC+7):
//   local 2026-07-23 00:00+07  →  2026-07-22T17:00Z  →  "2026-07-22"   ← lùi 1 ngày
//
// Đây là lỗi "hiển thị sai mà không ai biết" — không lỗi, không rỗng, chỉ nằm nhầm ô.
// Guard `verify:local-date` cấm `toISOString().slice(0,10)` trong toàn `src/` để không tái diễn.

/** `YYYY-MM-DD` theo lịch địa phương của máy — KHÔNG quy về UTC. */
export function toLocalYmd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Phần đã qua (0–1) của năm/tháng/tuần (từ thứ Hai)/ngày chứa `d`. In % thì làm tròn XUỐNG: chưa hết kỳ thì chưa 100%. */
export function periodFraction(key: string, d: Date): number {
  const [y, m, day] = [d.getFullYear(), d.getMonth(), d.getDate()];
  const mon = day - ((d.getDay() + 6) % 7);
  const [from, to] =
    key === "day" ? [new Date(y, m, day), new Date(y, m, day + 1)]
    : key === "week" ? [new Date(y, m, mon), new Date(y, m, mon + 7)]
    : key === "month" ? [new Date(y, m, 1), new Date(y, m + 1, 1)]
    : key === "quarter" ? [new Date(y, m - (m % 3), 1), new Date(y, m - (m % 3) + 3, 1)]
    : [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
  return (d.getTime() - from.getTime()) / (to.getTime() - from.getTime());
}

/** Hôm nay theo lịch địa phương, dạng `YYYY-MM-DD`. */
export function todayLocalYmd(): string {
  return toLocalYmd(new Date());
}

/** `YYYY-MM-DD` của ngày cách hôm nay `offsetDays` (âm = quá khứ), theo lịch địa phương. */
export function offsetLocalYmd(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return toLocalYmd(d);
}
