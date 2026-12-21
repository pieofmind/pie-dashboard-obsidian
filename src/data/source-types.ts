import type { StatusScale } from "./status-scale";
import type { CondRule } from "./cond-format";
import type { NumberFormatKind } from "./number-format";
import { App } from "obsidian";
import type { PartialEntitySchema } from "./entity-schema";

/** Adapter nào giải nguồn này. Discriminant = `kind`. */
export type DataSourceKind =
  | "folder"
  | "tag"
  | "property"
  | "task"
  | "bases"
  | "dataview"
  | "nocodb"
  | "csv"
  | "mdtable"
  | "vaultfile"
  | "airtable"
  | "supabase"
  | "notion"
  | "googlesheets"
  | "googlecalendar"
  | "googletasks"
  | "garmin"
  | "apijson"
  | "jsonfile";

interface BaseSource {
  kind: DataSourceKind;
  limit?: number;
}
export interface FolderSource extends BaseSource {
  kind: "folder";
  path: string;
  recursive?: boolean;
  extensions?: string[];
}
export interface TagSource extends BaseSource {
  kind: "tag";
  tag: string;
  includeChildren?: boolean;
}
export interface PropertySource extends BaseSource {
  kind: "property";
  property: string;
  equals?: string | number | boolean;
  exists?: boolean;
  folder?: string;
}
export interface TaskSource extends BaseSource {
  kind: "task";
  path?: string;
  status?: "open" | "done" | "any";
}
/** Đọc 1 file .base (interop). */
export interface BasesSource extends BaseSource {
  kind: "bases";
  file: string;
}
/** CN1 — đọc 1 file .csv trong vault → fact rows (hạ tầng dùng chung ở tabular.ts). */
export interface CsvSource extends BaseSource {
  kind: "csv";
  file: string;
}
/** CN2 — đọc bảng Markdown ĐẦU TIÊN trong 1 file .md của vault → fact rows (mirror CsvSource). */
export interface MdtableSource extends BaseSource {
  kind: "mdtable";
  file: string;
  /** #40 — đọc ô thô, không chuẩn hoá ngày/số (bảng dữ liệu của widget hiển thị). */
  raw?: boolean;
}
/** #79 — mảng dòng (`rowsPath`, đường dẫn chấm; rỗng = cả file) trong 1 file .json của vault — bản cục bộ của ApiJsonSource. */
export interface JsonFileSource extends BaseSource {
  kind: "jsonfile";
  file: string;
  rowsPath: string;
}
/** #41 — mọi tệp trong vault (tên, thư mục, ngày sửa, tag); `folder` thu hẹp, trống = toàn vault. */
export interface VaultFileSource extends BaseSource {
  kind: "vaultfile";
  folder?: string;
}
/** Chạy nguồn Dataview `pages()` (gated). */
export interface DataviewSource extends BaseSource {
  kind: "dataview";
  query: string;
}
/**
 * Nguồn remote NocoDB (AD-7/AD-9). Chỉ mang `connectionId` + resource-selector;
 * endpoint/token KHÔNG ở đây — resolve từ settings.connections[connectionId] + secrets.
 */
export interface NocoDBSource extends BaseSource {
  kind: "nocodb";
  connectionId: string;
  tableId?: string; // v2: table id
  viewId?: string;
  projectId?: string; // v1: project/base id
  tableName?: string; // v1: table name
}
/**
 * Nguồn remote Airtable (CN4). Mirror NocoDBSource — chỉ mang định danh (connectionId +
 * resource-selector); PAT (token) KHÔNG ở đây, resolve từ settings.connections[connectionId] +
 * secrets. `baseId` là mã base Airtable (vd "appXXXXXXXXXXXXXX") — thường trùng config.baseId của
 * connection (mỗi connection Airtable gắn 1 base), source giữ lại để tự chứa tham số truy vấn.
 */
export interface AirtableSource extends BaseSource {
  kind: "airtable";
  connectionId: string;
  baseId: string;
  tableId: string; // id hoặc tên bảng (Airtable List Records chấp nhận cả hai)
}
/**
 * Nguồn remote Supabase / PostgREST (CN5). Mirror AirtableSource — chỉ mang định danh
 * (connectionId + resource-selector); API key KHÔNG ở đây, resolve từ
 * settings.connections[connectionId] + secrets. `table` là tên bảng PostgREST (vd "orders").
 */
export interface SupabaseSource extends BaseSource {
  kind: "supabase";
  connectionId: string;
  table: string;
}
/**
 * Nguồn remote Notion (CN6). Mirror SupabaseSource — chỉ mang định danh (connectionId +
 * resource-selector); Integration Token KHÔNG ở đây, resolve từ settings.connections[connectionId]
 * + secrets. `databaseId` là ID database Notion (32 ký tự hex, lấy từ URL database).
 */
export interface NotionSource extends BaseSource {
  kind: "notion";
  connectionId: string;
  databaseId: string;
}
/**
 * Nguồn remote Google Sheets (CN7). Mirror các nguồn remote trước — chỉ mang định danh (connectionId
 * + resource-selector); token OAuth KHÔNG ở đây, resolve từ settings.connections[connectionId] +
 * secrets. `spreadsheetId` tùy chọn (mặc định lấy từ config connection — 1 connection = 1 spreadsheet,
 * theo mẫu Airtable baseId); `range` là vùng A1 (vd "Sheet1!A1:Z"). CN7.0 chỉ khai type; CN7.1 đọc thật.
 */
export interface GoogleSheetsSource extends BaseSource {
  kind: "googlesheets";
  connectionId: string;
  spreadsheetId?: string;
  range: string;
}
/** Ticket #2 — sự kiện của MỘT lịch Google (chỉ đọc). `calendarId` "primary" = lịch chính. */
export interface GoogleCalendarSource extends BaseSource {
  kind: "googlecalendar";
  connectionId: string;
  calendarId: string;
}
/** Ticket #2 — việc của MỘT danh sách Google Tasks (chỉ đọc). `taskListId` "@default" = danh sách mặc định. */
export interface GoogleTasksSource extends BaseSource {
  kind: "googletasks";
  connectionId: string;
  taskListId: string;
}
/** Nguồn dữ liệu Garmin Connect Personal API (daily-summary, sleep, body-battery, activities). */
export interface GarminSource extends BaseSource {
  kind: "garmin";
  connectionId: string;
  resourceType: "daily-summary" | "sleep" | "body-battery" | "activities";
  daysBack?: number;
}
/** #79 — định dạng tham số ngày gửi cho API JSON. */
export type ApiJsonDateFormat = "YYYY-MM-DD" | "DD/MM/YYYY" | "unix";
/**
 * #79 — nguồn API JSON: `path` ghép sau URL gốc của kết nối, `rowsPath` là đường dẫn chấm tới mảng dòng (vd `data.facts`).
 * `dateParams` có = gửi khoảng ngày của Dashboard theo tên tham số này. `range` KHÔNG lưu: CollectionService gắn lúc tải.
 */
export interface ApiJsonSource extends BaseSource {
  kind: "apijson";
  connectionId: string;
  path: string;
  rowsPath: string;
  dateParams?: { from: string; to: string; format: ApiJsonDateFormat };
  range?: { from: string; to: string };
}
export type DataSourceDef =
  | FolderSource
  | TagSource
  | PropertySource
  | TaskSource
  | BasesSource
  | DataviewSource
  | NocoDBSource
  | CsvSource
  | MdtableSource
  | VaultFileSource
  | AirtableSource
  | SupabaseSource
  | NotionSource
  | GoogleSheetsSource
  | GoogleCalendarSource
  | GoogleTasksSource
  | GarminSource
  | ApiJsonSource
  | JsonFileSource;

/** Item đã chuẩn hoá — mọi view render từ shape này. Lean, không entity/relation/inferred. */
export interface CollectionItem {
  id: string;
  sourceKind: DataSourceKind;
  path?: string;
  title: string;
  properties: Record<string, unknown>;
  tags: string[];
  links: string[];
  cover?: string;
  date?: string;
  status?: string;
}

export interface FilterClause {
  property: string;
  op:
    | "eq" | "neq" | "contains" | "exists"
    | "gt" | "lt"
    /** So sánh BAO GỒM biên — control phạm vi ngày/thanh trượt dùng cặp này. */
    | "gte" | "lte"
    | "before" | "after" | "in" | "nin";
  value?: unknown;
  /** Cặp gte/lte do control phạm vi ngày phát — để Widget chuyển sang Phương diện ngày của nó (#54). */
  range?: true;
}
export interface SortClause {
  property: string;
  direction: "asc" | "desc";
}
export interface CollectionQuery {
  filter?: { and?: FilterClause[]; or?: FilterClause[] };
  sort?: SortClause[];
  groupBy?: string;
  limit?: number;
}

/* ============================================================
   AD-10 / S9.1 — DataSpec: mô tả truy vấn TỔNG HỢP chuẩn hoá.
   Nguồn (DataSourceDef) + bộ lọc vẫn nằm ở config widget; DataSpec
   chỉ chuẩn hoá phần dimension/measure/sort/limit để mọi chart
   dùng CHUNG một engine (query.aggregate).
   ============================================================ */

/** Phép đo hỗ trợ (S9.4a mở rộng: count-distinct / median / percent-of-total). */
export type MeasureAgg =
  | "count"
  | "sum"
  | "avg"
  | "min"
  | "max"
  | "count-distinct"
  | "median"
  | "percent-of-total"
  /** #36 — giá trị của bản ghi có ngày mới nhất theo Field ngày của View/Entity (khác "last" của dc-*: theo thứ tự dòng). */
  | "last";

/**
 * NGUỒN SỰ THẬT DUY NHẤT của danh sách phép tính (runtime).
 * Mọi nơi cần liệt kê/validate agg PHẢI import hằng số này — cấm chép mảng literal.
 * Lý do: từng có bản sao 5-phép ở store.ts + chart-pack.ts trong khi type/panel đã 8
 * → agg mới bị âm thầm ép về "count" (sai số liệu, không báo lỗi).
 * Guard `verify:agg-registry` chặn tái phạm.
 */
/** Phép gộp của widget Data & Charts (dc-*): thêm "last" (giá trị cuối), không có count-distinct/median. */
export const DC_AGGS = ["sum", "avg", "count", "last", "max", "min"] as const;

export const MEASURE_AGGS: MeasureAgg[] = [
  "count",
  "sum",
  "avg",
  "min",
  "max",
  "count-distinct",
  "median",
  "percent-of-total",
  "last",
];

/** #52 — "quarter"/"year" là mức Xem chi tiết Năm → Quý → Tháng → Ngày. */
export type DateGranularity = "day" | "week" | "month" | "quarter" | "year";

export interface Measure {
  agg: MeasureAgg;
  /** Property số cần đo. Bỏ trống khi agg="count". */
  prop?: string;
  label?: string;
  /** #63 — Chỉ số tính bằng biểu thức (`[prop]`, `[id › field]` qua Quan hệ); có `expr` thì không gộp `prop`. */
  expr?: string;
  /** "aggregate" (mặc định) = Sau khi gộp; "row" = Trên từng dòng, chỉ Field của chính Entity. */
  stage?: "row" | "aggregate";
  /** #60 — phép tính chạy SAU khi gộp, trên hàng đã sắp xếp, theo từng nhóm Breakdown; thiếu = Không. */
  calc?: RunningCalc;
}

/** #60 — Lũy kế · Chênh lệch với dòng trước · % chênh lệch với dòng trước. */
export type RunningCalc = "running" | "diff" | "pct-diff";

/**
 * S9.4b — khoảng thời gian hạng nhất của DataSpec. `{last,unit}` = n mốc gần nhất
 * (tính CẢ mốc hiện tại); `{all:true}` = không giới hạn.
 */
export type DateRange =
  | { last: number; unit: "day" | "week" | "month" }
  | { all: true }
  /** S11.4 — khoảng TUYỆT ĐỐI người dùng chọn trên lịch. Chuỗi "YYYY-MM-DD". */
  | { from: string; to: string }
  /**
   * S11.6 — KỲ theo lịch. `offset` 0 = kỳ này (đầu kỳ → HÔM NAY), -1 = kỳ trước (trọn kỳ).
   * Tuần luôn bắt đầu Thứ Hai. Cố tình KHÔNG có tham số nào khác: mỗi ý đúng một cách hiểu.
   */
  | { period: DatePeriod; offset: number };

export type DatePeriod = "day" | "week" | "month" | "quarter" | "year";

export interface Dimension {
  prop: string;
  /** Có → coi prop là ngày và gộp theo bucket day/week/month. */
  granularity?: DateGranularity;
}

/**
 * S10.3 (AD-11) — Top/Bottom N + gộp phần còn lại thành "Khác".
 * `from` mặc định "top" (giữ hành vi cũ). `others:true` cộng dồn các nhóm bị cắt
 * thành 1 dòng "Khác" — mọi phép phụ thuộc tổng (percent-of-total) đã tính trên
 * TỔNG ĐẦY ĐỦ trước khi cắt nên dòng Khác không làm sai tỉ trọng (sửa lỗi rings).
 */
export interface LimitSpec {
  n: number;
  from?: "top" | "bottom";
  others?: boolean;
  /** Chỉ gộp "Khác" khi phần cắt có ≥ minRest nhóm; ít hơn thì giữ tên từng nhóm (dc-pie cũ: 4 nhóm hiện đủ 4, #37). */
  minRest?: number;
}

export interface DataSpec {
  dimension?: Dimension;
  breakdown?: Dimension;
  /** #38 — trục Cột của ma trận (Phương diện × Breakdown × Cột). Chỉ Kiểu khai `supportsColumn` nhận. */
  column?: Dimension;
  measures: Measure[];
  sort?: { by: "dimension" | "measure"; measureIndex?: number; dir: "asc" | "desc" };
  /** Số cũ = tương thích ngược, tương đương `{n, from:"top"}`. */
  limit?: number | LimitSpec;
  /** S9.4b — cửa sổ thời gian áp cho dimension ngày. Thiếu → suy từ field cũ `days`. */
  dateRange?: DateRange;
  /**
   * S9.4a — với phép tính KHÁC `count`, nhóm không có giá trị số bị ẨN mặc định (giống Looker).
   * Bật cờ này để hiện lại chúng với giá trị 0. `count` không bị ảnh hưởng.
   */
  showEmpty?: boolean;
  /** #59 — widget ghi đè So sánh của Dashboard ("off" = Tắt); thiếu = Theo dashboard. Chỉ có nghĩa khi có Field ngày. */
  compare?: "off" | "previous" | "yoy";
  /** #59 — Kỳ khi ghi đè (không có Phạm vi ngày); thiếu = Kỳ của Dashboard. */
  comparePeriod?: "week" | "month" | "quarter" | "year";
}

export type CollectionViewType = "list" | "table" | "gallery" | "calendar" | "board" | "timeline";
export interface CollectionViewConfig {
  view: CollectionViewType;
  visibleProps?: string[];
  propTypes?: Record<string, "text" | "number" | "date" | "checkbox" | "status" | "progress" | "url">;
  /** Tên cột hiển thị cho property (vd amount → "Số tiền"); thiếu thì hiện tên property. */
  propLabels?: Record<string, string>;
  /** #21 — ngưỡng Trạng thái theo property (từ Measure của Entity; widget ghi đè). Có thì ô số được tô chấm + chữ. */
  propStatus?: Record<string, StatusScale>;
  /** #65 — quy tắc định dạng có điều kiện theo property (Field của Entity; widget ghi đè). */
  propRules?: Record<string, CondRule[]>;
  /** #35 — định dạng số theo property (từ Field của Entity); ô bảng in cùng kiểu với KPI. */
  propFormat?: Record<string, NumberFormatKind>;
  /** #35 — đơn vị theo property (cho định dạng thời lượng). */
  propUnit?: Record<string, string>;
  groupProp?: string;
  dateProp?: string;
  coverProp?: string;
  statusProp?: string;
  titleProp?: string;
  cardSize?: "compact" | "cozy" | "large";
  showProps?: boolean;
}

export interface CollectionWidgetConfig {
  source: DataSourceDef;
  query?: CollectionQuery;
  viewConfig: CollectionViewConfig;
  title?: string;
}

/** Bản ghi thô adapter phát ra; normalize biến thành CollectionItem. */
export interface RawRecord {
  path?: string;
  title?: string;
  frontmatter?: Record<string, unknown>;
  tags?: string[];
  links?: string[];
  extra?: Record<string, unknown>;
}

/** Tuỳ chọn một lần đọc nguồn. */
export interface AdapterQueryOpts {
  fields?: readonly string[];
  /**
   * #80 — trao từng trang dòng thô ngay khi về rồi bỏ (dựng bảng tổng hợp không giữ dòng thô). Adapter hiểu tuỳ chọn
   * này trả `[]`; adapter không hiểu trả đủ dòng như cũ (người gọi tự gộp).
   */
  onPage?: (rows: RawRecord[], progress: { done: number; total?: number }) => void;
  /**
   * Báo "còn sống" sau mỗi trang về: thời hạn chờ mạng tính theo KHÔNG CÓ TIẾN TRIỂN, không theo tổng thời gian — bảng lớn
   * tải nhiều trang lâu hơn thời hạn vẫn xong. Adapter không phân trang bỏ qua được (khi đó thời hạn = cả lần gọi).
   */
  onProgress?: () => void;
  /** #80 — chỉ dòng có `field` ≥ ngày `from` ("YYYY-MM-DD"); chỉ khi adapter khai `supportsSince`. */
  since?: { field: string; from: string };
}

export interface DataSourceAdapter {
  kind: DataSourceKind;
  label: string;
  isAvailable(app: App): boolean;
  /** #77 — `opts.fields`: chỉ lấy các cột này (Dashboard biết widget dùng gì); thiếu = mọi cột. */
  query(app: App, source: DataSourceDef, opts?: AdapterQueryOpts): Promise<RawRecord[]>;
  /** #80 — adapter hiểu `opts.since` (lọc ở nguồn theo Field ngày) → bảng tổng hợp chỉ tải phần mới. */
  supportsSince?: boolean;
  /**
   * #81 — số dòng thô của nguồn, RẺ (một request, không tải dòng) để chọn mức trước khi nạp: thô / bảng tổng hợp / chặn.
   * undefined = nguồn không cho biết. Adapter không cài → service quyết mức sau lần nạp đầu.
   */
  countRows?(app: App, source: DataSourceDef): Promise<number | undefined>;
  /**
   * S17.3 (AD-12 R3) — đọc schema đã KHO CÔNG BỐ sẵn, đổ vào nhánh giữa của `mergeEntitySchema()`
   * (tham số `published`). Tuỳ chọn — đặt trên ADAPTER (không trên `ConnectionType`, xem
   * connection-types.ts): nguồn tệp trong vault (csv/xlsx/mdtable, thêm sau) không có
   * `ConnectionType` nào, đặt sai tầng thì cả họ nguồn đó vĩnh viễn không khai được schema.
   *
   * Cùng hợp đồng với `ConnectionType.listResources?()`:
   * - trả `null`/rỗng = KHÔNG đọc được schema → rơi về suy kiểu (AD-11). Trạng thái BÌNH THƯỜNG,
   *   không phải lỗi.
   * - NÉM = gọi được nhưng server từ chối (token sai/thiếu quyền) → UI hiện lỗi, vẫn cho khai tay.
   *
   * Adapter không cài → mọi thứ chạy như cũ (tương thích ngược, AC7).
   */
  describeResource?(app: App, source: DataSourceDef): Promise<PartialEntitySchema | null>;
}
