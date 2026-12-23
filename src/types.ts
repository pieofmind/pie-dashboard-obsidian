import type { RelationDef } from "./data/relations";
import type { ModelLayout } from "./data/relation-model";
import {
  CollectionQuery,
  CollectionViewConfig,
  DataSourceDef,
  MeasureAgg,
} from "./data/source-types";
import { PropType } from "./data/field-types";
import type { PartialEntitySchema } from "./data/entity-schema";
import type { StatusScale } from "./data/status-scale";
import type { CondRule } from "./data/cond-format";
import type { NumberFormatKind } from "./data/number-format";

/** Một widget đặt trên grid: vị trí {x,y}, kích thước {w,h} (đơn vị cột/hàng gridstack) + config riêng. */
export interface WidgetInstance {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  config: Record<string, unknown>;
}

/** Một dashboard = tên + danh sách widget. */
export interface DashboardDef {
  id: string;
  name: string;
  widgets: WidgetInstance[];
  theme?: DashboardThemeConfig;
  cover?: DashboardCoverConfig;
  locked?: boolean;
  role?: "editor" | "viewer";
  /** Ghim lên đầu danh sách trong Dashboard switcher. Optional — không cần migration. */
  pinned?: boolean;
  /** S14.2 — ẩn sidebar trang trí (logo/đồng hồ/nav tĩnh). Bật để dashboard rộng hết cỡ. */
  hideSidebar?: boolean;
  /** Bố cục đầu trang: "search" = tiêu đề + thanh tìm kiếm giữa trang; thiếu = bố cục dữ liệu (ảnh bìa + lưới). */
  layout?: "data" | "search";
  /** S14.4 — nav sidebar tuỳ chỉnh (nhóm + mục). Thiếu → tự liệt kê dashboard. */
  sidebarNav?: import("./widgets/sidebar-nav").NavGroupCfg[];
  /** #45 — Màu theo nhãn: nhãn → ô Phân loại (c1..c5), KHÔNG mã màu. Ghi im lặng lúc vẽ. */
  labelColors?: Record<string, string>;
  /** #59 — So sánh mặc định cho mọi widget của dashboard (widget ghi đè được). Thiếu = Tắt. */
  compare?: import("./data/compare-period").CompareSetting;
  /** #72 — Entity người dùng gắn vào Dashboard (kể cả chưa widget nào dùng). Thiếu = chỉ Entity widget dùng (Q7, không migration). */
  entityIds?: string[];
}

/**
 * AD-12 R2 — ngữ nghĩa MỘT trường dữ liệu: là chiều hay số đo, kiểu gì, đơn vị gì, gộp mặc định
 * thế nào. Sống trên `CollectionDef.schema` (Entity), KHÔNG trên widget — mọi widget dùng chung
 * một Entity đọc ra CÙNG một FieldSpec, không tự suy lại (S17.1 chỉ khai kiểu + logic hoà ba
 * nguồn; đọc schema từ kho là S17.3, panel Dữ liệu đọc/ghi là S17.4).
 */
export interface FieldSpec {
  key: string;
  label: string;
  role: "dimension" | "measure";
  /** Tái dùng PropType của AD-11 (đã có "unknown" từ S15.3) — CẤM dựng thang kiểu thứ hai. */
  type: PropType;
  /** Siêu dữ liệu HIỂN THỊ (AD-12 R13) — không tham gia tính toán, không tự quy đổi tiền tệ. */
  unit?: string;
  /** Tái dùng MeasureAgg — nguồn sự thật duy nhất `src/data/source-types.ts` (guard verify:agg-registry). */
  defaultAgg?: MeasureAgg;
  /** #21 — ngưỡng Trạng thái 4 mức của Measure (ADR-0011): mọi widget dùng Measure này tô cùng mức. */
  status?: StatusScale;
  /** #35 — định dạng số của Field (ADR-0003): mọi biểu đồ/bảng dùng Field này in cùng kiểu; widget ghi đè được. */
  numberFormat?: NumberFormatKind;
  /** #65 — định dạng có điều kiện của Field: quy tắc tô ô (màu chỉ qua Vai trò, ADR-0011); widget ghi đè được. */
  rules?: CondRule[];
}

/**
 * AD-12 R7 — trường tính toán khai RÕ giai đoạn tính, không giấu trong cú pháp biểu thức.
 * `stage: "row"` = tính trên TỪNG DÒNG trước khi gộp (vd `profit = revenue - cost`, ra một
 * measure bình thường). `stage: "aggregate"` = tính SAU KHI GỘP, biểu thức chỉ tham chiếu measure
 * ĐÃ gộp (vd `ROAS = revenue / spend`) — tránh bẫy Looker: chia trên từng dòng rồi cộng tỉ lệ lại
 * ra ROAS sai. Story S17.1 chỉ khai KIỂU; parser biểu thức (S18.1) và pipeline hai giai đoạn
 * (S18.2) là story riêng, CHƯA cài ở đây.
 */
export interface CalculatedField {
  key: string;
  label: string;
  stage: "row" | "aggregate";
  expr: string;
  type: PropType;
  unit?: string;
  defaultAgg?: MeasureAgg;
}

/**
 * AD-12 R2/R4 — ngữ nghĩa TOÀN BỘ một Entity: family (hình dạng dữ liệu) + danh sách field +
 * trường tính toán tuỳ chọn. Nguồn sự thật DUY NHẤT về ngữ nghĩa field — panel Dữ liệu và
 * `aggregate()` đọc ngữ nghĩa TỪ ĐÂY; widget giữ phần *chọn* (`DataSpec` của AD-10), cấm tự suy
 * ngữ nghĩa (AD-11 R1: đường ghi đè `DataSpec.fieldTypes` đã khai tử, dời hẳn về đây).
 */
export interface EntitySchema {
  /** "document" = nguồn trả note có danh tính (property/folder/tag/task); "fact" = nguồn trả
   * hàng của một bảng (csv/nocodb/…) — AD-12 R4. Suy family theo hình dạng dữ liệu KHÔNG thuộc
   * phạm vi S17.1 (xem `src/data/entity-schema.ts`). */
  family: "document" | "fact";
  fields: FieldSpec[];
  calculated?: CalculatedField[];
}

/** Entity/Data layer: một tập bản ghi vault-backed có thể tái dùng ở nhiều view/widget. */
export interface CollectionDef {
  id: string;
  name: string;
  entityType?: string;
  source: DataSourceDef;
  /**
   * Schema khai tay (CONTEXT.md): phần ngữ nghĩa Field người dùng tự khai, THƯA — không phải danh sách Field
   * của Entity. Muốn danh sách Field thì hỏi Schema hiệu lực (data/effective-schema.ts). Tuỳ chọn: dữ liệu cũ
   * (chưa có field này) đọc nguyên trạng, KHÔNG cần migration/bump DATA_VERSION (AC8).
   */
  schema?: PartialEntitySchema;
  /**
   * S17.5 (AD-12 R5) — bản CHỤP schema kho công bố (`describeResource()`) tại lần đọc THÀNH CÔNG
   * gần nhất. Nguồn DUY NHẤT để phát hiện kho đã TỰ ĐỔI so với "trước đây" — KHÁC `schema` (ghi
   * đè thưa, chỉ có gì người dùng thật sự khai) và khác gọi `describeResource()` trực tiếp (luôn
   * là "bây giờ", tự nó không cho biết "trước đây là gì"). Cập nhật ở
   * `DashboardStore.updatePublishedSnapshot()` — LUÔN sau khi đã so với giá trị CŨ (thứ tự bắt
   * buộc, xem `diffAgainstSnapshot()` ở `data/schema-drift.ts` — cập nhật trước khi so sẽ làm
   * lệch không bao giờ báo được). Tuỳ chọn: dữ liệu cũ (chưa có field này) đọc nguyên trạng, KHÔNG
   * cần migration/bump DATA_VERSION.
   */
  publishedSnapshot?: PartialEntitySchema;
}

/** View layer: filter/query + cách render, tách khỏi widget và layout. */
export interface SavedViewDef {
  id: string;
  collectionId: string;
  name: string;
  query?: CollectionQuery;
  config: CollectionViewConfig;
  /** S30 — dashboard "sở hữu" View này. undefined = dùng chung (shared/global). Optional: dữ liệu cũ
   * đọc nguyên trạng; migration v15→v16 điền chủ theo usage. */
  dashboardId?: string;
}

export type DashboardThemeId =
  | "cozy"
  | "academia"
  | "soft-pink"
  | "enterprise-clean"
  | "operations"
  | "obsidian"
  /** Theme theo Vai trò màu (ADR-0011) — dữ liệu ở theme-roles.ts. "obsidian" cũng là một Theme như vậy. */
  | "pie"
  | "flexoki"
  | "rose-pine"
  | "nord"
  | "catppuccin"
  | "kanagawa"
  | "walnut"
  /** Theme của bạn (file trong vault) — id = "user-<slug>". */
  | `user-${string}`
  /** Màu tuỳ chỉnh: accent + surface (màu nền) do người dùng chọn; sáng/tối tự suy từ nền. */
  | "custom";

export interface DashboardThemeConfig {
  id: DashboardThemeId;
  label: string;
  /**
   * S12.1 — chế độ hiển thị, ĐỘC LẬP với bản sắc theme (accent/font/bo góc).
   * "auto" = theo theme Obsidian đang dùng. "system" là tên cũ của "auto", vẫn đọc được.
   */
  mode: "light" | "dark" | "auto" | "system";
  accent: string;
  surface: string;
  radius: "soft" | "sharp" | "round";
  density: "cozy" | "compact" | "spacious";
  font: "system" | "serif" | "mono";
  cardStyle: "solid" | "outlined" | "glass" | "flat";
  /** Font tiêu đề / nội dung: obsidian | serif | sans | mono | dancing | pangolin | tên font đã cài. Trống = theo `font` cũ. */
  headFont?: string;
  /** Kiểu chữ tiêu đề: upper = VIẾT HOA, normal = viết thường; bỏ trống = giữ kiểu gốc từng widget. */
  headCase?: "upper" | "normal";
  bodyFont?: string;
  /** Ảnh nền sau các thẻ + độ trong của thẻ. Thiếu/rỗng = không ảnh nền. */
  background?: import("./data/dashboard-bg").DashboardBackground;
  /** Độ rộng tối đa vùng nội dung (px). Thiếu/0 = trải hết chiều ngang. */
  contentWidth?: number;
}

export interface DashboardCoverConfig {
  kind: "gradient" | "image" | "url" | "none";
  src?: string;
  avatar?: string;
  position?: string;
  height?: number;
}

export interface DashboardTemplateBundle {
  widgets: WidgetInstance[];
  collections?: CollectionDef[];
  views?: SavedViewDef[];
  theme?: DashboardThemeConfig;
  cover?: DashboardCoverConfig;
  sampleMode?: "hybrid" | "live" | "sample";
  /** #63 (Q5) — Quan hệ giữa các Entity của gói, để nhập lại không mất. */
  relations?: RelationDef[];
  /** #72 — Entity gắn vào Dashboard của gói (xem DashboardDef.entityIds). */
  entityIds?: string[];
}

export type DashboardTemplateCategory = "Personal" | "Business" | "Custom";

export interface SavedDashboardTemplate {
  id: string;
  name: string;
  desc?: string;
  icon?: string;
  category: DashboardTemplateCategory;
  themeId?: DashboardThemeId;
  bundle: DashboardTemplateBundle;
}

export interface SavedDashboardBundle {
  id: string;
  name: string;
  dashboard: DashboardDef;
  collections?: CollectionDef[];
  views?: SavedViewDef[];
  /** #63 (Q5) — Quan hệ giữa các Entity của gói. */
  relations?: RelationDef[];
}

/**
 * Kết nối nguồn remote (AD-9 Connection Registry). `type` khớp một ConnectionType đã đăng ký;
 * `config` giữ endpoint/tham số non-secret; secret sống ở `settings.secrets[secretRef]` (indirection).
 */
export interface Connection {
  id: string;
  type: string;
  label: string;
  config: Record<string, unknown>;
  secretRef?: string;
}

/** Cấu hình chung — bake convention vault để widget collection "chạy luôn". */
export interface SavedTheme {
  id: string;
  name: string;
  theme: DashboardThemeConfig;
}

export interface PluginSettings {
  /** Cấu hình thanh tìm kiếm chung (thanh ở bố cục Tập trung tìm kiếm) — cùng khoá với config widget search-bar. */
  searchBar?: Record<string, unknown>;
  /** Theme người dùng tự lưu (màu, font, card, mật độ, bo góc) — áp được cho mọi dashboard. */
  savedThemes?: SavedTheme[];
  defaultDateProp?: string;
  defaultCoverProp?: string;
  defaultStatusProp?: string;
  defaultTaskPath?: string;
  enableDataview?: boolean;
  enableBases?: boolean;
  /** Registry kết nối remote (AD-9). Opt-in — KHÔNG đưa vào DEFAULT_SETTINGS. */
  connections?: Connection[];
  /** Secret store gián tiếp (AD-9): secretRef → giá trị. Cảnh báo lộ qua vault sync, nên scope read-only. */
  secrets?: Record<string, string>;
  /** ADR-0008 — thư mục tạo file dashboard mới (file đã có thì nhận theo frontmatter, ở đâu cũng được). */
  dashboardFolder?: string;
  /** Màn hình nhà: dashboard mở khi khởi động / thay tab mới. Trống = dashboard đang mở. */
  homeDashboardId?: string;
  /** Mở dashboard nhà khi khởi động Obsidian. Mặc định tắt. */
  homeOnStartup?: boolean;
  /** Đã qua (hoặc bỏ qua) trình hướng dẫn lần đầu. */
  firstRunDone?: boolean;
  /** Cài mới, chưa xem tour hướng dẫn nhanh. */
  tourPending?: boolean;
  /** Chế độ riêng tư: plugin không gọi mạng (kết nối remote, thời tiết, nhúng web, ảnh URL ngoài). */
  offline?: boolean;
  /** Thay tab mới (trống) bằng dashboard nhà. Mặc định tắt. */
  homeReplaceNewTab?: boolean;
  /** Giao diện áp cho dashboard trống mới tạo (Gói/template/nhân bản giữ giao diện riêng). */
  defaultTheme?: DashboardThemeConfig;
  /** Bề ngang (px) dưới đó dashboard xếp một cột / nới thẻ hẹp. Mặc định 600 / 1200. */
  narrowPx?: number;
  mediumPx?: number;
  /** Mở note từ widget: tab hiện tại, tab mới hay chia đôi. */
  openNotesIn?: "same" | "tab" | "split";
  /** Vẽ lại widget khi note nguồn đổi. Mặc định bật. */
  liveRefresh?: boolean;
  /** Bỏ nhịp đồng hồ/hoạt ảnh khi tab hoặc cửa sổ khuất. Mặc định bật. */
  pauseAnimHidden?: boolean;
}

/** Toàn bộ dữ liệu plugin lưu vào data.json. `version` để migrate schema sau này. */
export interface PluginData {
  version: number;
  dashboards: DashboardDef[];
  activeDashboardId: string | null;
  collections?: CollectionDef[];
  views?: SavedViewDef[];
  customTemplates?: SavedDashboardTemplate[];
  settings?: PluginSettings;
  /**
   * ADR-0008 — "files" = dashboards sống trong note `.md` (data.json giữ `dashboards: []`, chỉ còn
   * registry Entity/View/settings). Thiếu = chế độ cũ, chờ DashboardFileSync migrate. Field tuỳ chọn,
   * không đổi hình dữ liệu cũ nên không bump DATA_VERSION; bước chuyển cần I/O vault nên nằm ở sync.
   */
  dashboardStorage?: "files";
  /**
   * #63 (ADR-0013) — Quan hệ nhiều–1 giữa các Entity, dùng chung mọi Dashboard (Q5). Field tuỳ chọn:
   * dữ liệu cũ không có = chưa có Quan hệ, không đổi hình dữ liệu cũ nên không bump DATA_VERSION.
   */
  relations?: RelationDef[];
  /**
   * #63 màn 10 — bố cục có tên của Mô hình dữ liệu (tập Entity + vị trí thẻ). Tuỳ chọn: dữ liệu cũ
   * không có = chỉ "Tất cả Entity" tự xếp; không đổi hình dữ liệu cũ nên không bump DATA_VERSION.
   */
  modelLayouts?: ModelLayout[];
}

export const DATA_VERSION = 33;

/** Convention mặc định của vault (duyệt: bake sẵn, override per-widget). */
export const DEFAULT_SETTINGS: PluginSettings = {
  defaultDateProp: "deadline",
  defaultCoverProp: "cover",
  defaultStatusProp: "status",
  defaultTaskPath: "",
  dashboardFolder: "Pie Dashboard",
};

export const VIEW_TYPE_DASHBOARD = "pie-dashboard-view";

/** Số cột grid + chiều cao mỗi hàng (px). */
export const GRID_COLUMNS = 12;
export const GRID_CELL_HEIGHT = 80;
