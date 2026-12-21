/** Tên font gõ tay: chỉ chữ/số/khoảng trắng/_/-, ≤60 ký tự — chặn chèn CSS. Rỗng nếu không hợp lệ. */
export function safeFontName(v: unknown): string {
  const s = `${(v ?? "") as string}`.trim();
  return /^[\p{L}\p{N} _-]{1,60}$/u.test(s) ? s : "";
}
