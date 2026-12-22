import { prependSvgMarkup } from "../svg-markup";
import { h, icon } from "./life-kit";
import { coverArt, markCoverHost } from "../views/cover-art";
import { POMODORO_MODES, formatClock, modeSeconds, type PomodoroMode } from "./pomodoro";
import { vt } from "../i18n";

/* Pomodoro có ảnh — pomoHTML() của "Pie Dashboard - Student Life OS.html" (.pomo). Bật khi widget có `bg`.
   Hai kiểu:
   - "top"  (mặc định): ảnh nằm trên, 3 chế độ + số + nút bên dưới — đúng như prototype HIỂN THỊ thật
     (`.pomo>*{position:relative}` đè `position:absolute` của .pomo-bg nên ảnh không tràn nền).
   - "full": ảnh phủ kín card, chữ trắng — đúng như README của prototype mô tả.
   Style chép nguyên prototype (inline). */

export type PomodoroPhotoLayout = "top" | "full";

const PILL = "font:inherit;font-size:11px;line-height:normal;height:auto;padding:4px 12px;border:0;border-radius:99px;box-shadow:none;cursor:pointer";
/** Màu theo kiểu. "full" luôn nằm trên ảnh tối → trắng cứng như prototype. "top" nằm trên nền card →
    dùng màu chữ của theme (nền tối ra đúng trắng/xám của prototype, nền sáng vẫn đọc được). */
const INK: Record<PomodoroPhotoLayout, { text: string; off: string; on: string; ic: string }> = {
  full: { text: "#fff", off: "background:rgba(255,255,255,.14);color:#fff", on: "background:#fff;color:#111", ic: "color:#fff;background:rgba(255,255,255,.16)" },
  top: {
    text: "var(--pd-text)",
    off: "background:color-mix(in srgb,var(--pd-text) 14%,transparent);color:var(--pd-text)",
    on: "background:var(--pd-text);color:var(--background-primary)",
    ic: "color:var(--pd-text);background:color-mix(in srgb,var(--pd-text) 16%,transparent)",
  },
};

/**
 * `imgUrl` = URL ảnh đã resolve; null (không tìm thấy ảnh trong vault) → nền cover-art.
 * Trả hàm dọn timer (mọi interval phải dừng khi widget bị gỡ / render lại).
 */
export function renderPomodoroPhoto(el: HTMLElement, c: Record<string, unknown>, imgUrl: string | null, seed: string, layout: PomodoroPhotoLayout): () => void {
  el.addClass("pdw", "pdw-lp", "pdw-lp-pomo-photo");
  const ink = INK[layout];
  const root = h(el, "div", `position:relative;flex:1;border-radius:var(--pd-radius);overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;padding:18px 16px${layout === "full" ? ";min-height:220px" : ""}`);

  // Ảnh: "full" = lớp nền tuyệt đối; "top" = khối 3:2 trên cùng (ảnh mẫu của prototype là 600×400).
  const photo = h(root, "div", layout === "full" ? "position:absolute;inset:0" : "position:relative;width:100%;aspect-ratio:3/2;flex:0 0 auto;overflow:hidden", undefined, `pdw-pomo-photo-${layout}`);
  const art = () => {
    prependSvgMarkup(photo, coverArt("slate", seed));
    photo.querySelector("svg")?.addClass("pd-u-svg-full");
    markCoverHost(photo);
  };
  if (imgUrl) {
    const img = h(photo, "img", "width:100%;height:100%;object-fit:cover;display:block;filter:var(--pd-img-filter)");
    // URL chết / file hỏng → nền vẽ sẵn như khi không tìm thấy ảnh.
    img.onerror = () => {
      img.remove();
      art();
    };
    img.src = imgUrl;
    img.alt = "";
  } else {
    art();
  }
  // = brightness(.5) của prototype. Lớp phủ riêng vì --pd-img-filter có thể là `none`, ghép với brightness() là CSS sai → mất tối, chữ trắng không đọc được.
  h(photo, "div", "position:absolute;inset:0", undefined, "pdw-photo-scrim pdw-photo-scrim--pomo");

  const layer = "position:relative;z-index:1";
  const modes = h(root, "div", `${layer};display:flex;gap:5px;flex-wrap:wrap;justify-content:center`);
  const big = h(root, "div", `${layer};font-size:46px;font-weight:800;letter-spacing:-.02em;color:${ink.text};line-height:1`, undefined, "pdw-lp-mono");
  const ctl = h(root, "div", `${layer};display:flex;align-items:center;gap:12px`);
  const startBtn = h(ctl, "button", `font:inherit;font-size:13px;font-weight:700;line-height:normal;height:auto;padding:9px 34px;border:0;border-radius:99px;box-shadow:none;cursor:pointer;${ink.on}`);
  const resetBtn = h(ctl, "button", `width:34px;height:34px;padding:0;border:0;border-radius:50%;box-shadow:none;display:grid;place-items:center;cursor:pointer;${ink.ic}`);
  resetBtn.setAttribute("aria-label", vt("Đặt lại"));
  icon(resetBtn, "rotate-ccw", 15);

  let modeId: PomodoroMode["id"] = "focus";
  let total = modeSeconds(modeId, c);
  let remaining = total;
  let running = false;
  let timer: number | null = null;
  const pills = POMODORO_MODES.map((m) => {
    const b = h(modes, "button", "", m.label);
    b.onclick = () => setMode(m.id);
    return b;
  });

  const stopTimer = () => {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };
  const paint = () => {
    big.setText(formatClock(remaining));
    startBtn.setText(running ? vt("Tạm dừng") : remaining < total ? vt("Tiếp tục") : vt("Bắt đầu"));
    pills.forEach((b, i) => {
      const on = POMODORO_MODES[i].id === modeId;
      b.setAttribute("style", `${PILL};${on ? `${ink.on};font-weight:600` : `${ink.off};font-weight:400`}`);
      b.setAttribute("aria-pressed", String(on));
    });
  };
  const setMode = (id: PomodoroMode["id"]) => {
    stopTimer();
    running = false;
    modeId = id;
    total = modeSeconds(id, c);
    remaining = total;
    paint();
  };
  const tick = () => {
    remaining -= 1;
    if (remaining <= 0) {
      // Hết giờ: dừng và nạp lại đủ thời gian (như pomoToggle của prototype).
      stopTimer();
      running = false;
      remaining = total;
    }
    paint();
  };
  startBtn.onclick = () => {
    if (running) {
      stopTimer();
      running = false;
    } else {
      running = true;
      timer = window.setInterval(tick, 1000);
    }
    paint();
  };
  resetBtn.onclick = () => setMode(modeId);
  paint();
  return stopTimer;
}
