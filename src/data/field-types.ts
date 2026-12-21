// S10.1 (AD-11) — suy kiểu field từ dữ liệu + phép tính hợp lệ theo kiểu.
// Thuần, không phụ thuộc Obsidian API (guard verify:layering).
import type { CollectionItem, MeasureAgg } from "./source-types";
import { MEASURE_AGGS } from "./source-types";

/** Bốn kiểu field suy được TỪ GIÁ TRỊ (có bằng chứng thật). */
type ClassifiedType = "text" | "number" | "date" | "boolean";

/**
 * S15.3 — kiểu field, CỘNG THÊM `"unknown"`: cột TỒN TẠI trong dữ liệu (xuất hiện ở ít nhất
 * 1 item) nhưng KHÔNG CÓ item nào cho bằng chứng suy kiểu được (toàn null/rỗng trong mẫu đã
 * đọc). Đây là trạng thái thứ 3, tách bạch với "có kiểu" và "cột không tồn tại" (không có key
 * trong kết quả `inferPropTypes`) — KHÔNG được lẫn với `undefined` (nghĩa là CẢ BẢNG fieldTypes
 * chưa nạp xong, một tình huống khác hẳn, xem `aggsFor`).
 */
export type PropType = ClassifiedType | "unknown";

/** Khớp chuỗi ngày ISO `YYYY-MM-DD`, có/không phần giờ. */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * Suy kiểu MỘT giá trị. Thứ tự nhận diện quan trọng: boolean → date → number → text,
 * vì "2026-07-22" nếu kiểm number trước sẽ bị nhận nhầm (Number() parse được cả ngày dạng số âm lịch... không,
 * nhưng chuỗi số như "20260722" dễ trùng — kiểm ngày trước để an toàn).
 * `undefined` = bỏ qua (thiếu/null/chuỗi rỗng), không tính vào phiếu bầu kiểu.
 */
function detectType(value: unknown): ClassifiedType | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  if (typeof value === "boolean") return "boolean";
  if (value instanceof Date) return "date";
  if (typeof value === "string" && ISO_DATE_RE.test(value)) return "date";
  if (typeof value === "number" && Number.isFinite(value)) return "number";
  if (typeof value === "string" && Number.isFinite(Number(value))) return "number";
  return "text";
}

/** Trong 4 phiếu, kiểu nào có nhiều phiếu nhất thắng; bằng nhau (hoà) → "text" (an toàn nhất). */
function pickMajority(votes: Record<ClassifiedType, number>): ClassifiedType {
  const types: ClassifiedType[] = ["boolean", "date", "number", "text"];
  let winner: ClassifiedType = "text";
  let max = -1;
  let tie = false;
  for (const t of types) {
    if (votes[t] > max) {
      winner = t;
      max = votes[t];
      tie = false;
    } else if (votes[t] === max) {
      tie = true;
    }
  }
  return tie ? "text" : winner;
}

/**
 * Suy kiểu từng property trên tập item bằng cách bỏ phiếu đa số theo giá trị.
 * Obsidian property là động (không khai schema) nên phải suy từ dữ liệu thực tế.
 *
 * S15.3 — mẫu (200 dòng đầu, xem TYPE_SAMPLE_LIMIT ở config-modal.ts) là mẫu THIÊN LỆCH: cột
 * mới thêm muộn hoặc thưa dữ liệu có thể toàn null/rỗng trong mẫu dù CÓ tồn tại thật. "Không đủ
 * bằng chứng" KHÔNG ĐƯỢC đối xử như "không tồn tại" — track `seen` (key THẤY được, dù giá trị
 * không suy được kiểu) TÁCH RIÊNG khỏi `votes` (key CÓ bằng chứng suy kiểu). Field thấy nhưng
 * không phiếu nào → "unknown" (vẫn có mặt trong kết quả); field không thấy bao giờ → không có key.
 */
export function inferPropTypes(items: CollectionItem[]): Record<string, PropType> {
  const votes: Record<string, Record<ClassifiedType, number>> = {};
  const seen = new Set<string>();
  for (const item of items) {
    for (const [key, value] of Object.entries(item.properties ?? {})) {
      seen.add(key);
      const t = detectType(value);
      if (!t) continue;
      if (!votes[key]) votes[key] = { text: 0, number: 0, date: 0, boolean: 0 };
      votes[key][t] += 1;
    }
  }
  const result: Record<string, PropType> = {};
  for (const key of seen) {
    result[key] = votes[key] ? pickMajority(votes[key]) : "unknown";
  }
  return result;
}

// Các hàm dưới lọc trực tiếp từ MEASURE_AGGS (nguồn sự thật duy nhất, source-types.ts) —
// KHÔNG khai mảng literal tên phép tính ở đây (guard verify:agg-registry chặn bản sao).
function isDateAgg(a: MeasureAgg): boolean {
  return a === "count" || a === "count-distinct" || a === "min" || a === "max";
}
function isCategoricalAgg(a: MeasureAgg): boolean {
  return a === "count" || a === "count-distinct" || a === "percent-of-total";
}

/**
 * Danh sách phép tính có nghĩa cho một kiểu field.
 * - number: đủ 8 phép (toàn bộ MEASURE_AGGS).
 * - date: chỉ đếm + sớm nhất/muộn nhất (sum/avg/median vô nghĩa trên ngày).
 * - text/boolean: chỉ đếm + tỉ trọng.
 * - undefined/kiểu lạ: tập an toàn nhất, không cho phép tính số.
 */
/**
 * Tên field để gợi ý trong panel. Ưu tiên CỘT THẬT của nguồn đang bind (suy từ mẫu dữ liệu);
 * chưa nạp được thì tạm mượn property của vault. Không có cái này thì widget bind NocoDB vẫn
 * gợi ý property vault — chọn xong không khớp cột nào của bảng.
 */
export function suggestKeys(
  fieldTypes: Record<string, PropType> | undefined,
  vaultKeys: Iterable<string>
): string[] {
  const fromSource = fieldTypes ? Object.keys(fieldTypes) : [];
  return fromSource.length ? fromSource : [...vaultKeys];
}

export function aggsFor(type: PropType | undefined): MeasureAgg[] {
  if (type === "number") return [...MEASURE_AGGS];
  if (type === "date") return MEASURE_AGGS.filter(isDateAgg);
  if (type === "text" || type === "boolean") return MEASURE_AGGS.filter(isCategoricalAgg);
  // S15.3: "unknown" = field CÓ THẬT nhưng chưa đủ bằng chứng suy kiểu (khác `undefined` = CẢ
  // BẢNG fieldTypes chưa nạp xong) — không khoá, cho chọn mọi phép tính (máy không chắc thì
  // đừng khoá người dùng, quyết định sản phẩm giống `availableAggsFor` ở data-panel.ts).
  if (type === "unknown") return [...MEASURE_AGGS];
  return MEASURE_AGGS.filter((a) => a === "count");
}
