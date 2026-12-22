// RS (#3) — CƠ CHẾ thuần: 3 interface (WidgetCtx/WidgetField/WidgetDef) + WidgetRegistry + hạ tầng
// data/widget chia sẻ (resolveCollectionSpec...). 22 WidgetDef inline đã dời sang
// ./widgets/builtin-widgets.ts (NỘI DUNG, không gom theo chủ đề — xem file đó).
import { parseStatusScale, type StatusScale } from "./data/status-scale";
import { condRuleMap } from "./data/cond-format";
import type { Zoom } from "./data/zoom";
import { resolveNumberFormat, type NumberFormatKind } from "./data/number-format";
import { App, Component, setIcon } from "obsidian";
import { WidgetInstance } from "./types";
import type { EntitySchema } from "./types";
import { assertCollectionResolvable } from "./data/source-binding";
import type { DashboardStore } from "./store";
import { CollectionService } from "./data/collection-service";
import {
  CollectionQuery,
  CollectionViewConfig,
  CollectionViewType,
  DataSourceDef,
  DataSpec,
  FilterClause,
} from "./data/source-types";
import { mergeViewFields, stringList } from "./data/view-merge";
import { resolveViewType } from "./data/view-visibility";
import { parsePropLabels } from "./widgets/life-models";
import { offsetLocalYmd } from "./data/local-date";
import { parseFiltersJson, withLocalFilters } from "./data/filters-json";
import { renderWidgetError } from "./widgets/widget-error";
import type { WidgetIntegration } from "./widgets/plugin-status";
import { effectiveFields } from "./data/effective-schema";
import { isObj, type JsonObj } from "./data/json-read";
import { vt } from "./i18n";

/** Context truyền vào mỗi widget khi render. */
export type WidgetShell = "standard" | "flush" | "bare";

export interface WidgetCtx {
  app: App;
  /** Có đang ở Edit mode không (widget có thể đổi hành vi). */
  editMode: boolean;
  /** Component vòng-đời cho render động (embed/markdown) — tự dọn khi view rebuild. */
  component: Component;
  /** Widget xin shell render lại CHÍNH nó (không rebuild cả dashboard). */
  requestRerender?: () => void;
  /** Read pipeline dữ liệu sống (collection widget dùng). */
  data?: CollectionService;
  /** Store metadata: saved collections/views/dashboard state. */
  store?: DashboardStore;
  /** Widget cập nhật config CHÍNH nó (persist + rerender) — vd đổi view. */
  updateConfig?: (patch: Record<string, unknown>) => void;
  /** Global cross-filter đã broadcast xuống (chỉ ĐỌC) — merge vào query qua mergeGlobalFilters (AD-1/AD-6). */
  globalFilters?: FilterClause[];
  /** #63 — bộ lọc phiên (đã dịch qua Quan hệ) áp lên một Entity KHÁC mà widget nối tới; dùng cho biểu đồ nối. */
  filtersForEntity?: (entityId: string) => FilterClause[];
  /** Widget phát 1 filter LÊN Dashboard Context — CHỈ gọi từ tương tác người dùng, CẤM từ render path (AD-6). */
  dispatchFilter?: (clause: FilterClause) => void;
  /**
   * Widget CONTROL đặt trọn bộ clause của CHÍNH nó (thay thế, không toggle như dispatchFilter).
   * Mỗi control sở hữu một nhóm theo `ownerId` = widget id: đổi lựa chọn = thay cả nhóm,
   * chọn "Tất cả" = truyền [] để gỡ. Nếu dùng dispatchFilter, chọn giá trị thứ hai sẽ AND
   * với giá trị cũ → luôn ra 0 dòng.
   */
  setFilterGroup?: (ownerId: string, clauses: FilterClause[]) => void;
  /** #62 — giá trị Parameter của Dashboard (tạm, đã kiểm) cho `[@tên]` trong Chỉ số biểu thức. */
  params?: import("./data/expr").ParamValues;
  /** #62 — control Parameter đặt giá trị tạm (đã kiểm); undefined = về mặc định. View vẽ lại mọi widget. */
  setParam?: (name: string, value: number | string | undefined) => void;
  /** Clause mà CHÍNH widget này đang đặt (để control vẽ lại đúng trạng thái sau rerender). */
  ownFilters?: FilterClause[];
  /** Id widget hiện tại — control cần để làm khoá nhóm filter. */
  widgetId?: string;
  /**
   * Control có được TỰ áp lựa chọn đã lưu trong config không (chỉ đúng 1 lần mỗi phiên).
   * Tự áp ở mọi lần render thì bấm "Xoá hết" xong control áp lại ngay ⇒ thanh filter
   * không bao giờ biến mất.
   */
  shouldAutoApplyFilter?: boolean;
  /** #45 — ô Phân loại (c1..c5) của một nhãn trên dashboard này; nhãn mới được ghi im lặng. undefined = không có dashboard (mẫu). */
  labelSlot?: (label: string) => string | undefined;
  /** #59 — So sánh mặc định của dashboard đang xem. */
  compareDefault?: import("./data/compare-period").CompareSetting;
  /** #49 — Đặt lại thao tác: đưa Trạng thái tạm của Widget này (Cross-filter nó phát; sau này sắp xếp tạm, mức Xem chi tiết) về mặc định. */
  resetInteractions?: () => void;
  /** #50 — sắp xếp tạm của Widget này (Trạng thái tạm, trong bộ nhớ view, không ghi file); undefined = dùng mặc định trong Widget. */
  tempSort?: NonNullable<DataSpec["sort"]>;
  /** #50 — đặt/bỏ sắp xếp tạm (undefined = về mặc định). */
  setTempSort?: (sort: NonNullable<DataSpec["sort"]> | undefined) => void;
  /** #52 — mức Xem chi tiết tạm của Widget này (Trạng thái tạm); undefined = mức mặc định trong Widget. */
  tempDrill?: string;
  /** #52 — đặt/bỏ mức Xem chi tiết tạm (undefined = về mặc định). */
  setTempDrill?: (level: string | undefined) => void;
  /** #55 — Chỉ số tuỳ chọn / khoảng Thanh trượt do người xem chọn (Trạng thái tạm); undefined = cấu hình đã lưu. */
  tempMetrics?: import("./data/metric-options").TempMetrics;
  /** #55 — đặt/bỏ Trạng thái tạm trên (undefined = về mặc định). */
  setTempMetrics?: (t: import("./data/metric-options").TempMetrics | undefined) => void;
  /** #56 — đoạn Thu phóng tạm của Widget này (Trạng thái tạm); undefined = toàn cảnh. */
  tempZoom?: Zoom;
  /** #56 — đặt/bỏ đoạn Thu phóng tạm (undefined = về toàn cảnh). */
  setTempZoom?: (zoom: Zoom | undefined) => void;
  /** #51 — mở bảng "Bộ lọc đang áp dụng" của Widget này. */
  openAppliedFilters?: () => void;
  /** #51 — gỡ một clause khỏi phiên lọc Dashboard (Cross-filter / Bộ lọc trên Dashboard). */
  removeFilter?: (clause: FilterClause) => void;
  /** #66 — chép link giữ Trạng thái tạm của Dashboard (bộ lọc, Phạm vi ngày, So sánh) vào clipboard. */
  copyStateLink?: () => void;
  /** #49 — mở cài đặt Widget (mục "Sửa widget…" của thanh công cụ). */
  openConfig?: () => void;
}

/** Một field cấu hình (để render form Sửa widget). */
export interface WidgetField {
  key: string;
  label: string;
  type:
    | "text"
    | "textarea"
    | "number"
    | "select"
    | "vault-image"
    | "property-suggest"
    /** S21.4 — như "property-suggest" nhưng chọn NHIỀU cột (vd `visibleProps`); lưu vẫn chuỗi
     * ngăn phẩy qua stringifyCommaList() (config-fields.ts), KHÔNG đổi định dạng lưu. */
    | "property-multi-suggest"
    | "value-suggest"
    | "folder-suggest"
    | "tag-suggest"
    | "file-suggest"
    | "toggle"
    | "filters"
    /** S14.12 — danh sách link có trình sửa (icon/nhãn/hành động), thay ô JSON thô. */
    | "link-items"
    /** S14.17 — danh sách "nhãn + ảnh/icon" có trình sửa (thẻ hàng), thay ô JSON thô. */
    | "media-items"
    /** S14.18 — danh sách "nhãn + phần trăm" có trình sửa (số + thanh trượt), thay ô JSON thô. */
    | "percent-items"
    /** S14.19 — bộ chọn icon lucide (lưới có tìm kiếm, gom nhóm), thay ô gõ tay tên icon. */
    | "icon-pick"
    /** S14.20 — danh sách "cặp (trục, giá trị)" (Radar), thay 2 ô JSON axes/values phải khớp tay. */
    | "pair-items"
    /** S14.21 — danh sách "nội dung + ngày" (Reminder/Events), ô ngày là input lịch, thay ô JSON thô. */
    | "date-items"
    /** #64 — danh sách đường tham chiếu (loại · giá trị · nhãn · màu) của biểu đồ, ô Kiểu dáng chung `refLines`. */
    | "ref-lines"
    /** #65 — danh sách quy tắc định dạng có điều kiện (Field · điều kiện · giá trị · màu Vai trò), `condRules`. */
    | "cond-rules";
  options?: string[];
  /** Nhãn riêng cho option khi mã trùng nghĩa khác bảng chung (`src/option-labels.ts`). */
  optionLabels?: Record<string, string>;
  placeholder?: string;
  /** Giá trị trình sửa hiện sẵn khi config chưa có khoá này (sửa lần đầu thì chép vào config). */
  seed?: unknown;
  /** Nhóm hiển thị trong form E5c: "data" (mặc định), "sort", "style". */
  group?: "data" | "sort" | "style" | "layout";
  /** Field chỉ hiện khi field `key` khác có giá trị nằm trong `values` (form động theo Nguồn). */
  dependsOn?: { key: string; values: string[] };
  /** S33 (#6) — ẩn field khi widget CHƯA bind nguồn nào (không collectionId).
   *  Vd `propTypes` (Kiểu thuộc tính JSON) vô nghĩa khi chưa có nguồn để mà khai kiểu cột. */
  hideWhenUnbound?: boolean;
  /** type="value-suggest": tên field khác trong def.fields chứa property cần gợi ý giá trị (vd "property"). */
  valueOfField?: string;
  /**
   * S20.4 — type="file-suggest": LOẠI file cần gợi ý. Không khai = giữ hành vi cũ (gợi ý .base,
   * tương thích ngược cho field đang dùng như `basesFile`). "md" = gợi ý file .md (vd `taskPath`).
   */
  suggestExt?: "base" | "md";
  /** Cho media-items/percent-items/pair-items/date-items: khai báo các ô con trên mỗi hàng (tên key khác nhau giữa widget). */
  itemFields?: Array<{ key: string; label: string; type: "text" | "vault-image" | "icon" | "hue" | "percent" | "number" | "date" }>;
  /**
   * S21.2 (AC1) — field CHỈ dùng cho một/vài kiểu View (vd `coverProp` chỉ có ý nghĩa ở View
   * Gallery). Panel Sửa widget đọc View đang phân giải (`data/view-visibility.ts`) rồi ẩn field
   * không khớp — field TỰ KHAI, panel chỉ so khớp, KHÔNG hardcode ánh xạ theo tên field (thêm View
   * mới không cần sửa panel). Không khai = luôn hiện, hành vi cũ giữ nguyên.
   */
  forView?: CollectionViewType[];
  /** type="toggle": chưa lưu giá trị thì hiện TẮT (mặc định là bật). Dùng cho công tắc tính năng tuỳ chọn như Thu phóng. */
  defaultOff?: boolean;
  /** type="toggle": có lý do thì công tắc mờ, không bật được, hiện lý do dưới nhãn. Hàm = tính theo config hiện tại. */
  disabledReason?: string | ((config: Record<string, unknown>) => string | undefined);
}

/**
 * Định nghĩa một loại widget cắm được.
 * Thêm widget mới = đăng ký thêm 1 WidgetDef, KHÔNG đụng shell.
 */
export interface WidgetDef {
  type: string;
  title: string;
  /** Tên lucide icon (Obsidian setIcon / menu). */
  icon: string;
  /** Mô tả ngắn — hiện trong picker. */
  desc?: string;
  defaultSize: { w: number; h: number };
  /** true = không bọc card (nền/viền trong suốt) — dùng cho heading. */
  bare?: boolean;
  /** true = body không padding (widget tự tràn viền) — dùng cho cover-card. */
  flush?: boolean;
  /**
   * S8.2 — Shell contract chuẩn. Mặc định "standard".
   * standard = card + padding --pd-pad-card · flush = card + padding 0 · bare = không card + padding 0.
   * Ưu tiên hơn cờ cũ (bare:true→"bare", flush:true→"flush"); nếu khai cả hai, `shell` thắng.
   */
  shell?: WidgetShell | ((config: Record<string, unknown>) => WidgetShell);
  /** true = chiều cao tự co theo nội dung thật (gridstack sizeToContent) — dùng cho widget nội dung ngắn/dài thất thường (E5e). */
  hugContent?: boolean | ((config: Record<string, unknown>) => boolean);
  /** Plugin khác widget dùng tới — hiện nhãn "Cần X"/"Dùng X" trong khung Thêm widget + mục Tích hợp ở cài đặt. */
  integrates?: WidgetIntegration[];
  /** Nhóm phân loại trong Widget palette (S1.3). Không có → coi như "personal". */
  category?: "personal" | "business" | "data";
  /** Field cấu hình để render form Sửa. Không có → dùng JSON nâng cao. */
  fields?: WidgetField[];
  /** #34 (ADR-0012) — nhóm trong bộ đổi loại; widget tạo bằng chartWidget() tự khai. */
  switchGroup?: "records" | "charts" | "metrics" | "special";
  /**
   * AD-10 — khai NĂNG LỰC dữ liệu của widget → config-modal render panel "Dữ liệu" generic (S9.2).
   * `measures` = [min, max] số phép đo widget vẽ được.
   */
  data?: {
    dimensions: 0 | 1 | 2;
    measures: [number, number];
    supportsBreakdown?: boolean;
    supportsColumn?: boolean;
    dimensionKind?: "any" | "date";
    /** #42 — tên từng ô Chỉ số theo vị trí (panel Dữ liệu). */
    measureNames?: string[];
    /**
     * S17.2 (AD-12 R4) — family Entity nào widget dùng được ("document"/"fact", tái dùng
     * `EntitySchema["family"]` — cấm dựng thang mới). Không khai (hoặc mảng rỗng) = chưa tham gia
     * hợp đồng, dùng được với MỌI family (AC5 — widget cũ không vỡ). Kiểm bằng
     * `isWidgetFamilyCompatible()` (`src/data/entity-schema.ts`). Vẽ UI theo cờ này (không mời
     * ghép sai họ) là việc của S17.4 — story này chỉ khai hợp đồng.
     */
    families?: EntitySchema["family"][];
  };
  /**
   * Render nội dung widget vào `el`.
   * Có thể trả về hàm cleanup khi widget bị gỡ/re-render.
   */
  render(el: HTMLElement, inst: WidgetInstance, ctx: WidgetCtx): void | (() => void);
}

/** Registry đơn giản: map type → WidgetDef. */
export class WidgetRegistry {
  private defs = new Map<string, WidgetDef>();

  register(def: WidgetDef): void {
    this.defs.set(def.type, def);
  }
  get(type: string): WidgetDef | undefined {
    return this.defs.get(type);
  }
  list(): WidgetDef[] {
    return Array.from(this.defs.values());
  }
}

/* ============================================================
   Widget thật (P1)
   ============================================================ */

/** #48 — ô nguồn của widget có Bind: chỉ trỏ Entity (`collectionId`); panel Sửa vẽ khối Nguồn riêng, không vẽ ô này. */
export const SOURCE_FIELD: WidgetField = { key: "collectionId", label: vt("Nguồn dữ liệu"), type: "text" };

/** Widget đã gắn Entity chưa. */
export function hasBinding(c: Record<string, unknown> | undefined): boolean {
  return typeof c?.collectionId === "string" && !!c.collectionId;
}

function isCollectionViewType(v: unknown): v is CollectionViewType {
  return v === "list" || v === "table" || v === "gallery" || v === "calendar" || v === "board" || v === "timeline";
}

// S21.5 — stringList() chuyển sang data/view-merge.ts (dùng chung với mergeViewFields(), panel Sửa
// widget cần đúng công thức này để soi gương — import ở đầu file, không giữ bản riêng ở đây nữa.

function objectMap(v: unknown): JsonObj | undefined {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as JsonObj;
  if (typeof v !== "string" || !v.trim()) return undefined;
  try {
    const parsed: unknown = JSON.parse(v);
    return isObj(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** "amount:Số tiền, kind:Loại" → { amount: "Số tiền", kind: "Loại" }; rỗng → undefined. */
function labelMap(v: unknown): Record<string, string> | undefined {
  const pairs = parsePropLabels(v).filter((x) => x.label !== x.prop);
  return pairs.length ? Object.fromEntries(pairs.map((x) => [x.prop, x.label])) : undefined;
}

/** #21 — ngưỡng Trạng thái: Measure của Entity, widget (`statusJson` = {prop: ngưỡng}) ghi đè từng property. */
function statusMap(fields: ReadonlyArray<{ key: string; status?: unknown }>, widgetJson: unknown, base: Record<string, StatusScale> | undefined): Record<string, StatusScale> | undefined {
  const out: Record<string, StatusScale> = { ...base };
  for (const f of fields) { const s = parseStatusScale(f.status); if (s) out[f.key] = s; }
  for (const [k, v] of Object.entries(objectMap(widgetJson) ?? {})) { const s = parseStatusScale(v); if (s) out[k] = s; }
  return Object.keys(out).length ? out : undefined;
}

/** #35 — định dạng số + đơn vị theo property, đọc từ Field của Entity (nguồn duy nhất, KPI cũng đọc đây). */
function fieldFormats(fields: ReadonlyArray<{ key: string; unit?: string; numberFormat?: NumberFormatKind }>, base: CollectionViewConfig): Pick<CollectionViewConfig, "propFormat" | "propUnit"> {
  const propFormat: Record<string, NumberFormatKind> = { ...base.propFormat };
  const propUnit: Record<string, string> = { ...base.propUnit };
  for (const f of fields) {
    if (f.unit) propUnit[f.key] = f.unit;
    const k = resolveNumberFormat(undefined, f.numberFormat, f.unit);
    if (k) propFormat[f.key] = k;
  }
  return {
    propFormat: Object.keys(propFormat).length ? propFormat : undefined,
    propUnit: Object.keys(propUnit).length ? propUnit : undefined,
  };
}

function buildLegacyView(c: JsonObj): CollectionViewConfig {
  return {
    view: isCollectionViewType(c.view) ? c.view : "list",
    visibleProps: stringList(c.visibleProps),
    propTypes: objectMap(c.propTypes) as CollectionViewConfig["propTypes"],
    propLabels: labelMap(c.propLabels),
    titleProp: (c.titleProp || undefined) as string | undefined,
    statusProp: (c.statusProp || undefined) as string | undefined,
    coverProp: (c.coverProp || undefined) as string | undefined,
    dateProp: (c.dateProp || undefined) as string | undefined,
    groupProp: (c.groupProp || undefined) as string | undefined,
    cardSize: (c.cardSize || undefined) as CollectionViewConfig["cardSize"],
    showProps: c.showProps === undefined ? undefined : c.showProps !== false && c.showProps !== "false",
  };
}

function buildLegacyQuery(c: JsonObj): CollectionQuery | undefined {
  const limit = Number(c.limit);
  return Number.isFinite(limit) && limit > 0 ? { limit } : undefined;
}

/** Lấy {source, query, view} từ config phẳng — dùng chung bởi kpi/collection/chart-pack (S3). */
export function resolveCollectionSpec(
  cfg: unknown,
  ctx: WidgetCtx,
  fallbackView: CollectionViewType = "list"
): { source: DataSourceDef; query: CollectionQuery | undefined; view: CollectionViewConfig } {
  const c = cfg as JsonObj;
  const savedCollection =
    typeof c.collectionId === "string" ? ctx.store?.getCollection(c.collectionId) : undefined;
  // #48 — widget chỉ đọc nguồn qua Entity (collectionId). Entity không phân giải được → NỔ lỗi rõ (S16.3 AC6),
  // không có đường đọc nguồn khai phẳng để rơi về (dữ liệu phẳng cũ đã chuyển ở migration v17).
  assertCollectionResolvable({ collectionId: c.collectionId || vt("(chưa gắn)") }, !!savedCollection);
  const savedView = typeof c.viewId === "string" ? ctx.store?.getView(c.viewId) : undefined;
  const source = savedCollection!.source;
  const fields = effectiveFields(ctx.data, savedCollection); // Schema hiệu lực: ngưỡng, định dạng, quy tắc theo Field

  const baseView = savedView?.config || { view: fallbackView };
  const legacyView = buildLegacyView(c);
  // S21.5 (AC5) — 8 field View-thuộc-tính hoà qua mergeViewFields(), MỘT công thức duy nhất dùng
  // chung với panel Sửa widget (data/view-merge.ts) — panel soi đúng gương giá trị runtime này,
  // không tính lại công thức riêng (bài học stableStringify/canonicalStringify + resolveViewType()
  // trong repo này: hai công thức song song chắc chắn lệch nhau).
  const merged = mergeViewFields(c, baseView);
  const view: CollectionViewConfig = {
    ...baseView,
    // S21.2 — dùng chung resolveViewType() với panel Sửa widget (data/view-visibility.ts), một
    // công thức duy nhất cho "View hiện tại" (trước đây tính lặp lại y hệt ở đây).
    view: resolveViewType(c, savedView?.config.view, fallbackView),
    visibleProps: merged.visibleProps.value as string[] | undefined,
    // S21.2b — `propTypes` là SIÊU DỮ LIỆU KIỂU, theo AD-12 thuộc EntitySchema, sửa ở Quản lý dữ
    // liệu. Panel đã ẩn nó khi widget bind Entity; nếu nó vẫn thắng View đã lưu thì thành thứ có
    // tác dụng mà người dùng không thấy và không sửa được — đúng loại "sai lặng lẽ". Đã bind thì
    // để View/EntitySchema quyết. Đo trên vault thật trước khi đổi: 0/16 widget đã bind có
    // propTypes khác rỗng, nên đổi này không làm lệch widget nào đang chạy.
    propTypes: baseView.propTypes,
    propLabels: labelMap(c.propLabels) || baseView.propLabels,
    propStatus: statusMap(fields, c.statusJson, baseView.propStatus),
    propRules: condRuleMap(fields, c.condRules),
    ...fieldFormats(fields, baseView),
    titleProp: merged.titleProp.value as string | undefined,
    statusProp: merged.statusProp.value as string | undefined,
    coverProp: merged.coverProp.value as string | undefined,
    dateProp: merged.dateProp.value as string | undefined,
    groupProp: merged.groupProp.value as string | undefined,
    cardSize: merged.cardSize.value as CollectionViewConfig["cardSize"],
    showProps: merged.showProps.value as boolean | undefined,
  };
  if (!view.view) view.view = legacyView.view;

  // Extras opt-in cho gallery card (không thuộc CollectionViewConfig chuẩn) — chỉ gắn khi có config.
  const extras = view as CollectionViewConfig & { statProps?: string[]; progressProp?: string; columns?: number };
  const statProps = stringList(c.statProps);
  if (statProps?.length) extras.statProps = statProps;
  if (typeof c.progressProp === "string" && c.progressProp) extras.progressProp = c.progressProp;
  const columns = Number(c.columns);
  if (Number.isFinite(columns) && columns > 0) extras.columns = Math.floor(columns);

  return {
    source,
    // Bộ lọc riêng (filtersJson) cho MỌI widget gắn nguồn, không chỉ biểu đồ.
    query: withLocalFilters(buildLegacyQuery(c) || savedView?.query, parseFiltersJson(c.filtersJson)),
    view,
  };
}

/**
 * S16.3 (AC6) — bọc resolveCollectionSpec(): collectionId hỏng (Entity không tồn tại) làm nó NỔ
 * ĐỒNG BỘ, ngoài chuỗi `.then/.catch` mà mọi widget vốn chỉ đặt quanh `ctx.data.load()` — nếu
 * không bắt riêng ở đây, lỗi ném lọt ra ngoài render() làm vỡ cả dashboard thay vì chỉ 1 widget.
 * Dùng chung cho mọi nơi gọi resolveCollectionSpec() (kpi/collection ở đây, reminder-events/
 * academic-calendar ở student-pack.ts) — tránh lặp try/catch rời rạc từng nơi.
 */
export function resolveCollectionSpecOrError(
  el: HTMLElement,
  context: string,
  c: unknown,
  ctx: WidgetCtx,
  fallbackView: CollectionViewType = "list"
): { source: DataSourceDef; query: CollectionQuery | undefined; view: CollectionViewConfig } | undefined {
  try {
    return resolveCollectionSpec(c, ctx, fallbackView);
  } catch (err) {
    renderWidgetError(el, err, context);
    return undefined;
  }
}

// S26c — chip nguồn TỰ SUY từ Entity đang bind (Nguyên: "chip nguồn không fetch từ entity đc à?").
// Hàm THUẦN dùng CHUNG cho mọi widget data (collection, academic-calendar…) — trước đây logic này
// nằm lặp trong render collection; tách ra để academic-calendar và các widget khác không phải copy.
// Gõ tay `sourceTag` chỉ là override; để trống thì render gọi hàm này sinh nhãn từ chính `source`.
export function deriveSourceTag(source: unknown): string {
  const s = source as { kind?: string; property?: string; equals?: string; tag?: string; path?: string };
  if (!s || typeof s !== "object") return "";
  switch (s.kind) {
    case "property":
      return s.equals ? `${s.property}: ${s.equals}` : String(s.property || "");
    case "tag":
      return `#${String(s.tag || "").replace(/^#/, "")}`;
    case "folder":
      return String(s.path || "");
    case "task":
      return "task";
    case "nocodb":
      return "NocoDB";
    default:
      return String(s.kind || "");
  }
}

// S27 — chip nguồn .pdw-sec-src (icon database + nhãn) dùng CHUNG cho header kiểu section của mọi
// widget data. academic-calendar gắn chip SAU khi source phân giải (async) nên tách riêng hàm này
// thay vì gộp cả icon+title vào 1 helper một-phát.
export function appendSectionChip(host: HTMLElement, tag: string): void {
  if (!tag) return;
  const src = host.createSpan({ cls: "pdw-sec-src mono" });
  setIcon(src.createSpan({ cls: "pdw-sec-src-ic" }), "database");
  src.createSpan({ text: tag });
}

// S20.1 — lịch địa phương (toISOString quy về UTC ⇒ lệch 1 ngày ở múi giờ phía đông). Export để
// builtin-widgets.ts (collectionSamples) import — chỉ 1 caller, không thuộc SHARED_INFRA nhưng
// vẫn phải sống ở registry.ts vì thân hàm collectionSamples dời nguyên byte gọi `sampleDate(...)`.
export const sampleDate = offsetLocalYmd;

/**
 * Kiểu widget có ô `key` ĐANG HIỆN với config này không — ô có `dependsOn` chỉ tính khi ô cha đang chọn đúng giá trị
 * (ô cha là select chưa chọn → lựa chọn đầu, như panel). Kiểu gộp (#31) có ô của mọi biến thể, nên hỏi "có ô title
 * không" phải theo biến thể đang chọn.
 */
export function hasActiveField(def: WidgetDef | undefined, config: Record<string, unknown>, key: string): boolean {
  const fields = def?.fields ?? [];
  const valueOf = (k: string): string => {
    const cur = config[k];
    if (cur !== undefined && cur !== null) return `${cur as string}`;
    const parent = fields.find((f) => f.key === k);
    return parent?.type === "select" && parent.options?.length ? parent.options[0] : "";
  };
  return fields.some((f) => f.key === key && (!f.dependsOn || f.dependsOn.values.includes(valueOf(f.dependsOn.key))));
}

/** Resolve shell chuẩn từ def: `shell` thắng (hàm → theo config của widget); fallback cờ cũ bare/flush; mặc định "standard". */
export function resolveWidgetShell(def: WidgetDef | undefined, config: Record<string, unknown>): WidgetShell {
  if (def?.shell) return typeof def.shell === "function" ? def.shell(config) : def.shell;
  if (def?.bare) return "bare";
  if (def?.flush) return "flush";
  return "standard";
}
