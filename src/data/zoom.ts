// #56 (ADR-0012) — Thu phóng: một đoạn trục thời gian [from, to] (khoá mốc, gồm cả hai đầu) do người xem kéo chọn.
// Trạng thái tạm (ctx.tempZoom) — không ghi file. Hàm thuần, không DOM.

export interface ZoomRange {
  from: string;
  to: string;
}

/** Kéo từ phần `f0` đến `f1` (0..1 theo bề ngang) trên trục `keys` → đoạn mốc. undefined nếu chọn dưới 2 mốc. */
export function zoomFromDrag(keys: string[], f0: number, f1: number): ZoomRange | undefined {
  if (keys.length < 2) return undefined;
  const last = keys.length - 1;
  const at = (f: number) => Math.max(0, Math.min(last, Math.round(f * last)));
  const [a, b] = [at(f0), at(f1)].sort((x, y) => x - y);
  return b > a ? { from: keys[a], to: keys[b] } : undefined;
}

/** Giữ các hàng có khoá mốc nằm trong đoạn (khoá ngày/tháng so được theo chữ). */
export function sliceByZoom<T extends { dimension: string }>(rows: T[], zoom: ZoomRange): T[] {
  return rows.filter((r) => r.dimension >= zoom.from && r.dimension <= zoom.to);
}

/** Đoạn trục SỐ liên tục [min, max] (gồm cả hai đầu) — Scatter, Histogram. Không so chữ. */
export interface NumRange {
  min: number;
  max: number;
}

/** Mức phóng tạm của một Widget: đoạn mốc (trục thời gian) hoặc đoạn số (trục liên tục). */
export type Zoom = ZoomRange | NumRange;

/** Lọc theo loại: Widget đổi Kiểu giữa chừng có thể còn mức phóng của loại kia → bỏ qua, không crash. */
export const textZoom = (z: Zoom | undefined): ZoomRange | undefined => (z && "from" in z ? z : undefined);
export const numZoom = (z: Zoom | undefined): NumRange | undefined => (z && "min" in z ? z : undefined);

/** Kéo từ phần `f0` đến `f1` (0..1 của trục) trên đoạn [lo, hi] → đoạn số. undefined nếu trục không có độ rộng hoặc chọn dưới 1% độ rộng. */
export function zoomFromDragNum(lo: number, hi: number, f0: number, f1: number): NumRange | undefined {
  if (!(hi > lo)) return undefined;
  const at = (f: number) => lo + Math.max(0, Math.min(1, f)) * (hi - lo);
  const [a, b] = [at(f0), at(f1)].sort((x, y) => x - y);
  return b - a >= (hi - lo) * 0.01 ? { min: a, max: b } : undefined;
}

/** Giữ phần tử có giá trị số nằm trong đoạn (gồm hai đầu); giá trị null bị bỏ. */
export function sliceByNum<T>(items: T[], r: NumRange, get: (t: T) => number | null): T[] {
  return items.filter((t) => {
    const v = get(t);
    return v !== null && v >= r.min && v <= r.max;
  });
}

/** Phần bề ngang `f` của khung SVG (rộng `w`, lề trái `pl`, lề phải `pr`) → phần của vùng vẽ (0..1, có thể lố khi chạm lề). */
export const axisFrac = (f: number, w: number, pl: number, pr: number): number => (f * w - pl) / (w - pl - pr);
