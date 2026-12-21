// Độ rộng tối đa vùng nội dung dashboard (như Hearth: là mức trần, màn hẹp hơn vẫn co lại). Hàm thuần, test trong Node.
export const CONTENT_WIDTH = { min: 700, max: 3840, dflt: 1600, step: 20 } as const;

/** Số px tối đa đã kẹp vào [min, max]; null = trải hết chiều ngang (mặc định, giữ như cũ). */
export function contentMaxWidth(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
  return Math.min(CONTENT_WIDTH.max, Math.max(CONTENT_WIDTH.min, Math.round(v)));
}
