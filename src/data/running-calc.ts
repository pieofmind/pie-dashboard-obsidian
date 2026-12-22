// #60 (ADR-0012) — Phép tính chạy trên Chỉ số: Lũy kế, Chênh lệch / % chênh lệch với dòng trước.
// Hàm thuần, chạy SAU aggregate() (và sau Chỉ số biểu thức) trên hàng ĐÃ sắp xếp, theo từng nhóm Breakdown (+ Cột).
// Dòng "Khác" (gom N hàng, #53) và "Không khớp" (#63) không tham gia: ô của chúng trống, không làm dòng trước của ai.
import type { AggRow } from "./query";
import { normalizeLimit } from "./query";
import type { DataSpec, RunningCalc } from "./source-types";
import { UNMATCHED_LABEL } from "./relations";
import { vt } from "../i18n";
import { OTHER_LABEL } from "./label-colors";

export type { RunningCalc };

export const RUNNING_CALCS: RunningCalc[] = ["running", "diff", "pct-diff"];

export const RUNNING_CALC_LABEL: Record<RunningCalc, string> = {
  running: vt("Lũy kế"),
  diff: vt("Chênh lệch với dòng trước"),
  "pct-diff": vt("% chênh lệch với dòng trước"),
};

/** Có Chỉ số nào mang phép tính chạy không. */
export function hasRunningCalc(spec: Pick<DataSpec, "measures">): boolean {
  return spec.measures.some((m) => m.calc !== undefined);
}

/**
 * Áp phép tính chạy của từng Chỉ số lên `rows` theo thứ tự hàng. `pct-diff` ra TỈ LỆ (0.5 = 50%), mẫu (dòng trước) = 0
 * hoặc trống → null ("—"). Giá trị trống không cộng vào Lũy kế. Không Chỉ số nào có phép tính → trả nguyên `rows`.
 */
export function applyRunningCalcs(rows: AggRow[], spec: Pick<DataSpec, "measures" | "limit">): AggRow[] {
  if (!hasRunningCalc(spec)) return rows;
  const others = !!normalizeLimit(spec.limit)?.others;
  const outside = (r: AggRow) => r.dimension === UNMATCHED_LABEL || (others && r.dimension === OTHER_LABEL && r.breakdown === undefined);
  const state = new Map<string, Array<{ acc: number; prev: number | null | undefined }>>();
  const calcIdx = spec.measures.map((m, i) => (m.calc ? i : -1)).filter((i) => i >= 0);
  return rows.map((r) => {
    if (outside(r)) return { ...r, values: r.values.map((v, i) => (calcIdx.includes(i) ? null : v)) };
    const key = `${r.breakdown ?? ""}\x00${r.column ?? ""}`;
    const st = state.get(key) ?? spec.measures.map(() => ({ acc: 0, prev: undefined }));
    state.set(key, st);
    const values = r.values.map((v, i) => {
      const calc = spec.measures[i]?.calc;
      if (!calc) return v;
      const s = st[i];
      const prev = s.prev;
      s.prev = v;
      if (calc === "running") {
        if (v === null) return null;
        s.acc += v;
        return s.acc;
      }
      if (v === null || prev === null || prev === undefined) return null;
      if (calc === "diff") return v - prev;
      return prev === 0 ? null : (v - prev) / Math.abs(prev);
    });
    return { ...r, values };
  });
}
