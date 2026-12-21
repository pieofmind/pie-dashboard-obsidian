/**
 * #67 — Ngăn xếp Undo/redo khi sửa Dashboard: bản chụp trạng thái (danh sách widget) trước mỗi bước.
 * Hàm thuần, không mutate; giới hạn EDIT_HISTORY_LIMIT bước để không phình bộ nhớ.
 */

/** Số bước tối đa giữ ở mỗi phía (undo/redo). */
export const EDIT_HISTORY_LIMIT = 50;

/** `past`: bản chụp cũ → mới (cuối mảng = bước gần nhất); `future`: nhánh redo, cuối mảng = bước kế tiếp. */
export interface EditHistory<T> {
  readonly past: readonly T[];
  readonly future: readonly T[];
}

/** Kết quả một bước undo/redo: lịch sử mới + trạng thái cần ghi. */
export interface HistoryMove<T> {
  history: EditHistory<T>;
  state: T;
}

/** Lịch sử rỗng. */
export function emptyHistory<T>(): EditHistory<T> {
  return { past: [], future: [] };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const capped = <T>(list: readonly T[]): T[] => list.slice(Math.max(0, list.length - EDIT_HISTORY_LIMIT));

/** Ghi bản chụp TRƯỚC khi đổi; bước mới xoá nhánh redo. */
export function recordStep<T>(h: EditHistory<T>, before: T): EditHistory<T> {
  return { past: capped([...h.past, before]), future: [] };
}

/** Lùi một bước. Bỏ qua bản chụp trùng trạng thái hiện tại (bấm kéo rồi thả tại chỗ). Không còn bước → null. */
export function undoStep<T>(h: EditHistory<T>, current: T): HistoryMove<T> | null {
  const past = [...h.past];
  while (past.length && same(past[past.length - 1], current)) past.pop();
  const state = past.pop();
  if (state === undefined) return null;
  return { history: { past, future: capped([...h.future, current]) }, state };
}

/** Tiến một bước (sau undo). Không còn bước → null. */
export function redoStep<T>(h: EditHistory<T>, current: T): HistoryMove<T> | null {
  const future = [...h.future];
  const state = future.pop();
  if (state === undefined) return null;
  return { history: { past: capped([...h.past, current]), future }, state };
}

/** Phần của KeyboardEvent cần để nhận phím (test truyền object thường). */
export interface HistoryKey {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  target: EventTarget | { tagName?: string; isContentEditable?: boolean } | null;
}

/** Cmd/Ctrl+Z = undo, Cmd/Ctrl+Shift+Z = redo. Đang gõ trong ô nhập thì để trình duyệt undo chữ → null. */
export function historyKeyAction(evt: HistoryKey): "undo" | "redo" | null {
  if (!(evt.metaKey || evt.ctrlKey) || evt.altKey || evt.key.toLowerCase() !== "z") return null;
  const t = evt.target as { tagName?: string; isContentEditable?: boolean } | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return null;
  return evt.shiftKey ? "redo" : "undo";
}
