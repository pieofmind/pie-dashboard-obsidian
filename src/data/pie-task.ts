import { vt } from "../i18n";
// S20.2 — Parser THUẦN cho token metadata Pie Tasks (cú pháp: TASKS.sample.md của plugin Pie
// Tasks 2.1.0). KHÔNG import "obsidian" — test được trong Node trần (scripts/verify-pie-task.mjs).
//
// Quyết định kiến trúc (đã chốt, xem story 20.2): MỞ RỘNG adapter `task` hiện có (native.ts),
// KHÔNG thêm `kind` mới. Module này chỉ cung cấp logic bóc token thuần; native.ts là nơi DUY NHẤT
// gọi Obsidian API (metadataCache) rồi truyền dữ liệu (đã đọc xong) vào đây.
//
// Tách 3 tầng — tránh một regex khổng lồ (dễ trượt #4 trong story):
//   1. parsePieTaskLine()      — tìm & bóc từng loại token khỏi 1 dòng, phần còn lại là title.
//   2. groupPieTaskHierarchy() — dùng position/parent (ListItemCache) để gộp việc con vào cha.
//   3. buildPieTaskRecord()    — ráp {status, done, ...token, lane?, subtasks?} cho 1 RawRecord.

/** Nhãn trạng thái hợp lệ (AC8) — token khớp ĐÚNG 1 trong các nhãn này mới ghi đè status suy từ
 *  checkbox. Token khác (không khớp) bị bỏ qua như status, nhưng vẫn có thể khớp quy tắc khác
 *  (vd `key: value` chung) hoặc rơi lại vào title nếu không nhận diện được gì cả. */
export const PIE_TASK_STATUS_LABELS = [
  "Đang chờ", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Đang làm", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Chờ duyệt", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Hoàn thành", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Chưa hoàn thành", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Không hoàn thành", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Tạm dừng", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Hủy", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Dự kiến", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Đã đóng", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Lỗi", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  // Nhãn còn lại trong LABELS của plugin Pie Tasks (bộ trạng thái 1Office) — thiếu thì token
  // dính lại trong title (TASKS.md thật dùng `Đang thực hiện`).
  "Đang thực hiện", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Đang đánh giá", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Mới", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Huỷ", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Đóng", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
  "Báo lỗi", // i18n-ignore: nhãn trạng thái Pie Tasks, khớp dữ liệu
] as const;

const STATUS_LABEL_SET = new Set<string>(PIE_TASK_STATUS_LABELS);

/** Kết quả bóc token của 1 dòng task (đã cắt phần checkbox `- [ ] ` phía trước). */
export interface ParsedTaskLine {
  /** Title sạch — đã bỏ hết token nhận diện được và bỏ `**` bao quanh. */
  title: string;
  /** Property bóc được từ token (KHÔNG chứa `due` — xem field `date` riêng bên dưới). */
  properties: Record<string, unknown>;
  /** `📅 YYYY-MM-DD` — undefined nếu dòng không có hạn. Chuỗi lấy thẳng từ văn bản, không qua
   *  Date/toISOString nên không dính bẫy múi giờ (guard verify:local-date). */
  date?: string;
}

/** Bóc token Pie Tasks khỏi phần văn bản SAU checkbox. Không đụng obsidian. */
export function parsePieTaskLine(text: string): ParsedTaskLine {
  let rest = text;
  const properties: Record<string, unknown> = {};
  let date: string | undefined;

  // ---- Tầng 1: token KHÔNG bọc backtick (bare emoji đầu dòng token) ----
  // 📅 YYYY-MM-DD — CHÚ Ý: theo đặc tả, token này KHÔNG bọc backtick (khác 👤/⏰).
  rest = rest.replace(/📅\s*(\d{4}-\d{2}-\d{2})/, (_m, d: string) => {
    date = d;
    return "";
  });
  // ✅ YYYY-MM-DD — ngày hoàn thành, đi kèm `- [x]`. Tách bạch khỏi 📅 (due).
  rest = rest.replace(/✅\s*(\d{4}-\d{2}-\d{2})/, (_m, d: string) => {
    properties.completed = d;
    return "";
  });
  // Cú pháp emoji của plugin Tasks: ⏳ ngày dự kiến làm, 🛫 ngày bắt đầu, ⏫🔼🔽🔺⏬ mức ưu tiên.
  rest = rest.replace(/⏳\s*(\d{4}-\d{2}-\d{2})/, (_m, d: string) => {
    properties.scheduled = d;
    return "";
  });
  rest = rest.replace(/🛫\s*(\d{4}-\d{2}-\d{2})/, (_m, d: string) => {
    properties.start = d;
    return "";
  });
  const PRIORITY: Record<string, string> = { "🔺": "highest", "⏫": "high", "🔼": "medium", "🔽": "low", "⏬": "lowest" };
  rest = rest.replace(/[🔺⏫🔼🔽⏬]/u, (e: string) => {
    properties.priority = PRIORITY[e];
    return "";
  });
  // 🔴 — ưu tiên cao, đánh dấu bằng sự hiện diện (không có mức trung bình/thấp trong đặc tả).
  rest = rest.replace(/🔴/, () => {
    properties.priority = true;
    return "";
  });

  // ---- Tầng 2: token BỌC backtick `...` — chỉ bóc token NHẬN DIỆN được, backtick lạ giữ nguyên
  //      (có thể là code thật trong title, không phải token Pie Tasks — an toàn, không mất dữ liệu). ----
  rest = rest.replace(/`([^`]*)`/g, (whole: string, inner: string) => {
    const s = inner.trim();

    // 👤 người phụ trách (nhiều người: "👤 An, Bình" — giữ nguyên chuỗi, không tách mảng).
    let m = s.match(/^👤\s*(.+)$/);
    if (m) {
      properties.assignee = m[1].trim();
      return "";
    }

    // ⏰ khung giờ — GIỮ NGUYÊN dấu nối (có thể là en-dash "–", KHÔNG được giả định ASCII "-").
    m = s.match(/^⏰\s*(.+)$/);
    if (m) {
      properties.time = m[1].trim();
      return "";
    }

    // Trạng thái — đúng 1 trong các nhãn hợp lệ (AC8: token KHÔNG khớp thì KHÔNG ghi đè status).
    if (STATUS_LABEL_SET.has(s)) {
      properties.status = s;
      return "";
    }

    // Tiến độ "NN%" → number.
    m = s.match(/^(\d{1,3})%$/);
    if (m) {
      properties.progress = Number(m[1]);
      return "";
    }

    // Quy tắc CHUNG: token dạng `khoá: giá trị` (next/output/id/owner/deadline/gtask/...) — giữ
    // property cùng tên khoá, KHÔNG liệt kê cứng danh sách (AC4). Khoá phải là 1 "từ" hợp lệ
    // (chữ/số/_/-, bắt đầu bằng chữ) để không nuốt nhầm câu văn thường có dấu ':'.
    m = s.match(/^([A-Za-z][\w-]*)\s*:\s*(.*)$/);
    if (m) {
      properties[m[1]] = m[2].trim();
      return "";
    }

    // Không nhận diện được → giữ nguyên (backtick lạ, có thể là inline code thật trong title).
    return whole;
  });

  // Inline field Dataview `[khoá:: giá trị]` → property cùng tên khoá.
  rest = rest.replace(/\[([A-Za-z][\w-]*)::\s*((?:\[\[[^\]]*\]\]|[^\]])*)\]/g, (_m, k: string, v: string) => {
    properties[k] = v.trim();
    return "";
  });

  // ---- Tầng 3: phần còn lại là title — gọn khoảng trắng rồi bỏ `**` bao quanh (nếu có). ----
  let title = rest.replace(/\s+/g, " ").trim();
  if (title.length > 4 && title.startsWith("**") && title.endsWith("**")) {
    title = title.slice(2, -2).trim();
  }

  return { title, properties, date };
}

/** Input mô tả 1 dòng list-item (đã lọc `task !== undefined` từ ListItemCache) — CHỈ dữ liệu
 *  thuần (số/boolean), native.ts chịu trách nhiệm đọc từ Obsidian rồi map sang shape này. */
export interface TaskLineRef {
  /** `position.start.line` của dòng. */
  line: number;
  /** `ListItemCache.parent` — dòng cha nếu >=0; âm nghĩa là KHÔNG có cha (mục gốc). */
  parent: number;
  done: boolean;
}

export interface TaskHierarchy {
  /** Tập dòng bị coi là CON — không được phát thành mục riêng (AC6). */
  childLines: Set<number>;
  /** Dòng CHA (gốc-cao-nhất của cả nhánh) → {subtasks, subtasksDone}. */
  counts: Map<number, { subtasks: number; subtasksDone: number }>;
}

/**
 * Gộp việc con thụt lề vào việc cha bằng `parent`/`line` của ListItemCache (AC6).
 * Đa cấp (con của con) đều gộp về CHA CAO NHẤT còn lại là task — vì CollectionItem không có
 * cây lồng, chỉ có số lượng phẳng (subtasks/subtasksDone).
 */
export function groupPieTaskHierarchy(items: TaskLineRef[]): TaskHierarchy {
  const byLine = new Map(items.map((it) => [it.line, it]));
  const childLines = new Set<number>();
  const counts = new Map<number, { subtasks: number; subtasksDone: number }>();

  for (const item of items) {
    let current = item;
    let topAncestor: TaskLineRef | null = null;
    const guard = new Set<number>([item.line]);
    while (current.parent >= 0) {
      const p = byLine.get(current.parent);
      if (!p || guard.has(p.line)) break; // chặn vòng lặp vô hạn (dữ liệu bất thường)
      guard.add(p.line);
      topAncestor = p;
      current = p;
    }
    if (topAncestor) {
      childLines.add(item.line);
      const c = counts.get(topAncestor.line) || { subtasks: 0, subtasksDone: 0 };
      c.subtasks += 1;
      if (item.done) c.subtasksDone += 1;
      counts.set(topAncestor.line, c);
    }
  }

  return { childLines, counts };
}

export interface BuildPieTaskRecordInput {
  /** Dòng sau khi cắt tiền tố checkbox `- [ ] `/`- [x] `. */
  text: string;
  /** Suy từ ký tự trong `[ ]`/`[x]` — nguồn sự thật cho `done` (AC7/AC8). */
  done: boolean;
  /** Tiêu đề `##` chứa dòng này (AC3) — undefined nếu không nằm dưới heading nào. */
  lane?: string;
  subtasks?: { total: number; done: number };
}

/**
 * Ráp {title, properties} cho 1 RawRecord từ 1 dòng task — điểm nối giữa parsePieTaskLine() và
 * phần "ngữ cảnh" (done/lane/subtasks) mà chỉ native.ts biết. Task trần không token (AC7) trả
 * đúng {status, done} như adapter cũ, không thừa property nào.
 */
export function buildPieTaskRecord(input: BuildPieTaskRecordInput): {
  title: string;
  properties: Record<string, unknown>;
} {
  const parsed = parsePieTaskLine(input.text);

  // AC8: status suy từ checkbox trước, token hợp lệ (nếu có) ghi đè sau qua spread.
  const properties: Record<string, unknown> = {
    status: input.done ? "xong" : "chưa", // i18n-ignore: giá trị trạng thái lưu trong dữ liệu
    done: input.done,
    ...parsed.properties,
  };

  if (parsed.date) properties.due = parsed.date; // AC2
  if (input.lane) properties.lane = input.lane; // AC3
  if (input.subtasks && input.subtasks.total > 0) {
    properties.subtasks = input.subtasks.total; // AC6
    properties.subtasksDone = input.subtasks.done;
  }

  const title = parsed.title || input.text.trim() || vt("(task rỗng)");
  return { title, properties };
}
