// #34 (ADR-0012) — bộ đổi loại THUẦN (không DOM): một bộ đổi ba nhóm cho mọi Kiểu widget có Bind.
// Đổi loại giữ Bind (collectionId/viewId/dataSpec/bộ lọc riêng); khoá Kiểu dáng chung ở lại, khoá riêng của loại cũ
// cất vào `styleBy[type]` để quay lại thì còn. Lưới hiện HẾT các loại; loại không nhận được thì mờ kèm lý do.
import type { WidgetDef } from "../registry";
import type { CollectionViewType, DataSpec } from "../data/source-types";
import { chartSpecOf } from "./chart-contract";
import { parseStatusScale } from "../data/status-scale";
import { LIFE_DATA, LIFE_RECORD_TYPES, lifeFitHint } from "../data/life-data-spec";
import { GARMIN_TYPES, garminFitHint } from "../data/garmin-data-spec";
import { vt } from "../i18n";

type Config = Record<string, unknown>;

/** Khoá Kiểu dáng dùng chung mọi loại — sống sót khi đổi loại. */
export const SHARED_STYLE_KEYS = ["numberFormat", "showValues", "legend", "refLines", "condRules"];

/**
 * Kiểu đã đi qua hợp đồng chung (đổi qua lại được). Ticket sau thêm Kiểu của mình vào đây.
 * shortcut: danh sách tay, đổi thành cờ trên WidgetDef khi đa số Kiểu đã vào hợp đồng.
 */
/** #48 — widget vẽ từng bản ghi của Entity (nhóm Bản ghi), nhận mọi Bind. */
const RECORD_WIDGET_TYPES = ["routine", "task-table", "timetable", "calendar", "reminder-events", "academic-calendar"];
export const CONTRACT_TYPES: ReadonlySet<string> = new Set(["collection", "kpi", "donut", "bar-rank", "line-area", "dc-scorecard", "dc-funnel", "dc-grouped-bars", "dc-databar", "dc-combo", "dc-pivot", "dc-kpi-tiles", "gauge", "rings", "dc-bullet", "dc-kpi-thermo", "dc-actual-target", "dc-progress-list", "dc-treemap", "dc-sunburst", "dc-decomp", "dc-heat-calendar", "dc-heat-matrix", "dc-heattable", "dc-histogram", "dc-scatter", "dc-waterfall", "dc-sankey", "dc-ribbon", "dc-slope", "dc-dumbbell", "dc-radar", "dc-influencers", "dc-tilemap", "dc-narrative", "dc-code-visual", "dc-boxplot", "dc-violin", "dc-pareto", "dc-stack-col", "dc-ci", "dc-forecast", "dc-corr", "dc-spc", "dc-gantt", "dc-ohlc", "dc-marimekko", ...Object.keys(LIFE_DATA), ...LIFE_RECORD_TYPES, ...GARMIN_TYPES, ...RECORD_WIDGET_TYPES]);

/** Kiểu nằm ngoài bộ đổi dù có ô nguồn (Bộ lọc gộp riêng, ADR-0012). */
const EXCLUDED_TYPES = new Set(["filter", "filter-select", "filter-daterange", "dc-slicer"]);

/** Nhóm con Số liệu của Biểu đồ cho các Kiểu chưa vào hợp đồng (chưa tự khai switchGroup). */
const METRIC_TYPES = new Set<string>();

const RECORD_VIEWS: Array<{ view: CollectionViewType; title: string; icon: string }> = [
  { view: "list", title: vt("Danh sách"), icon: "list" },
  { view: "table", title: vt("Bảng"), icon: "table" },
  { view: "gallery", title: "Gallery", icon: "layout-grid" },
  { view: "board", title: "Board", icon: "kanban" },
  { view: "calendar", title: vt("Lịch"), icon: "calendar" },
  { view: "timeline", title: "Timeline", icon: "gantt-chart" },
];

/** Một ô trong lưới đổi loại. `reason` có = mờ, rê chuột hiện lý do. */
export interface TypeGridEntry {
  key: string;
  type: string;
  title: string;
  icon: string;
  view?: CollectionViewType;
  reason?: string;
  /** #44 — lý do loại này "Hợp" với dữ liệu đang gắn (ngữ nghĩa Field); chỉ có khi nhận được dữ liệu. */
  fit?: string;
  current?: boolean;
}

export interface TypeGridGroup {
  id: "fit" | "records" | "charts" | "metrics" | "special";
  title: string;
  entries: TypeGridEntry[];
  subgroups?: TypeGridGroup[];
}

/** #44 — ngữ cảnh ngữ nghĩa để đánh dấu "Hợp" (suy từ Field của Entity; thiếu = không biết). */
export interface FitCtx {
  dimIsDate?: boolean;
  hasStatus?: boolean;
  /** Số nhóm của Phương diện (nếu biết); chưa biết thì chỉ có Breakdown mới tính là nhiều nhóm. */
  groupCount?: number;
  entityName?: string;
  /** #47 — key các Field của Entity đang gắn (Life chỉ "Hợp" khi có Field đúng nghĩa). */
  fieldKeys?: string[];
}

const MANY_GROUPS = 6;

/** Suy FitCtx thuần từ config + kiểu Field + Entity (ngưỡng Trạng thái ở Field hoặc statusJson của widget). */
export function fitCtxOf(cfg: Config, fieldTypes: Record<string, string> | undefined, entity: { name?: string; fields?: ReadonlyArray<{ key: string; status?: unknown }> } | undefined): FitCtx {
  const spec = chartSpecOf(cfg);
  let own: Record<string, unknown> = {};
  try { const j = typeof cfg.statusJson === "string" ? JSON.parse(cfg.statusJson) as unknown : cfg.statusJson; if (j && typeof j === "object") own = j as Record<string, unknown>; } catch { /* statusJson hỏng = không có ngưỡng riêng */ }
  const scaled = (k: string) => !!parseStatusScale(own[k]) || !!entity?.fields?.some((f) => f.key === k && parseStatusScale(f.status));
  return {
    dimIsDate: !!spec.dimension && fieldTypes?.[spec.dimension.prop] === "date",
    hasStatus: spec.measures.some((m) => !!m.prop && scaled(m.prop)),
    entityName: entity?.name,
    fieldKeys: fieldTypes ? Object.keys(fieldTypes) : undefined,
  };
}

/** #44 — vì sao `target` "Hợp" với dữ liệu đang gắn; undefined = không (hoặc không nhận được dữ liệu). */
export function fitHint(target: WidgetDef, cfg: Config, fx: FitCtx = {}): string | undefined {
  if (fitReason(target, cfg)) return undefined;
  const spec = chartSpecOf(cfg);
  const t = target.type;
  if (LIFE_DATA[t]) return lifeFitHint(t, fx.fieldKeys);
  if (GARMIN_TYPES.includes(t)) return garminFitHint(t, fx.fieldKeys);
  if (fx.hasStatus && ["kpi", "dc-databar", "dc-scorecard"].includes(t)) return vt("Chỉ số có ngưỡng Trạng thái");
  if (!spec.dimension) return t === "kpi" || t === "dc-kpi-tiles" ? vt("Chỉ một con số") : undefined;
  if (spec.dimension.granularity || fx.dimIsDate) return t === "line-area" || t === "dc-combo" ? vt("Phương diện là ngày") : undefined;
  const many = !!spec.breakdown || (fx.groupCount ?? 0) > MANY_GROUPS;
  if (many) return t === "bar-rank" || t === "dc-grouped-bars" || t === "dc-pivot" ? vt("Nhiều nhóm") : undefined;
  return t === "donut" || t === "bar-rank" || t === "dc-funnel" ? vt("Ít nhóm, xem tỉ trọng") : undefined;
}

/** Kiểu có Bind dữ liệu không (widget không dữ liệu đứng ngoài bộ đổi). */
function isBindable(d: WidgetDef): boolean {
  if (EXCLUDED_TYPES.has(d.type)) return false;
  return !!d.switchGroup || !!d.data || !!d.fields?.some((f) => f.key === "collectionId");
}

function groupOf(d: WidgetDef): TypeGridGroup["id"] {
  if (d.switchGroup) return d.switchGroup;
  if (METRIC_TYPES.has(d.type)) return "metrics";
  return d.data || d.type.startsWith("dc-") ? "charts" : "special";
}

/** Vì sao `target` không nhận dữ liệu đang gắn ở `cfg`; undefined = nhận được. */
export function fitReason(target: WidgetDef, cfg: Config): string | undefined {
  if (!CONTRACT_TYPES.has(target.type)) return vt("Chưa chuyển sang hợp đồng biểu đồ chung");
  const cap = target.data;
  if (!cap) return undefined; // Bản ghi vẽ từng bản ghi — nhận mọi Bind.
  const spec: DataSpec = chartSpecOf(cfg);
  if (spec.dimension && cap.dimensions < 1) return vt("Không nhận Phương diện");
  if (spec.breakdown && !cap.supportsBreakdown) return vt("Không nhận Breakdown");
  if (spec.column && !cap.supportsColumn) return vt("Không nhận Cột");
  const n = Math.max(1, spec.measures.length);
  const [min, max] = cap.measures;
  if (n < min || n > max) return min === max ? vt("Chỉ nhận {min} Chỉ số", { min }) : vt("Cần {min}–{max} Chỉ số", { min, max });
  return undefined;
}

/** Đổi Kiểu widget, trả config MỚI: Bind giữ nguyên, khoá riêng của `from` cất vào styleBy, khoá riêng của `to` trở về. */
export function switchChartType(cfg: Config, from: WidgetDef, to: WidgetDef): Config {
  if (from.type === to.type) return { ...cfg };
  const own = (from.fields ?? []).filter((f) => f.group === "style" && !SHARED_STYLE_KEYS.includes(f.key)).map((f) => f.key);
  const styleBy = { ...((cfg.styleBy as Record<string, Config> | undefined) ?? {}) };
  const stash: Config = {};
  const next: Config = { ...cfg };
  for (const k of own) {
    if (k in next) stash[k] = next[k];
    delete next[k];
  }
  if (Object.keys(stash).length) styleBy[from.type] = stash;
  const restore = styleBy[to.type];
  delete styleBy[to.type];
  Object.assign(next, restore ?? {});
  if (Object.keys(styleBy).length) next.styleBy = styleBy;
  else delete next.styleBy;
  return next;
}

/** Mô hình lưới "Loại biểu đồ": Bản ghi (6 Kiểu hiển thị) / Biểu đồ (+ Số liệu) / Chuyên dụng. */
export function typeGridModel(defs: WidgetDef[], current: WidgetDef, cfg: Config, fx: FitCtx = {}): TypeGridGroup[] {
  const curView = typeof cfg.view === "string" ? cfg.view : "list";
  const entry = (d: WidgetDef): TypeGridEntry => ({ key: d.type, type: d.type, title: d.title, icon: d.icon, reason: d.type === current.type ? undefined : fitReason(d, cfg), fit: fitHint(d, cfg, fx), current: d.type === current.type });
  const bindable = defs.filter(isBindable);
  const collection = bindable.find((d) => d.type === "collection");
  const records: TypeGridEntry[] = collection
    ? RECORD_VIEWS.map((v) => ({
        key: `collection:${v.view}`,
        type: "collection",
        view: v.view,
        title: v.title,
        icon: v.icon,
        reason: current.type === "collection" ? undefined : fitReason(collection, cfg),
        current: current.type === "collection" && curView === v.view,
      }))
    : [];
  const pick = (g: TypeGridGroup["id"]) => bindable.filter((d) => groupOf(d) === g).map(entry);
  const groups: TypeGridGroup[] = [
    { id: "records", title: vt("Bản ghi"), entries: [...records, ...pick("records").filter((e) => e.type !== "collection")] },
    { id: "charts", title: vt("Biểu đồ"), entries: pick("charts"), subgroups: [{ id: "metrics", title: vt("Số liệu"), entries: pick("metrics") }] },
    { id: "special", title: vt("Chuyên dụng"), entries: pick("special") },
  ];
  const fitEntries = groups.flatMap((g) => [...g.entries, ...(g.subgroups ?? []).flatMap((x) => x.entries)]).filter((e) => e.fit && !e.reason && e.type !== "collection");
  return fitEntries.length ? [{ id: "fit", title: vt("Hợp với"), entries: fitEntries.map((e) => ({ ...e, key: `fit:${e.key}` })) }, ...groups] : groups;
}

const fold = (t: string): string => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

/** #44 — ô tìm: lọc lưới theo tên loại (không phân biệt hoa thường, dấu); bỏ nhóm hết loại. */
export function filterTypeGrid(groups: TypeGridGroup[], query: string): TypeGridGroup[] {
  const q = fold(query.trim());
  if (!q) return groups;
  const keep = (es: TypeGridEntry[]) => es.filter((e) => fold(e.title).includes(q));
  return groups
    .map((g) => ({ ...g, entries: keep(g.entries), subgroups: g.subgroups?.map((s) => ({ ...s, entries: keep(s.entries) })) }))
    .filter((g) => g.entries.length || g.subgroups?.some((s) => s.entries.length));
}
