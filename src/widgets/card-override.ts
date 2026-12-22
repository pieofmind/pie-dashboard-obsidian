import type { WidgetField } from "../registry";
import { vt } from "../i18n";

/** Ô kiểu chung cho mọi widget (tab "Kiểu"). Bỏ trống = theo dashboard. */
export const CARD_STYLE_FIELDS: WidgetField[] = [
  { key: "cardTransparent", label: vt("Nền trong suốt"), type: "toggle", group: "style" },
  { key: "cardNoFrame", label: vt("Ẩn khung (viền + bóng)"), type: "toggle", group: "style" },
  { key: "cardAccent", label: vt("Màu nhấn riêng (hex, trống = theo dashboard)"), type: "text", placeholder: vt("vd mã hex 6 ký tự"), group: "style" },
];

const on = (v: unknown) => v === true || v === "true";

/** Widget gắn nguồn mà chưa khai ô lọc → thêm ô "Bộ lọc riêng" (filtersJson đã được mọi widget đọc). */
export function sourceFilterField(fields: WidgetField[] | undefined): WidgetField[] {
  const f = fields ?? [];
  return f.some((x) => x.key === "collectionId") && !f.some((x) => x.key === "filtersJson")
    ? [{ key: "filtersJson", label: vt("Bộ lọc riêng"), type: "filters" }]
    : [];
}

/** Class + biến CSS mà cấu hình kiểu riêng của widget bật lên. Màu không phải hex → bỏ qua. */
export function cardOverride(config: Record<string, unknown>): { classes: string[]; accent: string | null } {
  const classes = [on(config.cardTransparent) && "pd-card-transparent", on(config.cardNoFrame) && "pd-card-noframe"].filter(
    (c): c is string => !!c
  );
  const a = typeof config.cardAccent === "string" ? config.cardAccent.trim() : "";
  return { classes, accent: /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(a) ? a : null };
}

/** Gắn kiểu riêng lên vỏ widget. */
export function applyCardOverride(content: HTMLElement, config: Record<string, unknown>): void {
  const ov = cardOverride(config);
  ov.classes.forEach((c) => content.classList.add(c));
  if (ov.accent) content.style.setProperty("--pd-accent", ov.accent);
}
