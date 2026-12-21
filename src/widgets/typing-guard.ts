// Không vẽ lại widget khi người dùng đang gõ trong nó: vẽ lại sẽ xoá ô nhập + mất chữ đang gõ.
// Hoãn tới khi tiêu điểm rời widget, gộp mọi lần xin vẽ lại trong lúc gõ thành MỘT lần.

/** Phần tử đang có tiêu điểm nằm trong `root` và là ô nhập (input/textarea/select/contenteditable). */
export function isTypingIn(root: HTMLElement, active: Element | null = root.ownerDocument?.activeElement ?? null): boolean {
  if (!active || !root.contains(active)) return false;
  const el = active as HTMLElement;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

const PENDING = "pdTypingDeferred";

/** Chạy `run` khi tiêu điểm đã rời `root`. Gọi nhiều lần trong lúc gõ vẫn chỉ đăng ký một lần. */
export function deferUntilBlur(root: HTMLElement, run: () => void): void {
  if (root.dataset[PENDING]) return;
  root.dataset[PENDING] = "1";
  const onOut = (e: FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && root.contains(next)) return; // chuyển ô trong cùng widget → vẫn đang gõ
    root.removeEventListener("focusout", onOut);
    delete root.dataset[PENDING];
    run();
  };
  root.addEventListener("focusout", onOut);
}
