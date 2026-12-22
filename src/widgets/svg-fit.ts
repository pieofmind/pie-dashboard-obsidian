// Bộ khớp SVG chung cho mọi Kiểu hợp đồng. Nhiều Kiểu vẽ trên viewBox cố định (vd 300×168) rồi để SVG giãn
// `width:100%` → thẻ rộng 1256px phóng mọi thứ ×4: chữ trục 8.5 thành ~40px, nhãn chồng nhau, SVG cao quá thẻ.
// Sau khi Kiểu vẽ xong (và mỗi lần thẻ đổi cỡ): kẹp chiều cao SVG trong thẻ, giữ chữ gần cỡ thiết kế,
// ẩn nhãn cùng hàng chồng nhau. Kiểu đã vẽ theo kích thước thật (1 unit = 1px, vd combo) có scale 1 → không đổi.

/** Chữ được phóng/thu theo khung nhiều nhất trong khoảng này (lần cỡ thiết kế). */
export const TEXT_SCALE_MIN = 0.85;
export const TEXT_SCALE_MAX = 1.25;
/** Số chính (cỡ thiết kế từ HERO_FONT, vd % giữa đồng hồ) đi theo hình, tới HERO_SCALE_MAX lần. */
export const HERO_FONT = 18;
export const HERO_SCALE_MAX = 3;
const ROW_GAP = 2;
const MIN_SVG_H = 48;

/** Hệ số nhân cỡ chữ (đơn vị viewBox) để chữ hiện ra = cỡ thiết kế × clamp(scale). scale ≤ 0 = chưa đo → 1. */
export function textScale(scale: number, baseFont = 0): number {
  if (!(scale > 0)) return 1;
  const max = baseFont >= HERO_FONT ? HERO_SCALE_MAX : TEXT_SCALE_MAX;
  return Math.min(max, Math.max(TEXT_SCALE_MIN, scale)) / scale;
}

/** Nhãn cùng hàng: xét từ trái sang, giữ nhãn không chồng nhãn đã giữ trước đó (cách ít nhất ROW_GAP px). */
export function thinRow(boxes: Array<{ left: number; right: number }>): boolean[] {
  const keep = boxes.map(() => false);
  let lastRight = -Infinity;
  boxes
    .map((b, i) => ({ left: b.left, right: b.right, i })) // DOMRect: left/right là getter, spread ra rỗng
    .sort((a, b) => a.left - b.left)
    .forEach((b) => {
      if (b.left - lastRight < ROW_GAP) return;
      keep[b.i] = true;
      lastRight = b.right;
    });
  return keep;
}

const installed = new WeakSet<HTMLElement>();

/** Gắn bộ khớp vào khung vẽ của widget (một lần cho mỗi khung) và khớp ngay sau khi vẽ. */
export function fitChartSvgs(el: HTMLElement): void {
  // Không có DOM thật (gate dựng biểu đồ bằng phần tử giả) → không có gì để đo.
  if (typeof ResizeObserver === "undefined" || typeof requestAnimationFrame === "undefined" || typeof (el as { querySelectorAll?: unknown }).querySelectorAll !== "function") return;
  let queued = false;
  const run = () => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(() => {
      queued = false;
      if (el.isConnected) fitAll(el);
    });
  };
  run();
  if (installed.has(el)) return;
  installed.add(el);
  const ro = new ResizeObserver(() => (el.isConnected ? run() : ro.disconnect()));
  ro.observe(el);
}

function fitAll(el: HTMLElement): void {
  const host = el.closest<HTMLElement>(".pd-widget-body") ?? el;
  const padB = parseFloat(getComputedStyle(host).paddingBottom) || 0;
  const limit = host.getBoundingClientRect().bottom - padB;
  el.querySelectorAll<SVGSVGElement>("svg[viewBox]").forEach((svg) => fitOne(svg, limit));
}

const FIXED_H = ".pd-u-svg-118, .pd-u-svg-150, .pd-u-svg-96, .pd-u-svg-fluid";

function fitOne(svg: SVGSVGElement, limit: number): void {
  if (svg.getAttribute("preserveAspectRatio") === "none") return; // giãn méo có chủ đích — chữ không khớp được bằng cỡ
  const texts = Array.from(svg.querySelectorAll<SVGTextElement>("text"));
  const vb = svg.viewBox.baseVal;
  if (!texts.length || !vb || !vb.width || !vb.height) return;
  // Chiều cao gốc của SVG (trước lần kẹp nào) → đo lại từ đầu mỗi lần thẻ đổi cỡ.
  // SVG cỡ cố định (lớp .pd-u-svg-*): giữ nguyên chiều cao CSS, chỉ khớp cỡ chữ.
  const fixed = svg.matches(FIXED_H);
  if (!fixed) {
    if (svg.dataset.pdH0 === undefined) svg.dataset.pdH0 = svg.style.height;
    svg.style.height = svg.dataset.pdH0;
  }
  let r = svg.getBoundingClientRect();
  if (!r.width) return;
  if (!fixed && r.bottom > limit + 1) {
    svg.style.height = `${Math.max(MIN_SVG_H, Math.floor(limit - r.top))}px`;
    r = svg.getBoundingClientRect();
  }
  const scale = Math.min(r.width / vb.width, r.height / vb.height);
  texts.forEach((t) => {
    if (t.dataset.pdFs === undefined) t.dataset.pdFs = String(parseFloat(getComputedStyle(t).fontSize) || 0);
    const base = Number(t.dataset.pdFs);
    if (base) t.style.fontSize = `${(base * textScale(scale, base)).toFixed(2)}px`;
  });
  thinRows(texts);
}

/** Nhãn cùng toạ độ y (một hàng trục) chồng nhau sau khi đổi cỡ → ẩn bớt. */
function thinRows(texts: SVGTextElement[]): void {
  const rows = new Map<string, SVGTextElement[]>();
  texts.forEach((t) => {
    if (t.dataset.pdThin) {
      t.removeClass("pd-u-invisible");
      delete t.dataset.pdThin;
    }
    const y = t.getAttribute("y");
    if (y === null) return;
    rows.set(y, [...(rows.get(y) ?? []), t]);
  });
  rows.forEach((row) => {
    if (row.length < 2) return;
    const keep = thinRow(row.map((t) => t.getBoundingClientRect()));
    row.forEach((t, i) => {
      if (keep[i]) return;
      t.addClass("pd-u-invisible");
      t.dataset.pdThin = "1";
    });
  });
}
