// #31 — Gộp các Kiểu widget tĩnh trùng nhau: mỗi nhóm còn MỘT Kiểu, biến thể thành ô "Kiểu dáng".
// Bảng gộp + migration THUẦN (tầng data, không import widget). Kiểu giữ lại = Kiểu dùng nhiều nhất trên vault
// thật, nên dashboard đang có gần như không phải đổi. Migration chỉ đổi `type` và thêm khoá Kiểu dáng,
// GIỮ NGUYÊN mọi khoá config khác — renderer cũ của biến thể đọc đúng config như trước.

import { at, type JsonObj } from "./json-read";

/** Kiểu cũ → { Kiểu giữ lại, khoá Kiểu dáng, giá trị Kiểu dáng }. */
export interface KindMergeTarget {
  type: string;
  styleKey: string;
  style: string;
}

/** Mỗi nhóm: Kiểu giữ lại (đứng đầu) + các Kiểu bị gộp; khoá Kiểu dáng của nhóm. */
export const KIND_GROUPS: ReadonlyArray<{ type: string; styleKey: string; variants: readonly string[] }> = [
  { type: "quote", styleKey: "quoteStyle", variants: ["quote", "quote-author", "quote-gradient", "affirmation", "verse", "word-of-day"] },
  { type: "clock", styleKey: "clockStyle", variants: ["clock", "world-clock"] },
  { type: "period-progress", styleKey: "progressStyle", variants: ["period-progress", "life-progress"] },
  { type: "link-list", styleKey: "linkStyle", variants: ["link-list", "quick-actions", "quick-action"] },
  { type: "banner", styleKey: "bannerStyle", variants: ["banner", "hero"] },
  { type: "image", styleKey: "imageStyle", variants: ["image", "photo-featured", "photo-of-day", "mood-image"] },
  { type: "search-bar", styleKey: "searchStyle", variants: ["search-bar", "plugin-search"] },
];

export const KIND_MERGE: Readonly<Record<string, KindMergeTarget>> = Object.fromEntries(
  KIND_GROUPS.flatMap((g) => g.variants.slice(1).map((v) => [v, { type: g.type, styleKey: g.styleKey, style: v }]))
);

type WidgetLike = { type: string; config?: Record<string, unknown> };

function migrateWidget<T extends WidgetLike>(w: T): T {
  const t = KIND_MERGE[w?.type];
  if (!t) return w;
  return { ...w, type: t.type, config: { ...(w.config ?? {}), [t.styleKey]: t.style } };
}

const migrateList = <T extends WidgetLike>(ws: T[]): T[] => (ws.some((w) => KIND_MERGE[w?.type]) ? ws.map(migrateWidget) : ws);

/** v32 → v33: đổi Kiểu cũ trên mọi dashboard + template tự lưu. Chạy lại không đổi gì. */
export function migrateKindMerge(d: unknown): JsonObj {
  const rawDashboards = at(d, "dashboards");
  const dashboards = Array.isArray(rawDashboards)
    ? rawDashboards.map((dash: unknown) => {
        const widgets = at(dash, "widgets");
        return dash && Array.isArray(widgets) ? { ...(dash as JsonObj), widgets: migrateList(widgets as WidgetLike[]) } : dash;
      })
    : rawDashboards;
  const rawTemplates = at(d, "customTemplates");
  const customTemplates = Array.isArray(rawTemplates)
    ? rawTemplates.map((t: unknown) => {
        const bundle = at(t, "bundle");
        const widgets = at(bundle, "widgets");
        return bundle && Array.isArray(widgets) ? { ...(t as JsonObj), bundle: { ...(bundle as JsonObj), widgets: migrateList(widgets as WidgetLike[]) } } : t;
      })
    : rawTemplates;
  return { ...(d as JsonObj), dashboards, customTemplates };
}
