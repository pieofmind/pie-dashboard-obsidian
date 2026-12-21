// Format số cho chart. Tách riêng để test được (chart-pack cần DOM/Obsidian nên không test thẳng).
//
// Bậc thang nghìn → triệu → tỷ. Bản cũ chỉ chia 1000 MỘT lần nên 5.339.058.170 hiện thành
// "5339058.2k" — Nguyên phát hiện 2026-07-23. Dạng gọn dùng chung mọi locale: dấu chấm thập phân + hậu tố K/M/B.

/** Bỏ ".0" thừa, dấu chấm thập phân. */
function trim(n: number, digits: number): string {
  return n.toFixed(digits).replace(/\.?0+$/, "");
}

/** Số đầy đủ kiểu en-US cho MỌI locale: "1,234,567.5". Mặc định 0–3 số lẻ; -0 → "0". */
export function formatEn(n: number, minFrac = 0, maxFrac = 3): string {
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-US", { minimumFractionDigits: minFrac, maximumFractionDigits: Math.max(minFrac, maxFrac) });
}

/** Số gọn: 999 · 1.5K · 2.5M · 117.8B. Không phải số → "0". */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  // Làm tròn 1 số lẻ rồi mới chọn bậc: 999 950 → "1M" chứ không "1000K".
  const r1 = (x: number) => Math.round(x * 10) / 10;
  if (abs >= 1e9 || r1(abs / 1e6) >= 1000) return sign + trim(abs / 1e9, 1) + "B";
  if (abs >= 1e6 || r1(abs / 1e3) >= 1000) return sign + trim(abs / 1e6, 1) + "M";
  if (abs > 999) return sign + trim(abs / 1e3, 1) + "K";
  return String(Math.round(n));
}

/** Số cho measure: giữ 1 số lẻ khi nhỏ (avg), gọn dần khi lớn. */
export function formatMeasure(n: number): string {
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) > 999) return formatCompact(n);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
