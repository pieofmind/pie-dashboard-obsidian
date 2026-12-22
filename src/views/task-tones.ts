import { vt } from "../i18n";
// Màu việc theo đúng logic plugin Pie Tasks (STATES / TONE / OWNER_TONE / hashInt trong pie-tasks/main.js),
// để Kanban và danh sách việc trên dashboard cùng màu với bảng Pie Tasks. Hàm thuần, test trong Node.

export type TaskState = "pending" | "doing" | "review" | "completed" | "notdone" | "fail" | "pause" | "cancel" | "expected" | "closed" | "over" | "open";

// Giá trị màu nằm ở biến CSS --pt-* (styles.css), chép đúng bảng STATES/TONE của Pie Tasks.
const STATES: TaskState[] = ["pending", "doing", "review", "completed", "notdone", "fail", "pause", "cancel", "expected", "closed", "over", "open"];
export const STATE_COLOR = Object.fromEntries(STATES.map((k) => [k, `var(--pt-st-${k})`])) as Record<TaskState, string>;
export const STATE_LABEL: Record<TaskState, string> = {
  pending: vt("Đang chờ"), doing: vt("Đang thực hiện"), review: vt("Đang đánh giá"), completed: vt("Hoàn thành"), notdone: vt("Chưa hoàn thành"),
  fail: vt("Không hoàn thành"), pause: vt("Tạm dừng"), cancel: vt("Hủy"), expected: vt("Dự kiến"), closed: vt("Đã đóng"), over: vt("Quá hạn"), open: vt("Chưa xử lý"),
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
const MATCH: Array<[RegExp, TaskState]> = [
  [/^(dang thuc hien|doing|in progress|active)$/, "doing"],
  [/^(dang danh gia|cho duyet|review)$/, "review"],
  [/^(dang cho|pending|waiting)$/, "pending"],
  [/^(hoan thanh|xong|done|completed)$/, "completed"],
  [/^(tam dung|paused?)$/, "pause"],
  [/^(huy|cancell?ed)$/, "cancel"],
  [/^(chua hoan thanh)$/, "notdone"],
  [/^(khong hoan thanh|failed?)$/, "fail"],
  [/^(du kien|expected)$/, "expected"],
  [/^(da dong|closed)$/, "closed"],
];
/** Trạng thái chữ (theo nhãn Pie Tasks hoặc tiếng Anh) → khoá STATES; không nhận ra = "open" (Chưa xử lý). */
export function taskState(status: unknown): TaskState {
  const s = fold(`${(status ?? "") as string}`);
  return MATCH.find(([re]) => re.test(s))?.[1] ?? "open";
}

const AVATAR_TONES = ["blue", "amber", "green", "steel", "purple", "pink", "teal", "orange", "burgundy"];
const OWNER_TONE: Record<string, string> = { Pie: "blue", "Nguyên": "ink", Claude: "claude" };
function hashInt(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
/** Màu nền ô người phụ trách, cùng công thức ownerTone của Pie Tasks. */
export function ownerColor(name: string): string {
  return `var(--pt-${OWNER_TONE[name] ?? AVATAR_TONES[hashInt(name) % AVATAR_TONES.length]})`;
}
/** Chữ cái đầu cho ô người (1 chữ như Pie Tasks hiển thị trên thẻ). */
export const ownerInitial = (name: string) => (name.trim()[0] ?? "?").toUpperCase();
export const ownersOf = (v: unknown): string[] => `${(v ?? "") as string}`.split(",").map((x) => x.trim()).filter(Boolean);

/** Bỏ emoji/ký hiệu đầu tên lane ("📅 Scheduled - Nguyên" → "Scheduled - Nguyên"), như laneName của Pie Tasks. */
export function laneLabel(raw: string): string {
  return raw.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s{2,}/g, " ").replace(/^[\s-]+/, "").trim() || raw;
}

/** Trạng thái của cột/lane theo tên ("Active" → đang làm, "Review" → chờ duyệt…), để gắn icon trước tên cột. */
export function laneState(name: string): TaskState {
  const s = fold(name);
  if (/^(backlog|ideas?|y tuong)/.test(s)) return "expected";
  if (/^(scheduled|todo|to do|len lich|ke hoach)/.test(s)) return "open";
  if (/^(active|now|dang lam)/.test(s)) return "doing";
  return taskState(s);
}

/** Hạn dạng YYYY-MM-DD so với hôm nay (YYYY-MM-DD) → đã trễ chưa. */
export const isLate = (due: unknown, today: string) => typeof due === "string" && /^\d{4}-\d{2}-\d{2}/.test(due) && due.slice(0, 10) < today;

// Icon trạng thái: bộ glyph 14px của Pie Squad (vòng 1.5 + phần tô theo tiến độ). Trạng thái Pie Squad không có
// (Đang chờ, Tạm dừng, Quá hạn, Đã đóng, Chưa hoàn thành) vẽ thêm cùng ngôn ngữ: vòng 1.5, ký hiệu bên trong nét 1.5.
const pie = (p: number) => {
  const a = 2 * Math.PI * p;
  return `M7,7 L7,3.5 A3.5,3.5 0 ${p > 0.5 ? 1 : 0},1 ${(7 + 3.5 * Math.sin(a)).toFixed(3)},${(7 - 3.5 * Math.cos(a)).toFixed(3)} Z`;
};
const RING = '<circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/>';
const LINE = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const DOTS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
  return `<circle cx="${(7 + 6 * Math.cos(a)).toFixed(3)}" cy="${(7 + 6 * Math.sin(a)).toFixed(3)}" r=".55" fill="currentColor"/>`;
}).join("");
const CHECK = '<circle cx="7" cy="7" r="6" fill="currentColor"/><path d="M10.951 4.249a.85.85 0 0 1 0 1.202l-5 5a.85.85 0 0 1-1.202 0l-2-2a.85.85 0 0 1 1.202-1.202L5.35 8.648l4.399-4.399a.85.85 0 0 1 1.202 0Z" fill="var(--background-primary)"/>';
const GLYPH: Record<TaskState, string> = {
  open: RING,                                                     // Pie Squad: todo
  expected: DOTS,                                                 // Pie Squad: backlog
  doing: `${RING}<path d="${pie(0.5)}" fill="currentColor"/>`,    // Pie Squad: in_progress
  review: `${RING}<path d="${pie(0.75)}" fill="currentColor"/>`,  // Pie Squad: in_review
  completed: CHECK,                                               // Pie Squad: done
  fail: `${RING}${LINE("M4.525 4.525 9.475 9.475")}`,             // Pie Squad: blocked
  cancel: `${RING}${LINE("M5 5 9 9M9 5 5 9")}`,                   // Pie Squad: cancelled
  pending: `${RING}${LINE("M7 4.2V7l1.9 1.3")}`,                  // mới: kim đồng hồ
  pause: `${RING}${LINE("M5.6 4.8v4.4M8.4 4.8v4.4")}`,            // mới: hai vạch dừng
  over: `${RING}${LINE("M7 4v3.4")}<circle cx="7" cy="9.7" r=".85" fill="currentColor"/>`, // mới: chấm than
  notdone: `${RING}<path d="${pie(0.25)}" fill="currentColor"/>`, // mới: tô 1/4 (làm dở)
  closed: `${RING}${LINE("M4.6 7h4.8")}`,                         // mới: gạch ngang
};
/** SVG icon trạng thái (màu = currentColor, đặt `color` ở phần tử chứa). */
export function stateIconSvg(k: TaskState): string {
  return `<svg class="pd-sti" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">${GLYPH[k]}</svg>`;
}
/** Gắn icon trạng thái vào `parent` (đầu dòng), tô màu trạng thái Pie Tasks. */
export function stateIcon(parent: HTMLElement, k: TaskState): SVGElement {
  const svg = new DOMParser().parseFromString(stateIconSvg(k).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '), "image/svg+xml").documentElement as unknown as SVGElement;
  svg.style.color = STATE_COLOR[k];
  parent.prepend(svg);
  return svg;
}
