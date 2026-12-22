// Cầu nối giá trị field ↔ ô nhập trong form Sửa widget. Thuần, test riêng (config-modal cần
// Obsidian nên không test thẳng).
//
// Vì sao cần: field textarea "JSON" (vd link-list `items`) có thể mang MẢNG object trong config.
// Nếu hiển thị bằng String() thì mảng ra "[object Object],[object Object]" và lưu lại chuỗi rác
// đó ⇒ render JSON.parse thất bại ⇒ widget rỗng, trông như biến mất (Nguyên gặp 2026-07-23).

/** Giá trị config → chữ hiển thị trong ô. Mảng/object → JSON (2 space); còn lại → String. */
import { GROUP_LABEL, fieldGroup, slotRoleOf, type FieldMeta, type SlotRole } from "./widgets/prop-roles";
import { str } from "./data/json-read";
import { vt } from "./i18n";

export function displayFieldValue(cur: unknown): string {
  if (cur === undefined || cur === null) return "";
  if (typeof cur === "object") return JSON.stringify(cur, null, 2);
  return str(cur);
}

/**
 * Chữ trong ô textarea → giá trị đem lưu. JSON hợp lệ (mảng/object) → parse thành cấu trúc thật,
 * để lần mở sau hiển thị JSON đẹp thay vì chuỗi thô. KHÔNG phải JSON → giữ nguyên chuỗi (quote,
 * ghi chú, số trần… vẫn là text bình thường, không tự đổi kiểu bất ngờ).
 */
export function coerceTextareaValue(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed[0] !== "[" && trimmed[0] !== "{") return text;
  try {
    return JSON.parse(trimmed);
  } catch {
    return text;
  }
}

/**
 * S21.4 (AC5) — "visibleProps" là chuỗi ngăn phẩy `"status,due,owner"` (nhiều chỗ đọc bằng
 * stringList()/split(",") — xem src/registry.ts, src/views/*-view.ts). Điều khiển chọn NHIỀU chỉ
 * đổi CÁCH NHẬP; đọc khoan dung (chấp cả mảng, phòng cur đến từ nơi khác), nhưng LƯU lại LUÔN qua
 * stringifyCommaList() để giữ đúng định dạng cũ — KHÔNG migration, KHÔNG đổi sang mảng/JSON.
 * KHÔNG tự sắp lại theo bảng chữ cái — thứ tự trong chuỗi CÓ NGHĨA (thứ tự cột hiển thị).
 */
export function parseCommaList(cur: unknown): string[] {
  if (Array.isArray(cur)) return cur.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof cur !== "string" || !cur.trim()) return [];
  return cur.split(",").map((s) => s.trim()).filter(Boolean);
}

/** Mảng đã chọn (THỨ TỰ CÓ NGHĨA — xem parseCommaList ở trên) → chuỗi ngăn phẩy để lưu. */
export function stringifyCommaList(list: string[]): string {
  return list.join(",");
}

/** Một option cho dropdown chọn thuộc tính (S21.4 AC1/AC2/AC6). `stale=true` = giá trị đang lưu
 * KHÔNG còn trong cột thật của nguồn — vẫn phải hiện, đánh dấu rõ, KHÔNG được lặng lẽ bỏ. */
export interface PropertyDropdownOption {
  value: string;
  label: string;
  stale: boolean;
}

/**
 * S21.4 (AC2 — "điểm chết người") — `<select>` mà value hiện tại không nằm trong options thì
 * trình duyệt tự hiển thị option ĐẦU, người dùng bấm Lưu là cột bị đổi mà không ai bấm gì. Hàm
 * này LUÔN chèn `current` (nếu có) vào danh sách option — dù nó không còn trong `known` — nên giá
 * trị truyền cho <select> LUÔN khớp một option có thật, trình duyệt không bao giờ phải tự chọn
 * hộ. `known` giữ NGUYÊN thứ tự nhận vào (không sort) — đó là cột thật của nguồn (EntitySchema),
 * không phải quyết định của hàm này. AC6 — luôn có "(không chọn)" đứng đầu, field trống hợp lệ.
 */
export function propertyDropdownOptions(
  current: string,
  known: string[],
  /** ADR-0003 — ngữ nghĩa field của Entity: gắn nhãn nhóm + xếp cột đúng nhóm `slot` lên đầu (không ẩn cột nào). */
  meta?: { slot?: SlotRole; fields: Record<string, FieldMeta> }
): PropertyDropdownOption[] {
  const options: PropertyDropdownOption[] = [{ value: "", label: vt("(không chọn)"), stale: false }];
  const groupOf = (key: string): SlotRole | undefined => (meta?.fields[key] ? fieldGroup(meta.fields[key]) : undefined);
  const ordered = meta?.slot ? [...known.filter((k) => groupOf(k) === meta.slot), ...known.filter((k) => groupOf(k) !== meta.slot)] : known;
  for (const key of ordered) {
    const g = groupOf(key);
    options.push({ value: key, label: g ? `${key} · ${GROUP_LABEL[g]}` : key, stale: false });
  }
  if (current && !known.includes(current)) {
    options.push({ value: current, label: vt("{current} (không còn trong nguồn)", { current }), stale: true });
  }
  return options;
}

/**
 * Ô property để TRỐNG mà widget lại dùng tên mặc định cứng (placeholder = tên mặc định, vd `revenue`): nguồn không có cột đó
 * thì widget trống mà không ai biết vì sao. Trả `{ missing, suggest? }` để UI nói rõ + gợi ý cột đúng nhóm; `null` = không cần nói gì.
 * Bỏ qua ô trống-hợp-lệ ("trống = đếm", "tuỳ chọn") và ô không có tên mặc định — tránh báo sai.
 */
export function suggestForSlot(
  slot: { key: string; label: string; placeholder?: string; value: string },
  known: string[],
  meta: { fields: Record<string, FieldMeta> }
): { missing: string; suggest?: string } | null {
  const def = slot.placeholder?.trim();
  if (slot.value || !def || known.includes(def)) return null;
  if (/trống|tuỳ chọn/i.test(slot.label)) return null;
  const role = slotRoleOf(slot.key);
  const suggest = role ? known.find((k) => meta.fields[k] && fieldGroup(meta.fields[k]) === role) : undefined;
  return suggest ? { missing: def, suggest } : { missing: def };
}

export function nonEmpty(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}
