import { OTHER_LABEL } from "../data/label-colors";
import type { AggRow } from "../data/query";
import type { Measure } from "../data/source-types";
import { displayLabel } from "../data/data-panel";
import { str as toText } from "../data/json-read";

/* ---------- Màu theo Vai trò (ADR-0011) — chart chỉ gọi ô của Theme, không gọi tên sắc ---------- */

/** Ô Theme cho ô cấu hình "Màu nhấn": Nhấn hoặc một ô Phân loại. */
export const ACCENT_ROLES = ["accent", "c1", "c2", "c3", "c4", "c5"] as const;
export type AccentRole = (typeof ACCENT_ROLES)[number];

/** Cấu hình cũ lưu tên sắc → ô Theme gần nhất (không trùng nhau); lạ/thiếu → Nhấn. */
const LEGACY_ACCENT: Record<string, AccentRole> = { teal: "c1", blue: "c2", amber: "c3", purple: "c4", pink: "c5" };
export function accentRole(v: unknown): AccentRole {
  if (typeof v !== "string") return "accent";
  if ((ACCENT_ROLES as readonly string[]).includes(v)) return v as AccentRole;
  return LEGACY_ACCENT[v] ?? "accent";
}
export const roleVar = (role: string): string => `var(--pd-${role})`;

/** Thang dữ liệu: phần tử thứ `i` trong `n` có thứ tự → t1 (đậm) … t5 (nhạt); quá 5 gộp t5. */
export function scaleColor(i: number, n: number): string {
  const k = n <= 1 ? 0 : n <= 5 ? Math.round((i * 4) / (n - 1)) : Math.min(i, 4);
  return roleVar(`t${Math.min(k, 4) + 1}`);
}

/** Phân loại: 4 nhóm đầu c1…c4; nhóm "Khác" và mọi nhóm từ thứ 5 trở đi (phần còn lại) là c5 xám. */
export function categoryColor(i: number, label?: string): string {
  return roleVar(label === OTHER_LABEL || i >= 4 ? "c5" : `c${i + 1}`);
}

/** Series (measure): 1 = Nhấn; 2 = đậm/nhạt cùng Thang (t1/t3); từ 3 trở lên mới dùng Phân loại. */
export function seriesColor(i: number, n: number): string {
  if (n <= 1) return roleVar("accent");
  if (n === 2) return roleVar(i === 0 ? "t1" : "t3");
  return categoryColor(i);
}

/** Màu TRANG TRÍ người dùng/dữ liệu đặt bằng tên sắc (tile, bìa, nhãn) → ô Phân loại. KHÔNG ra Trạng thái:
 *  tên sắc không mang nghĩa tốt/xấu. Một map duy nhất cho mọi widget/view. */
const HUE_ROLE: Record<string, string> = {
  accent: "accent", blue: "c1", teal: "c2", green: "c2", cyan: "c2", amber: "c3", yellow: "c3", orange: "c3",
  purple: "c4", pink: "c4", red: "c4", slate: "c5", gray: "c5", grey: "c5",
};
export function hueRole(name: unknown, fallback = "accent"): string {
  return roleVar(HUE_ROLE[toText(name).toLowerCase()] ?? fallback);
}

/* ============================================================
   S9.3 (AD-10) — view-model cho gauge + rings.
   Hàm THUẦN (không DOM, không Obsidian): nhận AggRow[] từ aggregate()
   + config widget → model để render. Back-compat: chưa cấu hình nguồn
   (rows rỗng) thì đọc field ad-hoc cũ (value/target, ringsJson).
   ============================================================ */

/**
 * S18.3 (AD-12 R14) — `value`/`percent` có thể `null` khi measure nguồn là `percent-of-total` và
 * mẫu số toàn cục (tổng dataset) = 0 (`AggRow.values` giờ `Array<number|null>`, xem `query.ts`).
 * Caller (chart-pack.ts) PHẢI hiện "—" cho `null`, KHÔNG được `?? 0`/`finite()` — làm vậy sẽ âm
 * thầm hoá "không xác định" thành "0%" giả (đúng lỗi AC3 story cấm).
 */
export interface GaugeModel {
  value: number | null;
  target: number;
  percent: number | null;
}

export interface RingModel {
  label: string;
  value: number | null;
  percent: number | null;
}

/** Config widget đọc theo khoá (chart-pack truyền thẳng inst.config). */
type ChartConfig = Record<string, unknown>;

function finite(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Gauge: 1 chỉ số so với mục tiêu. `dimensions:0` nên aggregate() trả đúng 1 dòng `__all__`.
 * target thiếu/<=0 → 100 (không bao giờ chia 0). percent kẹp [0,100] để cung không vẽ lố.
 *
 * S15.1: `sourceConfigured` PHẢI do caller truyền tường minh — model KHÔNG được tự đoán "chưa
 * cấu hình nguồn" từ "rows rỗng". Hai trạng thái khác nhau: nguồn ĐÃ cấu hình mà gộp ra rỗng
 * (vd field bị đổi tên trên NocoDB) phải trả `null` (RỖNG THẬT) để widget hiện trạng thái rỗng —
 * KHÔNG được rơi về `cfg.value` tĩnh trông y như số thật. Mặc định `false` giữ back-compat 2 tham
 * số cũ: chưa cấu hình nguồn thì vẫn dùng field `value` cũ.
 */
export function gaugeModel(rows: AggRow[], cfg: ChartConfig, sourceConfigured = false): GaugeModel | null {
  if (!rows.length && sourceConfigured) return null;
  const rawTarget = Number(cfg.target);
  const target = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : 100;
  // S18.3 (AD-12 R14) — `rows[0].values[0]` có thể null thật (percent-of-total mẫu-0) — kiểm
  // TƯỜNG MINH trước khi ép qua `finite()`, nếu không `finite(null)` (Number(null)===0, hữu hạn)
  // sẽ âm thầm hoá "không xác định" thành 0. rows rỗng + CHƯA cấu hình nguồn → field cũ `value`
  // (dataMode "static", back-compat — không đi qua percent-of-total nên không bao giờ null).
  const raw = rows.length ? rows[0]?.values?.[0] : undefined;
  const value = raw === null ? null : rows.length ? finite(raw) : finite(cfg.value);
  const percent = value === null ? null : Math.max(0, Math.min(100, (value / target) * 100));
  return { value, target, percent };
}

/**
 * Rings: mỗi nhóm = 1 vòng, percent là TỈ TRỌNG trên tổng (tổng các vòng = 100%).
 * `rows` đến từ `aggregate()` — ĐÃ sort/cắt/gộp "Khác" đúng theo `spec.limit` (S10.3, AD-11).
 * Tổng tính trên CHÍNH `rows` nhận được (đây là toàn bộ dữ liệu nếu spec không giới hạn, hoặc đã
 * gồm dòng "Khác" nếu `others:true`) — không tự cắt/tự tính tổng riêng nữa (bug cũ: tỉ trọng sai
 * khi bị cắt top-3 trước khi tính tổng). Tổng = 0 → mọi percent = 0 (không NaN).
 *
 * S15.1: `sourceConfigured` PHẢI do caller truyền tường minh — model KHÔNG được tự đoán "chưa
 * cấu hình nguồn" từ "rows rỗng". Nguồn ĐÃ cấu hình mà gộp ra rỗng (vd cột bị đổi tên trên
 * NocoDB) phải trả `null` (RỖNG THẬT) để widget hiện trạng thái rỗng — KHÔNG được rơi về
 * `ringsJson` gõ tay thời demo (trông y như số thật, đúng lỗi đã xảy ra 2 lần trước). Mặc định
 * `false` giữ back-compat 2 tham số cũ: chưa cấu hình nguồn thì vẫn đọc `ringsJson`.
 */
export function ringsModel(rows: AggRow[], cfg: ChartConfig, sourceConfigured = false): RingModel[] | null {
  if (!rows.length) {
    if (sourceConfigured) return null;
    // Back-compat: chưa cấu hình nguồn → JSON người dùng gõ tay (percent giữ nguyên).
    return parseRings(cfg.ringsJson).map((r) => ({ label: r.label, value: r.percent, percent: r.percent }));
  }
  // S18.3 (AD-12 R14) — giữ NGUYÊN null thật (percent-of-total mẫu-0), không ép qua `finite()`
  // (Number(null)===0 sẽ âm thầm hoá "không xác định" thành "0%" giả — đúng lỗi AC3 cấm).
  const scored = rows.map((r) => {
    const raw = r.values?.[0];
    return { label: r.dimension, value: raw === null ? null : finite(raw) };
  });
  const total = scored.reduce((s, r) => s + (r.value ?? 0), 0);
  return scored.map((r) =>
    r.value === null
      ? { label: r.label, value: null, percent: null }
      : { label: r.label, value: r.value, percent: total ? (r.value / total) * 100 : 0 }
  );
}

/* ---------- S9.4b — đa chỉ số trên một chart ---------- */

export interface SeriesModel {
  label: string;
  values: Array<number | null>;
  labels: string[];
  color: string;
}

/**
 * Mỗi measure = 1 series: `values[i]` lấy `rows[i].values[<index measure>]` (thiếu → 0),
 * `labels` = trục dimension chung. Nhãn dùng CHUNG `displayLabel` với panel Dữ liệu
 * (Record Count / SUM(prop)) — cố tình không chép lại logic để hai chỗ không lệch nhau.
 *
 * S18.3 (AD-12 R14) — null THẬT (percent-of-total mẫu-0) được GIỮ NGUYÊN, không ép qua `finite()`.
 * Giá trị THIẾU/không phải số (index ngoài mảng, bucket thời gian rỗng…) vẫn ép 0 như hành vi cũ
 * (`finite()`) — đây là "thiếu dữ liệu", khác "không xác định vì mẫu số = 0" (điểm dễ trượt #1).
 */
export function seriesModel(rows: AggRow[], measures: Measure[]): SeriesModel[] {
  if (!rows.length || !measures.length) return [];
  const labels = rows.map((r) => r.dimension);
  return measures.map((m, mi) => ({
    label: displayLabel(m.agg, m.prop, m.label),
    values: rows.map((r) => {
      const raw = r.values?.[mi];
      return raw === null ? null : finite(raw);
    }),
    labels,
    color: seriesColor(mi, measures.length),
  }));
}

/* ---------- parse JSON ad-hoc (dùng chung với chart-pack) ---------- */

export interface RingSpec {
  label: string;
  percent: number;
}

/** Mảng JSON an toàn — chuỗi hỏng hoặc không phải mảng → []. */
export function safeJsonArray(input: string): unknown[] {
  try {
    const parsed = JSON.parse(input) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** ringsJson cũ → RingSpec[]; entry thiếu label bị bỏ, percent sai → 0. */
export function parseRings(input: unknown): RingSpec[] {
  const raw = Array.isArray(input) ? input : typeof input === "string" && input.trim() ? safeJsonArray(input) : [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({ label: toText(r.label), percent: Number(r.percent) || 0 }))
    .filter((r) => r.label);
}
