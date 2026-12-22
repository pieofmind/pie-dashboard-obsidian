// S9.4b (AD-10) — Date range hạng nhất.
// Hàm THUẦN (không DOM, không Obsidian): DataSpec.dateRange → cửa sổ thời gian
// cụ thể {from, to, buckets} để chart biết vẽ bao nhiêu mốc và lọc từ đâu.
import type { DateRange, DatePeriod } from "./source-types";
import { vt } from "../i18n";

export interface ResolvedDateRange {
  /** `null` = KHÔNG lọc (mọi thời điểm). */
  from: Date | null;
  to: Date;
  /** Số mốc theo `unit`. `0` = không giới hạn (chart tự suy từ dữ liệu). */
  buckets: number;
}

/** Thứ Hai của tuần chứa `d` (giữ nguyên giờ/phút — xem ghi chú múi giờ bên dưới). */
function mondayOf(d: Date): Date {
  const out = new Date(d);
  const dow = (out.getDay() + 6) % 7; // 0 = Thứ Hai
  out.setDate(out.getDate() - dow);
  return out;
}

/**
 * Giải `dateRange` thành cửa sổ cụ thể tính đến `now`.
 *
 * Quy ước: `{last: n}` là n MỐC TÍNH CẢ mốc hiện tại (7 ngày → from = now − 6 ngày),
 * giống cách người dùng đọc "7 ngày gần nhất". `from` được lùi về ĐẦU bucket xa nhất
 * (tuần → Thứ Hai, tháng → ngày 1) nhưng GIỮ NGUYÊN giờ trong ngày của `now`:
 * ép về nửa đêm địa phương sẽ nhảy lùi 1 ngày khi quy đổi sang UTC ở múi giờ dương.
 *
 * `undefined` hoặc `{all:true}` → `from = null` (không lọc). `n <= 0`/không hợp lệ → tối thiểu 1 mốc.
 */
/** Date → "YYYY-MM-DD" theo giờ ĐỊA PHƯƠNG (toISOString lệch 1 ngày ở múi giờ dương như VN). */
export function dayStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "YYYY-MM-DD" → Date (giữa trưa địa phương để đổi múi giờ không nhảy ngày). `null` nếu hỏng. */
export function parseDayStamp(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? "").trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Lưới ngày của 1 tháng để vẽ lịch. Tuần bắt đầu THỨ HAI; `null` = ô trống đầu tháng.
 * Luôn trả bội số 7 ô để lưới không vỡ.
 */
export function monthGrid(year: number, month1to12: number): Array<Date | null> {
  const first = new Date(year, month1to12 - 1, 1, 12);
  const lead = (first.getDay() + 6) % 7; // 0 = Thứ Hai
  const days = new Date(year, month1to12, 0).getDate();
  const cells: Array<Date | null> = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month1to12 - 1, d, 12));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const UNIT_LABEL: Record<DateGranularityLocal, string> = { day: vt("ngày", undefined, "unit"), week: vt("tuần", undefined, "unit"), month: vt("tháng", undefined, "unit") };
type DateGranularityLocal = "day" | "week" | "month";

/** Chữ hiện trên nút chọn phạm vi. */
const PERIOD_LABEL: Record<DatePeriod, string> = {
  day: vt("Ngày"), week: vt("Tuần"), month: vt("Tháng"), quarter: vt("Quý"), year: vt("Năm"),
};

/** Tuần/tháng/quý này và trước: nguyên câu để bản dịch đặt đúng trật tự từ. */
const NAMED_PERIOD: Record<"week" | "month" | "quarter", [string, string]> = {
  week: [vt("Tuần này"), vt("Tuần trước")], month: [vt("Tháng này"), vt("Tháng trước")], quarter: [vt("Quý này"), vt("Quý trước")],
};

export function rangeLabel(range: DateRange | undefined): string {
  if (!range || "all" in range) return vt("Tất cả");
  if ("period" in range) {
    const off = range.offset ?? 0;
    if (range.period === "day") return off === 0 ? vt("Hôm nay") : off === -1 ? vt("Hôm qua") : vt("{v0} ngày trước", { v0: -off });
    // Năm dùng "nay/ngoái" cho tự nhiên tiếng Việt.
    return range.period === "year"
      ? off === 0 ? vt("Năm nay") : off === -1 ? vt("Năm ngoái") : vt("{v0} năm trước", { v0: -off })
      : off === 0 || off === -1 ? NAMED_PERIOD[range.period][-off] : vt("{p} {v0} kỳ trước", { p: PERIOD_LABEL[range.period], v0: -off });
  }
  if ("last" in range) return vt("{last} {v1} gần nhất", { last: range.last, v1: UNIT_LABEL[range.unit] });
  const f = parseDayStamp(range.from);
  const t = parseDayStamp(range.to);
  if (!f || !t) return vt("Tất cả");
  const [a, b] = f <= t ? [f, t] : [t, f];
  const vn = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  return vn(a) === vn(b) ? vn(a) : `${vn(a)} – ${vn(b)}`;
}

/** Đầu kỳ chứa `d`, đã dịch `offset` kỳ (0 = kỳ này, -1 = kỳ trước). Tuần luôn từ Thứ Hai. */
function startOfPeriod(d: Date, period: DatePeriod, offset: number): Date {
  const y = d.getFullYear();
  const m = d.getMonth();
  if (period === "day") return new Date(y, m, d.getDate() + offset, 12);
  if (period === "week") {
    const back = (d.getDay() + 6) % 7; // Chủ Nhật = 0 → lùi về Thứ Hai
    return new Date(y, m, d.getDate() - back + offset * 7, 12);
  }
  if (period === "month") return new Date(y, m + offset, 1, 12);
  if (period === "quarter") return new Date(y, Math.floor(m / 3) * 3 + offset * 3, 1, 12);
  return new Date(y + offset, 0, 1, 12);
}

/** Cuối kỳ bắt đầu tại `start` (ngày cuối cùng NẰM TRONG kỳ). */
function endOfPeriod(start: Date, period: DatePeriod): Date {
  const y = start.getFullYear();
  const m = start.getMonth();
  const d = start.getDate();
  if (period === "day") return new Date(y, m, d, 12);
  if (period === "week") return new Date(y, m, d + 6, 12);
  if (period === "month") return new Date(y, m + 1, 0, 12);
  if (period === "quarter") return new Date(y, m + 3, 0, 12);
  return new Date(y, 11, 31, 12);
}

export function resolveDateRange(range: DateRange | undefined, now: Date): ResolvedDateRange {
  const to = new Date(now);
  if (!range || "all" in range) return { from: null, to, buckets: 0 };
  if ("period" in range) {
    const offset = range.offset ?? 0;
    const from = startOfPeriod(now, range.period, offset);
    // Kỳ NÀY (offset 0) cắt ở hôm nay — phần còn lại là tương lai, rỗng, hiện ra chỉ gây rối.
    // Kỳ TRƯỚC lấy trọn kỳ: "Tháng trước" phải kết thúc cuối tháng trước, không kéo tới hôm nay.
    const end = endOfPeriod(from, range.period);
    return { from, to: offset === 0 && end > to ? to : end, buckets: 0 };
  }
  if ("from" in range) {
    const f = parseDayStamp(range.from);
    const t = parseDayStamp(range.to);
    // Ngày hỏng → coi như không lọc: thà hiện đủ dữ liệu còn hơn lọc bừa theo mốc vô nghĩa.
    if (!f || !t) return { from: null, to, buckets: 0 };
    // Chọn ngược (kéo từ cuối về đầu) → tự đảo, không trả khoảng rỗng.
    return f <= t ? { from: f, to: t, buckets: 0 } : { from: t, to: f, buckets: 0 };
  }

  const raw = Math.floor(Number(range.last));
  const buckets = Number.isFinite(raw) && raw > 0 ? raw : 1;
  const back = buckets - 1;
  const from = new Date(now);
  if (range.unit === "month") {
    from.setDate(1);
    from.setMonth(from.getMonth() - back);
  } else if (range.unit === "week") {
    const monday = mondayOf(from);
    monday.setDate(monday.getDate() - back * 7);
    from.setTime(monday.getTime());
  } else {
    from.setDate(from.getDate() - back);
  }
  return { from, to, buckets };
}


/**
 * Đọc `DateRange` từ dữ liệu đã lưu (JSON). Đặt CẠNH rangeLabel/resolveDateRange vì cả ba phải
 * hiểu ĐÚNG cùng một tập dạng — thiếu một nhánh ở đây thì nút hiện "Tất cả" trong khi bộ lọc
 * vẫn đang chạy, người dùng thấy hai thứ mâu thuẫn.
 */
export function readRange(raw: unknown): DateRange | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (r.all === true) return { all: true };
  if (typeof r.period === "string" && ["day", "week", "month", "quarter", "year"].includes(r.period)) {
    // Cố tình BỎ QUA `toDate`/`weekStart` của bản cũ: giữ lại thì khoảng tính ra khác nhãn
    // đang hiện, mà nhãn mới không còn diễn tả chúng.
    return { period: r.period, offset: Number(r.offset) || 0 } as DateRange;
  }
  if (typeof r.from === "string" && typeof r.to === "string") return { from: r.from, to: r.to };
  if (typeof r.last === "number" && (r.unit === "day" || r.unit === "week" || r.unit === "month")) {
    return { last: r.last, unit: r.unit };
  }
  return undefined;
}

/** Một mục trong menu chọn phạm vi. `group` để menu chia cột, không thành danh sách dài dằng dặc. */
export interface DatePresetDef {
  group: string;
  label: string;
  range: DateRange;
}

/** Nhãn LUÔN lấy từ rangeLabel — một nguồn sự thật, menu và nút không thể ghi lệch nhau. */
function preset(group: string, range: DateRange): DatePresetDef {
  return { group, label: rangeLabel(range), range };
}

/** Preset cho menu chọn phạm vi ngày (đối chiếu Looker Studio). */
export const DATE_PRESETS: DatePresetDef[] = [
  preset(vt("Cơ bản"), { all: true }),
  preset(vt("Cơ bản"), { period: "day", offset: 0 }),
  preset(vt("Cơ bản"), { period: "day", offset: -1 }),
  preset(vt("Gần đây"), { last: 7, unit: "day" }),
  preset(vt("Gần đây"), { last: 14, unit: "day" }),
  preset(vt("Gần đây"), { last: 28, unit: "day" }),
  preset(vt("Gần đây"), { last: 30, unit: "day" }),
  preset(vt("Gần đây"), { last: 90, unit: "day" }),
  preset(vt("Kỳ này"), { period: "week", offset: 0 }),
  preset(vt("Kỳ này"), { period: "month", offset: 0 }),
  preset(vt("Kỳ này"), { period: "quarter", offset: 0 }),
  preset(vt("Kỳ này"), { period: "year", offset: 0 }),
  preset(vt("Kỳ trước"), { period: "week", offset: -1 }),
  preset(vt("Kỳ trước"), { period: "month", offset: -1 }),
  preset(vt("Kỳ trước"), { period: "quarter", offset: -1 }),
  preset(vt("Kỳ trước"), { period: "year", offset: -1 }),
];
