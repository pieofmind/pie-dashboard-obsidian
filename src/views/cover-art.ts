import { hueRole } from "../widgets/chart-models";
/** Hue xoay vòng cho gallery (mỗi card một art khác). */
export const COVER_HUES = ["blue", "amber", "green", "red", "slate", "teal", "pink"];

/** Escape ký tự đặc biệt trước khi nội suy text vào chuỗi SVG (convention XSS). */
export function escapeSvgText(s: string): string {
  return s.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;"
  );
}

/**
 * Hue → token bảng màu của plugin. Trước đây art hardcode hex nên thẻ dự án / tile-row giữ
 * nguyên MỘT bảng màu bất kể dashboard đang dùng theme nào — lệch hẳn phần còn lại
 * (Nguyên 2026-07-23). Dùng var(--pd-*) thì art đổi theo từng theme.
 */

/** Màu gốc của hue (trang trí → Phân loại; hue lạ → accent của theme). */
function base(hue: string): string {
  return hueRole(hue);
}

/** Tối đi — giữ chiều sâu như bản cũ nhưng vẫn bám theme. */
function dark(hue: string, p: number): string {
  return `color-mix(in srgb, ${base(hue)} ${100 - p}%, #000)`;
}

/** Sáng lên — dùng cho đầu gradient. */
function light(hue: string, p: number): string {
  return `color-mix(in srgb, ${base(hue)} ${100 - p}%, #fff)`;
}

/**
 * Đánh dấu `.pd-cover-host` từ `el` (khung vừa nhận coverArt) lên tới thân thẻ: CSS bỏ lớp tối ::after / scrim của
 * khung đang hiện art giữ chỗ (thay `:has(.pdw-cover-svg)` mà bot duyệt Obsidian cấm). Gọi ngay sau khi chèn coverArt.
 */
export function markCoverHost(el: HTMLElement): void {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    n.addClass("pd-cover-host");
    if (n.hasClass("pd-widget-body")) return;
  }
}

/**
 * Art cover theo hue (khi chưa có ảnh thật) — trả chuỗi SVG lấp đầy khung.
 * Màu đặt qua thuộc tính `style` chứ không phải presentation attribute: `var()`/`color-mix()`
 * chỉ được phân giải khi đi qua CSS.
 */
export function coverArt(hue: string, uid: string): string {
  // uid có thể đến từ vault (path/title) — whitelist ký tự an toàn cho attribute id.
  const id = `ca-${String(uid).replace(/[^A-Za-z0-9_-]/g, "-")}`;
  const svg = (defs: string, body: string) =>
    `<svg class="pdw-cover-svg" viewBox="0 0 300 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;
  const lg = (a: string, b: string, diag = false) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="${diag ? 1 : 0}" y2="1"><stop offset="0" style="stop-color:${a}"/><stop offset="1" style="stop-color:${b}"/></linearGradient>`;
  const bg = `<rect width="300" height="100" fill="url(#${id})"/>`;
  const fill = (c: string, extra = "") => `style="fill:${c}${extra}"`;

  switch (hue) {
    case "amber":
      return svg(
        lg(light(hue, 12), dark(hue, 45), true),
        `${bg}<g stroke="#fff" stroke-opacity="0.16" fill="none"><path d="M0 33H300M0 66H300M60 0V100M120 0V100M180 0V100M240 0V100"/></g><rect x="70" y="38" width="52" height="26" rx="4" fill="#fff" opacity="0.30"/><rect x="134" y="22" width="40" height="58" rx="4" fill="#fff" opacity="0.22"/>`
      );
    case "green":
      return svg(
        lg(light(hue, 8), dark(hue, 55)),
        `${bg}<path d="M0 100 L70 42 L120 80 L180 34 L240 76 L300 46 V100Z" ${fill(dark(hue, 62), ";opacity:0.8")}/><path d="M0 100 L60 66 L130 88 L210 60 L300 82 V100Z" ${fill(dark(hue, 74))}/>`
      );
    case "red":
      return svg(
        lg(light(hue, 6), dark(hue, 52), true),
        `${bg}<path d="M0 54 Q75 32 150 54 T300 54 V100 H0Z" ${fill(dark(hue, 34), ";opacity:0.6")}/><path d="M0 70 Q75 50 150 70 T300 70 V100 H0Z" ${fill(dark(hue, 58))}/>`
      );
    case "slate":
      return svg(
        lg(light(hue, 10), dark(hue, 50), true),
        `${bg}<g ${fill("var(--pd-accent)", ";opacity:0.85")}><circle cx="60" cy="34" r="5"/><circle cx="120" cy="62" r="5"/><circle cx="185" cy="30" r="5"/><circle cx="245" cy="64" r="5"/></g><g stroke="#fff" stroke-opacity="0.22" fill="none"><path d="M60 34 L120 62 L185 30 L245 64"/></g>`
      );
    case "teal":
      return svg(
        lg(light(hue, 6), dark(hue, 52), true),
        `${bg}<g fill="none" stroke="#fff" stroke-opacity="0.22"><circle cx="150" cy="50" r="20"/><circle cx="150" cy="50" r="36"/><circle cx="150" cy="50" r="52"/></g>`
      );
    case "pink":
      return svg(
        lg(light(hue, 4), dark(hue, 50), true),
        `${bg}<g fill="#fff" opacity="0.22"><circle cx="62" cy="48" r="22"/><circle cx="106" cy="36" r="10"/><circle cx="220" cy="62" r="28"/></g><path d="M0 84 Q72 54 142 76 T300 62 V100 H0Z" ${fill(dark(hue, 62), ";opacity:0.74")}/>`
      );
    default: // blue
      return svg(
        lg(light(hue, 8), dark(hue, 58)),
        `${bg}<circle cx="256" cy="26" r="15" ${fill("var(--pd-accent)", ";opacity:0.92")}/><g ${fill(dark(hue, 66), ";opacity:0.55")}><rect x="20" y="56" width="18" height="34"/><rect x="48" y="44" width="18" height="46"/><rect x="76" y="62" width="18" height="28"/><rect x="104" y="38" width="18" height="52"/></g><path d="M0 80 Q75 62 150 74 T300 70 V100 H0Z" ${fill(dark(hue, 70))}/>`
      );
  }
}
