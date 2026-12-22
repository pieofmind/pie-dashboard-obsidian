import type { ConnectionType, ConnResolver, ResourceOption } from "./connection-types";
import type { PartialEntitySchema } from "./entity-schema";
import { DataSourceAdapter, RawRecord, SupabaseSource } from "./source-types";
import { httpGetJson, HttpStatusError, pickTitle } from "./remote-http";
import { vt } from "../i18n";

/** Field chưa hoà — trùng shape phần tử `PartialEntitySchema.fields` (không export type riêng ở entity-schema.ts). */
type PublishedField = NonNullable<PartialEntitySchema["fields"]>[number];

/** Cấu hình non-secret của một connection Supabase/PostgREST (đọc từ connection.config). */
export interface SupabaseConfig {
  /** vd "https://xxxx.supabase.co/rest/v1" (hoặc PostgREST self-host). Dấu `/` cuối bị bỏ khi dùng. */
  baseUrl?: string;
  ttlSec?: number;
}

/** Số dòng mỗi lần gọi (mirror NocoDB PAGE_SIZE — PostgREST không cap cứng nhưng 1000 an toàn). */
const PAGE_SIZE = 1000;
/** TRẦN an toàn khi kéo hết bảng — giống NocoDB/Airtable, tránh treo Obsidian trên bảng khổng lồ. */
const MAX_ROWS = 10000;

/**
 * CN5 — ánh xạ `format` (ưu tiên) / `type` OpenAPI/PostgREST → gợi ý PropType/role/defaultAgg,
 * mirror AIRTABLE_TYPE_MAP (airtable.ts) / UIDT_MAP (nocodb.ts). Chỉ liệt kê format XÁC ĐỊNH RÕ
 * ngữ nghĩa scalar; format lạ (bytea/interval/point/enum tuỳ biến…) KHÔNG có mặt ở đây → rơi về
 * "unknown" trong `mapSupabaseColumn()` (đoán sai kiểu là số ra sai).
 */
export const SUPABASE_FORMAT_MAP: Record<
  string,
  { type: "text" | "number" | "date" | "boolean"; role?: "dimension" | "measure"; defaultAgg?: "sum" | "avg" }
> = {
  // Số nguyên — thường là id/khoá/đếm, KHÔNG mặc định measure (giống ID/AutoNumber của NocoDB).
  integer: { type: "number", role: "dimension" },
  bigint: { type: "number", role: "dimension" },
  smallint: { type: "number", role: "dimension" },
  numeric: { type: "number", role: "measure", defaultAgg: "sum" },
  "double precision": { type: "number", role: "measure", defaultAgg: "sum" },
  real: { type: "number", role: "measure", defaultAgg: "sum" },
  boolean: { type: "boolean", role: "dimension" },
  "timestamp with time zone": { type: "date", role: "dimension" },
  "timestamp without time zone": { type: "date", role: "dimension" },
  timestamptz: { type: "date", role: "dimension" },
  timestamp: { type: "date", role: "dimension" },
  date: { type: "date", role: "dimension" },
  time: { type: "date", role: "dimension" },
  text: { type: "text", role: "dimension" },
  "character varying": { type: "text", role: "dimension" },
  varchar: { type: "text", role: "dimension" },
  character: { type: "text", role: "dimension" },
  char: { type: "text", role: "dimension" },
  uuid: { type: "text", role: "dimension" },
  json: { type: "text", role: "dimension" },
  jsonb: { type: "text", role: "dimension" },
  name: { type: "text", role: "dimension" },
};

/** Một cột trong `definitions[table].properties` của OpenAPI swagger `GET {baseUrl}/`. */
interface SupabaseColumnSpec {
  type?: string;
  format?: string;
}

/** `definitions` OpenAPI swagger 2.0 mà PostgREST tự công bố ở gốc `GET {baseUrl}/`. */
interface SupabaseOpenApiBody {
  definitions?: Record<string, { properties?: Record<string, SupabaseColumnSpec> }>;
}

/** Cột OpenAPI → field CHƯA HOÀ cho nhánh `published` (mirror `mapAirtableField`). Ưu tiên `format`
 * (chi tiết hơn `type` — vd cả integer/numeric đều `type:"number"` nhưng `format` mới phân biệt được). */
export function mapSupabaseColumn(name: string, spec: SupabaseColumnSpec): PublishedField {
  const key = String(name ?? "");
  const lookupKey = spec?.format || spec?.type;
  const mapped = lookupKey ? SUPABASE_FORMAT_MAP[lookupKey] : undefined;
  const field: PublishedField = { key, type: mapped?.type ?? "unknown" };
  if (mapped?.role) field.role = mapped.role;
  if (mapped?.defaultAgg) field.defaultAgg = mapped.defaultAgg;
  return field;
}

/**
 * Parse OpenAPI swagger body → fields của ĐÚNG bảng `table`. Bảng không có trong `definitions`
 * (hoặc không có `properties`) → `[]` — dùng CHUNG cho cả describeResource() (chặn/thiếu) lẫn test.
 */
export function parseSupabaseDefinitions(body: SupabaseOpenApiBody | null | undefined, table: string): PublishedField[] {
  const props = body?.definitions?.[table]?.properties;
  if (!props) return [];
  return Object.entries(props).map(([name, spec]) => mapSupabaseColumn(name, spec ?? {}));
}

/**
 * CN5 — 401/403 khi đọc OpenAPI: Supabase CHẶN anon key đọc `GET {baseUrl}/` từ 2026, KHÁC NocoDB
 * (nocodb.ts ném khi 403 meta vì NocoDB không chặn diện rộng như vậy). Đây là trạng thái BÌNH
 * THƯỜNG ("kho không công bố schema") → rơi về suy kiểu AD-11, KHÔNG phải lỗi cần báo người dùng.
 * 5xx/lỗi mạng thật KHÔNG nằm ở đây — vẫn phải ném.
 */
export function isOpenApiBlocked(status: number): boolean {
  return status === 401 || status === 403;
}

function normalizeBaseUrl(raw: string): string {
  return raw.replace(/\/+$/, "");
}

function authHeaders(apiKey: string): Record<string, string> {
  // Supabase cần CẢ HAI header; PostgREST thuần thừa header apikey cũng vô hại.
  return { apikey: apiKey, Authorization: `Bearer ${apiKey}` };
}

function rowsUrl(baseUrl: string, table: string, limit: number, offset: number): string {
  return `${baseUrl}/${encodeURIComponent(table)}?select=*&limit=${limit}&offset=${offset}`;
}

function openApiUrl(baseUrl: string): string {
  return `${baseUrl}/`;
}

/**
 * Adapter Supabase/PostgREST (CN5): CHỈ HTTP qua `httpGetJson` (mobile-safe, bypass CORS).
 * config (baseUrl) + secret (apikey) resolve LƯỜI theo `source.connectionId` qua `resolve` —
 * không nằm trong source (tránh lộ qua vault sync).
 */
export function makeSupabaseAdapter(resolve: ConnResolver): DataSourceAdapter {
  return {
    kind: "supabase",
    label: "Supabase / PostgREST",
    isAvailable() {
      return true;
    },
    async query(_app, source) {
      const s = source as SupabaseSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as SupabaseConfig;
      const baseUrl = config.baseUrl ? normalizeBaseUrl(config.baseUrl) : "";
      if (!baseUrl || !r?.secret || !s.table) {
        throw new Error(vt("Supabase: connection chưa cấu hình/thiếu key"));
      }
      const headers = authHeaders(r.secret);
      // Phân trang bằng limit/offset (KHÁC Airtable dùng cursor mờ) — PostgREST trả THẲNG mảng
      // row (không wrapper), dừng khi trang ngắn hơn yêu cầu, tôn trọng s.limit (mirror NocoDB).
      const wanted = s.limit && s.limit > 0 ? s.limit : MAX_ROWS;
      const rows: Record<string, unknown>[] = [];
      for (let offset = 0; rows.length < wanted; ) {
        const take = Math.min(PAGE_SIZE, wanted - rows.length);
        let body: unknown;
        try {
          body = await httpGetJson(rowsUrl(baseUrl, s.table, take, offset), headers);
        } catch (e) {
          if (e instanceof HttpStatusError) {
            throw new Error(vt("Supabase {status}: lỗi khi tải bản ghi (kiểm tra baseUrl/table/quyền key)", { status: e.status }));
          }
          throw e;
        }
        const page = (Array.isArray(body) ? body : []) as Record<string, unknown>[];
        rows.push(...page);
        if (page.length < take) break;
        offset += page.length;
      }
      return rows.map(
        (row): RawRecord => ({
          title: pickTitle(row),
          frontmatter: row,
          extra: { remote: true, supabase: true },
        })
      );
    },
    /**
     * CN5 — đọc schema qua OpenAPI swagger PostgREST tự công bố ở gốc `GET {baseUrl}/` (CÙNG
     * endpoint `listSupabaseTables()` dùng để liệt kê bảng). Thiếu tham số → `null`: "không đọc
     * được schema" là TRẠNG THÁI BÌNH THƯỜNG, KHÔNG ném, KHÔNG gọi mạng. Khác Airtable/NocoDB:
     * anon key THƯỜNG bị Supabase chặn đọc OpenAPI (403/401) — nhánh đó trả `{fields:[]}` (KHÔNG
     * ném) thay vì báo lỗi, vì "kho không công bố schema" là chuyện BÌNH THƯỜNG với Supabase.
     */
    async describeResource(_app, source): Promise<PartialEntitySchema | null> {
      const s = source as SupabaseSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as SupabaseConfig;
      const baseUrl = config.baseUrl ? normalizeBaseUrl(config.baseUrl) : "";
      if (!baseUrl || !r?.secret || !s.table) {
        return null;
      }
      let body: SupabaseOpenApiBody;
      try {
        body = (await httpGetJson(openApiUrl(baseUrl), authHeaders(r.secret))) as SupabaseOpenApiBody;
      } catch (e) {
        if (e instanceof HttpStatusError) {
          if (isOpenApiBlocked(e.status)) return { fields: [] };
          // 5xx/lỗi khác → NÉM để UI hiện lỗi, KHÔNG nuốt thành {fields:[]} (đó là lỗi thật).
          throw new Error(vt("Supabase {status}: không đọc được schema bảng (kiểm tra baseUrl/quyền)", { status: e.status }));
        }
        throw e;
      }
      // Bảng không có trong OpenAPI (KHÔNG công bố) cũng rơi về [] — cùng nhánh "bình thường" như
      // 401/403, do parseSupabaseDefinitions() đã xử lý cả hai trường hợp giống nhau.
      return { fields: parseSupabaseDefinitions(body, s.table) };
    },
  };
}

/**
 * Liệt kê bảng từ OpenAPI `definitions` → dropdown chọn, khỏi gõ tên bảng tay. Thiếu baseUrl/key →
 * KHÔNG gọi mạng, trả [] để wizard fallback ô nhập tay (mirror `listAirtableTables`). Bị chặn
 * (401/403) → cũng trả [] (KHÔNG ném) — anon key bị Supabase chặn đọc OpenAPI là chuyện BÌNH
 * THƯỜNG, không phải lỗi cần cảnh báo; 5xx/lỗi mạng thật vẫn ném.
 */
export async function listSupabaseTables(ctx: {
  config: Record<string, unknown>;
  secret?: string;
}): Promise<ResourceOption[]> {
  const cfg = ctx.config as SupabaseConfig;
  const baseUrl = cfg.baseUrl ? normalizeBaseUrl(String(cfg.baseUrl)) : "";
  if (!baseUrl || !ctx.secret) return [];

  let body: SupabaseOpenApiBody;
  try {
    body = (await httpGetJson(openApiUrl(baseUrl), authHeaders(ctx.secret))) as SupabaseOpenApiBody;
  } catch (e) {
    if (e instanceof HttpStatusError) {
      if (isOpenApiBlocked(e.status)) return [];
      throw new Error(vt("Supabase {status}: không liệt kê được (kiểm tra baseUrl/quyền)", { status: e.status }));
    }
    throw e;
  }
  const tables = body?.definitions ? Object.keys(body.definitions) : [];
  return tables.map((t) => ({ label: t, values: { table: t } }));
}

/** ConnectionType Supabase/PostgREST (CN5) — settings-UI + wizard render generic từ đây. */
export const supabaseConnectionType: ConnectionType = {
  type: "supabase",
  label: "Supabase / PostgREST",
  icon: "database",
  configFields: [
    { key: "baseUrl", label: "REST URL", type: "text", placeholder: "https://xxxx.supabase.co/rest/v1" },
    { key: "ttlSec", label: vt("TTL cache (giây)"), type: "number", default: 300 },
  ],
  secretFields: [{ key: "apiKey", label: "API Key (anon/service)", type: "password" }],
  resourceFields: [{ key: "table", label: vt("Bảng"), type: "text" }],
  listResources: listSupabaseTables,
  makeAdapter: makeSupabaseAdapter,
};
