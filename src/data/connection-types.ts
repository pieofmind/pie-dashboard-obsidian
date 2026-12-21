import type { DataSourceAdapter } from "./source-types";
import { nocodbConnectionType } from "./nocodb";
import { airtableConnectionType } from "./airtable";
import { supabaseConnectionType } from "./supabase";
import { notionConnectionType } from "./notion";
import { googleSheetsConnectionType } from "./google-oauth";
import { googleCalendarConnectionType } from "./google-calendar";
import { googleTasksConnectionType } from "./google-tasks";
import { googleConnectionType } from "./google-account";
import { garminConnectionType } from "./garmin";
import { apiJsonConnectionType } from "./apijson";

/**
 * ConnectionType descriptor (AD-9): mỗi adapter remote khai báo một type → settings-UI + wizard
 * render GENERIC theo mô tả field. Thêm nguồn mới = đăng ký thêm một ConnectionType, KHÔNG viết lại UI.
 */

/** Một ô nhập trong form connection/resource (settings-UI + wizard đọc để render). */
export interface FieldSpec {
  key: string;
  label: string;
  type: "text" | "password" | "number" | "select";
  placeholder?: string;
  options?: string[];
  default?: string | number;
  /**
   * Chỉ hiện field này khi `config[key]` của CHÍNH connection nằm trong `values`.
   * Dùng cho resourceFields: NocoDB v2 cần tableId/viewId, v1 cần projectId/tableName —
   * hiện cả 4 làm người dùng tưởng phải khai lại từ đầu.
   */
  dependsOn?: { key: string; values: string[] };
}

/** Một lựa chọn tài nguyên (bảng/sheet) lấy được từ server — chọn 1 dòng là điền xong resourceFields. */
export interface ResourceOption {
  label: string;
  /** Giá trị điền vào resourceFields tương ứng (vd { tableId: "t1" }). */
  values: Record<string, string>;
}

/**
 * Giá trị hiệu lực của một config key: thiếu trong config thì suy về `default` của configFields
 * (adapter cũng làm vậy — `config.apiVersion || "v2"`), nếu không sẽ ẩn nhầm field của
 * connection tạo trước khi key đó tồn tại.
 */
function effectiveConfig(ct: ConnectionType, config: Record<string, unknown>, key: string): string {
  const raw = config[key];
  if (raw !== undefined && raw !== null && `${raw as string}` !== "") return `${raw as string}`;
  const spec = ct.configFields.find((f) => f.key === key);
  return spec?.default !== undefined ? String(spec.default) : "";
}

/** ConnectionType ứng với một `kind` nguồn, hoặc undefined nếu đó là nguồn vault. */
export function remoteTypeOf(kind: string | undefined): ConnectionType | undefined {
  return kind ? CONNECTION_TYPES.find((t) => t.type === kind) : undefined;
}

/** resourceFields cần hiện với connection có `config` này (lọc theo `dependsOn`). Thuần. */
export function visibleResourceFields(
  ct: ConnectionType,
  config: Record<string, unknown>
): FieldSpec[] {
  return ct.resourceFields.filter(
    (f) => !f.dependsOn || f.dependsOn.values.includes(effectiveConfig(ct, config, f.dependsOn.key))
  );
}

/**
 * Resolver cho adapter đọc config + secret của connection mà source trỏ tới.
 * Trả undefined khi connectionId không khớp connection nào (nguồn chưa cấu hình).
 */
export type ConnResolver = (
  connectionId: string
) => { config: Record<string, unknown>; secret?: string } | undefined;

/**
 * CN7.0 — GHI lại secret của một connection (đường ngược của ConnResolver). Chỉ connector OAuth
 * (Google) dùng: sau khi refresh access token phải lưu bó token mới. Connector cũ bỏ qua tham số này.
 */
export type ConnPersist = (connectionId: string, secret: string) => Promise<void>;

/** CN7.0 — bó token OAuth mà `oauth.authorize()` trả về (lưu vào secret dưới dạng JSON). */
export interface OAuthTokenBundle {
  access: string;
  refresh: string;
  expiry: number;
}

export interface ConnectionType {
  type: string;
  /**
   * Loại NGUỒN gắn vào một kết nối tài khoản (vd Calendar/Tasks/Sheets → kết nối "google"). Có mặt = loại này không
   * tự là một kết nối: không hiện ở bước chọn loại, và wizard lấy kết nối thuộc `accountType` cho nó.
   */
  accountType?: string;
  label: string;
  icon?: string;
  /** Field non-secret lưu trong connection.config. */
  configFields: FieldSpec[];
  /** Field secret lưu gián tiếp qua settings.secrets[secretRef]. */
  secretFields: FieldSpec[];
  /** Field resource-selector nằm trên từng source (tableId/viewId…), KHÔNG trong connection. */
  resourceFields: FieldSpec[];
  /**
   * Tuỳ chọn — liệt kê tài nguyên chọn được từ server để wizard hiện dropdown thay vì bắt gõ ID tay.
   * Trả `[]` = không hỗ trợ / chưa đủ cấu hình → UI phải fallback về ô nhập tay.
   * Ném lỗi = gọi được nhưng server từ chối (token sai/mạng) → UI hiện lỗi + vẫn cho nhập tay.
   */
  listResources?(ctx: { config: Record<string, unknown>; secret?: string }): Promise<ResourceOption[]>;
  /**
   * CN7.0 — mô tả connector là OAuth: `authorize()` chạy luồng Connect (PKCE + loopback) và trả bó
   * token để settings-UI lưu vào secret. Có mặt = settings-tab render nút "Connect" thay ô password.
   * 4 connector cũ KHÔNG khai (optional).
   */
  oauth?: {
    scopes?: string[];
    authorize(ctx: { config: Record<string, unknown>; secret?: string }): Promise<OAuthTokenBundle>;
  };
  /** `persist` (optional, thứ 2) — connector OAuth ghi lại token sau refresh; connector cũ bỏ qua. */
  /** Vắng = loại kết nối tài khoản thuần (adapter nằm ở các loại nguồn có `accountType`). */
  makeAdapter?(resolve: ConnResolver, persist?: ConnPersist): DataSourceAdapter;
}

/** Nguồn loại `ct` có dùng được kết nối loại `connType` không (cùng loại, hoặc `ct` là nguồn của loại tài khoản đó). Thuần. */
export function acceptsConnection(ct: Pick<ConnectionType, "type" | "accountType">, connType: string): boolean {
  return ct.type === connType || ct.accountType === connType;
}

/** Loại hiện ở bước "Thêm kết nối": bỏ các loại nguồn của một tài khoản (chúng đi theo kết nối tài khoản). Thuần. */
export function addableConnectionTypes<T extends Pick<ConnectionType, "accountType">>(types: T[]): T[] {
  return types.filter((t) => !t.accountType);
}

/** Registry ConnectionType. CN4 thêm Airtable, CN5 Supabase, CN6 Notion, CN7 Google Sheets; xlsx thêm sau = push thêm entry. */
export const CONNECTION_TYPES: ConnectionType[] = [
  nocodbConnectionType,
  airtableConnectionType,
  supabaseConnectionType,
  notionConnectionType,
  googleConnectionType,
  googleSheetsConnectionType,
  googleCalendarConnectionType,
  googleTasksConnectionType,
  garminConnectionType,
  apiJsonConnectionType,
];
