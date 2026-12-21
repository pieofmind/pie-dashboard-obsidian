// #39 (spec #30) — migration v17 → v18: ba Kiểu bộ lọc cũ gộp thành MỘT Kiểu `filter` (cách lọc ở config.mode).
// THUẦN + bất biến, dùng chung cho data.json, file dashboard và Gói tự lưu. Chỉ đổi `type` + thêm `mode`:
// id widget, config (collectionId, field lọc, khoảng ngày đã lưu) giữ nguyên nên lọc chéo — khoá theo widget id —
// và Bind Entity (đã do v17 làm) không đổi. Chạy lại: không còn Kiểu cũ → không đổi gì.
import { isObj, type JsonObj } from "./json-read";

/** Kiểu cũ → cách lọc trong Kiểu `filter`. */
const FILTER_MODE_OF: Record<string, string> = {
  "filter-select": "value",
  "filter-daterange": "daterange",
  "dc-slicer": "multi",
};

/** Widget mới của một widget bộ lọc cũ; widget khác đi qua nguyên vẹn (cùng tham chiếu). */
export function mergeFilterWidget<W>(w: W): W {
  const mode = FILTER_MODE_OF[(w as { type?: string } | null)?.type ?? ""];
  if (!mode) return w;
  const cfg = (w as { config?: unknown }).config;
  const config = cfg && typeof cfg === "object" ? (cfg as Record<string, unknown>) : {};
  return { ...w, type: "filter", config: { ...config, mode } };
}

/** v17 → v18 trên dashboards[] và customTemplates[].bundle.widgets. */
export function mergeFilterKinds(d: unknown): unknown {
  const o = d as JsonObj;
  const mapWidgets = (x: unknown) => (isObj(x) && Array.isArray(x.widgets) ? { ...x, widgets: (x.widgets as unknown[]).map(mergeFilterWidget) } : x);
  return {
    ...o,
    ...(Array.isArray(o.dashboards) ? { dashboards: (o.dashboards as unknown[]).map(mapWidgets) } : {}),
    ...(Array.isArray(o.customTemplates)
      ? { customTemplates: (o.customTemplates as unknown[]).map((t) => (isObj(t) && t.bundle ? { ...t, bundle: mapWidgets(t.bundle) } : t)) }
      : {}),
  };
}
