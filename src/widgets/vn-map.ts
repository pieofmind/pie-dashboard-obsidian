import { vt } from "../i18n";
// Bản đồ Việt Nam 34 tỉnh/thành (sau sáp nhập 2025) cho Kiểu dáng "Bản đồ" của dc-tilemap: khớp tên tỉnh
// (mới, cũ, có/không dấu, viết tắt) → mã tỉnh mới, rồi gộp giá trị và chia 5 bậc nhiệt. Thuần, không DOM.

/** Mã ISO 3166-2 của tỉnh mang tên tỉnh mới → tên chính thức. Khớp khoá với VN_MAP_PATHS (vn-map-data.ts). */
export const VN_PROVINCES: Record<string, string> = {
  "VN-HN": vt("Hà Nội"), "VN-26": vt("Huế"), "VN-01": vt("Lai Châu"), "VN-71": vt("Điện Biên"), "VN-05": vt("Sơn La"), "VN-09": vt("Lạng Sơn"),
  "VN-13": vt("Quảng Ninh"), "VN-21": vt("Thanh Hóa"), "VN-22": vt("Nghệ An"), "VN-23": vt("Hà Tĩnh"), "VN-04": vt("Cao Bằng"),
  "VN-07": vt("Tuyên Quang"), "VN-02": vt("Lào Cai"), "VN-69": vt("Thái Nguyên"), "VN-68": vt("Phú Thọ"), "VN-56": vt("Bắc Ninh"),
  "VN-66": vt("Hưng Yên"), "VN-HP": vt("Hải Phòng"), "VN-18": vt("Ninh Bình"), "VN-25": vt("Quảng Trị"), "VN-DN": vt("Đà Nẵng"),
  "VN-29": vt("Quảng Ngãi"), "VN-30": "Gia Lai", "VN-34": vt("Khánh Hòa"), "VN-35": vt("Lâm Đồng"), "VN-33": vt("Đắk Lắk"),
  "VN-SG": vt("TP. Hồ Chí Minh"), "VN-39": vt("Đồng Nai"), "VN-37": vt("Tây Ninh"), "VN-CT": vt("Cần Thơ"), "VN-49": vt("Vĩnh Long"),
  "VN-45": vt("Đồng Tháp"), "VN-59": vt("Cà Mau"), "VN-44": "An Giang",
};

/** Tên tỉnh cũ (trước 1/7/2025), tên gọi khác và viết tắt của lưới ô cũ → mã tỉnh mới. */
const ALIASES: Record<string, string> = {
  "Hà Giang": "VN-07", "Yên Bái": "VN-02", "Bắc Kạn": "VN-69", "Bắc Cạn": "VN-69", "Vĩnh Phúc": "VN-68", "Hòa Bình": "VN-68",
  "Bắc Giang": "VN-56", "Thái Bình": "VN-66", "Hải Dương": "VN-HP", "Hà Nam": "VN-18", "Nam Định": "VN-18",
  "Quảng Bình": "VN-25", "Quảng Nam": "VN-DN", "Kon Tum": "VN-29", "Bình Định": "VN-30", "Ninh Thuận": "VN-34",
  "Đắk Nông": "VN-35", "Bình Thuận": "VN-35", "Phú Yên": "VN-33", "Bình Dương": "VN-SG", "Bà Rịa - Vũng Tàu": "VN-SG",
  "Vũng Tàu": "VN-SG", "Bà Rịa": "VN-SG", "Bình Phước": "VN-39", "Long An": "VN-37", "Sóc Trăng": "VN-CT",
  "Hậu Giang": "VN-CT", "Bến Tre": "VN-49", "Trà Vinh": "VN-49", "Tiền Giang": "VN-45", "Bạc Liêu": "VN-59",
  "Kiên Giang": "VN-44", "Thừa Thiên Huế": "VN-26", "Hồ Chí Minh": "VN-SG", "Sài Gòn": "VN-SG", "HCM": "VN-SG",
  "TPHCM": "VN-SG", "Đắc Lắc": "VN-33",
  // Mã ô của lưới 14 tỉnh cũ (dữ liệu đang ghi mã thay tên).
  HN: "VN-HN", HP: "VN-HP", ĐB: "VN-71", BN: "VN-56", QN: "VN-13", TH: "VN-21", NA: "VN-22", ĐN: "VN-DN", KH: "VN-34",
  BD: "VN-SG", VT: "VN-SG", CT: "VN-CT", CM: "VN-59",
};

/** Bỏ dấu, tiền tố "Tỉnh/TP/Thành phố", hậu tố "city", ký tự không chữ số. */
const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim()
    .replace(/^(tinh|tp\.?|thanh pho)\s*/, "").replace(/\s*city$/, "").replace(/[^a-z0-9]/g, "");

const INDEX: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const [code, name] of Object.entries(VN_PROVINCES)) m.set(norm(name), code).set(norm(code), code);
  for (const [name, code] of Object.entries(ALIASES)) m.set(norm(name), code);
  return m;
})();

/** Mã tỉnh mới cho một tên vùng (tên mới/cũ, có/không dấu, "TP.HCM", mã ISO); không phải tỉnh → null. */
export function provinceCode(region: string): string | null {
  const n = norm(region);
  return n ? INDEX.get(n) ?? null : null;
}

/** Bậc nhiệt 1..5 = ⌈v/max×5⌉ (kẹp). */
export function heatTier(v: number, max: number): number {
  return max > 0 ? Math.min(5, Math.max(1, Math.ceil((v / max) * 5))) : 1;
}
/** Bậc 1 (thấp) → --pd-t5 (nhạt) … bậc 5 (cao) → --pd-t1 (đậm). */
const TIER_COLORS = ["var(--pd-t5)", "var(--pd-t4)", "var(--pd-t3)", "var(--pd-t2)", "var(--pd-t1)"];
export const tierColor = (tier: number): string => TIER_COLORS[Math.min(5, Math.max(1, tier)) - 1];
/** Tỉnh không có dữ liệu: xám nhạt từ màu chữ phụ (thấy được ở mọi kiểu thẻ, không lấy từ mặt thẻ). */
export const NO_DATA_FILL = "color-mix(in srgb, var(--pd-muted) 16%, transparent)";

export interface ProvinceMap {
  values: Record<string, { v: number; text: string; tier: number }>;
  others: { label: string; value: number; text: string }[];
}

/** (vùng, số) → tổng theo tỉnh mới + bậc nhiệt; vùng không khớp tỉnh → `others` (lớn trước). */
export function provinceMap(entries: { region: string; v: number | null }[], fmt: (n: number | null) => string): ProvinceMap {
  const byCode = new Map<string, number>();
  const others = new Map<string, number>();
  for (const { region, v } of entries) {
    if (v === null) continue;
    const code = provinceCode(region);
    const target = code ? byCode : others;
    const key = code ?? region;
    target.set(key, (target.get(key) ?? 0) + v);
  }
  const mx = Math.max(0, ...byCode.values());
  const values: ProvinceMap["values"] = {};
  byCode.forEach((v, k) => (values[k] = { v, text: fmt(v), tier: heatTier(v, mx) }));
  return { values, others: [...others].map(([label, value]) => ({ label, value, text: fmt(value) })).sort((a, b) => b.value - a.value) };
}
