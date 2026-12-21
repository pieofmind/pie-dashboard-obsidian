// #56 — kéo chọn một đoạn trên vùng vẽ (ngang hoặc dọc). Dùng chung cho mọi Kiểu có Thu phóng.
// `pick` đổi hai phần 0..1 của khung đo thành mức phóng (undefined = bỏ); `emit` nhận mức phóng khi thả chuột.

export interface DragSelectOpts {
  /** Kéo dọc (thanh ngang xếp dọc) thay vì kéo ngang. */
  vertical?: boolean;
  /** Phần tử đo kích thước trục (mặc định chính `host`) — vd thẻ SVG nằm trong thân thẻ. */
  measure?: () => { getBoundingClientRect(): DOMRect } | null | undefined;
}

/** Dưới ngưỡng này (px) coi là bấm chứ không phải kéo — để bấm-lọc-chéo trên hàng vẫn chạy. */
const DRAG_PX = 4;

export function attachDragSelect<T>(host: HTMLElement, pick: (f0: number, f1: number) => T | undefined, emit: (t: T) => void, opts: DragSelectOpts = {}): void {
  host.addClass("is-zoomable");
  const vertical = !!opts.vertical;
  const sel = host.createDiv({ cls: "pd-zoom-sel" });
  let start: number | null = null;
  let dragging = false;
  const pos = (e: PointerEvent) => (vertical ? e.clientY : e.clientX);
  const box = () => (opts.measure?.() ?? host).getBoundingClientRect();
  const frac = (x: number) => {
    const r = box();
    const [o, len] = vertical ? [r.top, r.height] : [r.left, r.width];
    return len ? (x - o) / len : 0;
  };
  const show = (x: number) => {
    const r = box();
    const hr = host.getBoundingClientRect();
    const [a, b] = [frac(start!), frac(x)].map((f) => Math.max(0, Math.min(1, f))).sort((p, q) => p - q);
    const [o, len, ho] = vertical ? [r.top, r.height, hr.top] : [r.left, r.width, hr.left];
    if (sel.isConnected === false) host.appendChild(sel); // paintCombo xoá sạch khung vẽ → gắn lại khung chọn
    sel.style.left = vertical ? "0" : `${o - ho + a * len}px`;
    sel.style.right = vertical ? "0" : "auto";
    sel.style.top = vertical ? `${o - ho + a * len}px` : "0";
    sel.style.bottom = vertical ? "auto" : "0";
    sel.style[vertical ? "height" : "width"] = `${(b - a) * len}px`;
    sel.addClass("is-active");
  };
  host.addEventListener("pointerdown", (e: PointerEvent) => {
    start = pos(e);
    dragging = false;
  });
  host.addEventListener("pointermove", (e: PointerEvent) => {
    if (start === null) return;
    if (!dragging && Math.abs(pos(e) - start) < DRAG_PX) return;
    if (!dragging) host.setPointerCapture?.(e.pointerId);
    dragging = true;
    show(pos(e));
  });
  host.addEventListener("pointerup", (e: PointerEvent) => {
    if (start === null) return;
    const out = dragging ? pick(frac(start), frac(pos(e))) : undefined;
    // Kéo xong thì nuốt cú click theo sau, để không kích hoạt lọc chéo trên hàng dưới con trỏ.
    if (dragging) host.addEventListener("click", (ev: Event) => ev.stopPropagation(), { capture: true, once: true });
    start = null;
    dragging = false;
    sel.removeClass("is-active");
    if (out !== undefined) emit(out);
  });
}
