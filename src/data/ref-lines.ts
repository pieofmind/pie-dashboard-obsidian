import { vt } from "../i18n";
// #64 (ADR-0012) — Đường tham chiếu + xu hướng: ô Kiểu dáng chung `refLines` của hợp đồng biểu đồ. Hàm thuần:
// từ dãy giá trị đang vẽ (theo thứ tự trục) tính ra đường; hàm vẽ của từng loại chỉ đặt đường lên thang của nó.
// Màu chỉ qua Vai trò (ADR-0011): Trung tính, hoặc Trạng thái theo ngưỡng của Chỉ số (#21).

export const REF_KINDS = ["const", "average", "median", "band", "trend"] as const;
export type RefKind = (typeof REF_KINDS)[number];
export type RefColor = "neutral" | "status";

/** Một dòng cấu hình như lưu trong `config.refLines`. `value` chỉ dùng cho hằng số. */
export interface RefLineCfg { kind: RefKind; value?: number; label?: string; color?: RefColor }

/** Đường đã tính: đi thẳng từ `from` (mốc đầu) tới `to` (mốc cuối); dải = vùng giữa `from` (min) và `to` (max). */
export interface RefLine { kind: RefKind; label: string; from: number; to: number; band?: boolean; color: string; text: string }

export const REF_KIND_LABEL: Record<RefKind, string> = { const: vt("Mục tiêu"), average: vt("Trung bình"), median: vt("Trung vị"), band: "Min–max", trend: vt("Xu hướng") };
export const REF_COLOR_LABEL: Record<RefColor, string> = { neutral: vt("Trung tính"), status: vt("Trạng thái") };
const NEUTRAL = "var(--pd-muted)";

/** Đọc `config.refLines` (không tin cậy): bỏ dòng sai loại, số dạng chuỗi được đọc, màu lạ bỏ. */
export function parseRefLines(raw: unknown): RefLineCfg[] {
  if (!Array.isArray(raw)) return [];
  const out: RefLineCfg[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (!REF_KINDS.includes(o.kind as RefKind)) continue;
    const line: RefLineCfg = { kind: o.kind as RefKind };
    const v = typeof o.value === "string" && o.value.trim() ? Number(o.value) : o.value;
    if (typeof v === "number" && Number.isFinite(v)) line.value = v;
    if (typeof o.label === "string" && o.label.trim()) line.label = o.label.trim();
    if (o.color === "neutral" || o.color === "status") line.color = o.color;
    out.push(line);
  }
  return out;
}

/** Hồi quy bình phương nhỏ nhất y = intercept + slope·x, x = vị trí mốc; mốc trống bỏ qua nhưng giữ vị trí. <2 điểm → undefined. */
export function linearFit(values: Array<number | null>): { slope: number; intercept: number } | undefined {
  const pts = values.flatMap((y, x) => (typeof y === "number" && Number.isFinite(y) ? [[x, y] as const] : []));
  if (pts.length < 2) return undefined;
  const mx = pts.reduce((a, [x]) => a + x, 0) / pts.length;
  const my = pts.reduce((a, [, y]) => a + y, 0) / pts.length;
  const sxx = pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  const slope = sxx ? pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / sxx : 0;
  return { slope, intercept: my - slope * mx };
}

function median(sorted: number[]): number {
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

export interface RefCtx {
  format: (n: number | null) => string;
  /** Màu Trạng thái của một giá trị trên Chỉ số đang vẽ; undefined = Chỉ số không có ngưỡng. */
  status: (v: number) => string | undefined;
  /** Ngưỡng "Tốt" của Chỉ số — Mục tiêu khi hằng số để trống. */
  target?: number;
}

/** Tính các đường theo thứ tự cấu hình; đường không tính được (thiếu số) bị bỏ. */
export function resolveRefLines(values: Array<number | null>, cfgs: RefLineCfg[], ctx: RefCtx): RefLine[] {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const sorted = [...nums].sort((a, b) => a - b);
  const out: RefLine[] = [];
  for (const c of cfgs) {
    const label = c.label ?? REF_KIND_LABEL[c.kind];
    let from: number, to: number;
    if (c.kind === "const") {
      const v = c.value ?? ctx.target;
      if (v === undefined) continue;
      from = to = v;
    } else if (!nums.length) continue;
    else if (c.kind === "average") from = to = nums.reduce((a, b) => a + b, 0) / nums.length;
    else if (c.kind === "median") from = to = median(sorted);
    else if (c.kind === "band") [from, to] = [sorted[0], sorted[sorted.length - 1]];
    else {
      const fit = linearFit(values);
      if (!fit) continue;
      [from, to] = [fit.intercept, fit.intercept + fit.slope * (values.length - 1)];
    }
    const band = c.kind === "band";
    const color = (!band && c.color === "status" && ctx.status(to)) || NEUTRAL;
    const text = band ? `${label} ${ctx.format(from)}–${ctx.format(to)}` : c.kind === "trend" ? `${label} ${ctx.format(from)} → ${ctx.format(to)}` : `${label} ${ctx.format(from)}`;
    out.push({ kind: c.kind, label, from, to, ...(band ? { band } : {}), color, text });
  }
  return out;
}

/** Giá trị của đường tại mốc `i` trong `n` mốc (đường ngang: hằng; xu hướng: nội suy). Không dùng cho dải. */
export function refAt(line: RefLine, i: number, n: number): number {
  return n <= 1 ? line.from : line.from + ((line.to - line.from) * i) / (n - 1);
}
