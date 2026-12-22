import { vt } from "../i18n";
// #45 (ADR-0012) — Màu theo nhãn. Dashboard giữ bảng nhãn → ô Phân loại (c1..c4), KHÔNG giữ mã màu, nên màu vẫn
// theo Theme (ADR-0011). Hàm thuần, bất biến. Nhãn hết ô và nhãn "Khác" dùng ô c5 xám.

export type LabelColors = Record<string, string>;

/** Bốn ô Phân loại gán được; ô thứ năm c5 là "Khác" (xám), không gán cho nhãn cụ thể. */
export const LABEL_SLOTS = ["c1", "c2", "c3", "c4"] as const;
export const OTHER_SLOT = "c5";
export const OTHER_LABEL = vt("Khác");
// shortcut: trần số nhãn nhớ để bảng không phình khi Phương diện có hàng nghìn giá trị; nhãn vượt trần chỉ ra c5, không nhớ.
export const LABEL_MAP_CAP = 200;

const VALID = new Set<string>([...LABEL_SLOTS, OTHER_SLOT]);

export function isLabelSlot(v: unknown): v is string {
  return typeof v === "string" && VALID.has(v);
}

/** Ô của `label`: đã có thì giữ; chưa có thì ô trống đầu tiên, hết ô thì c5. Trả bảng MỚI chỉ khi có nhãn mới. */
export function slotFor(map: LabelColors | undefined, label: string): { slot: string; map: LabelColors } {
  const cur = map ?? {};
  if (label === OTHER_LABEL) return { slot: OTHER_SLOT, map: cur };
  if (Object.prototype.hasOwnProperty.call(cur, label)) return { slot: cur[label], map: cur };
  const used = new Set(Object.values(cur));
  const slot = LABEL_SLOTS.find((s) => !used.has(s)) ?? OTHER_SLOT;
  if (Object.keys(cur).length >= LABEL_MAP_CAP) return { slot: OTHER_SLOT, map: cur };
  return { slot, map: { ...cur, [label]: slot } };
}

/** Hàng cho mục "Màu theo nhãn" của popover Giao diện (chỉ xem). */
export function labelColorRows(map: LabelColors | undefined): Array<{ label: string; slot: string; name: string }> {
  return Object.entries(map ?? {}).map(([label, slot]) => ({ label, slot, name: slot === OTHER_SLOT ? OTHER_LABEL : vt("Ô {v0}", { v0: slot.slice(1) }) }));
}

/** Lọc đầu vào nhập: chỉ giữ nhãn → c1..c5; bỏ mã màu và ô lạ. */
export function sanitizeLabelColors(raw: unknown): LabelColors | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: LabelColors = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k === "__proto__" || !isLabelSlot(v)) continue;
    out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
