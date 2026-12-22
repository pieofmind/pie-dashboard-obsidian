import type { ConnectionType, ConnResolver, ResourceOption } from "./connection-types";
import type { PartialEntitySchema } from "./entity-schema";
import { DataSourceAdapter, NotionSource, RawRecord } from "./source-types";
import { httpJson, HttpStatusError, pickTitle } from "./remote-http";
import { at } from "./json-read";
import { vt } from "../i18n";

/** Field chưa hoà — trùng shape phần tử `PartialEntitySchema.fields` (mirror airtable.ts/supabase.ts). */
type PublishedField = NonNullable<PartialEntitySchema["fields"]>[number];

/** Cấu hình non-secret của một connection Notion (đọc từ connection.config). */
export interface NotionConfig {
  /** Bản API Notion gửi qua header `Notion-Version` — mặc định "2022-06-28" (bản ổn định lâu năm). */
  notionVersion?: string;
  ttlSec?: number;
}

const BASE_URL = "https://api.notion.com/v1";
/** Notion cap page_size ở 100 (giống Airtable, khác NocoDB/Supabase 1000). */
const PAGE_SIZE = 100;
/** TRẦN an toàn khi kéo hết database — giống 3 connector trước, tránh treo Obsidian trên database khổng lồ. */
const MAX_ROWS = 10000;
const DEFAULT_VERSION = "2022-06-28";

/**
 * CN6 — ánh xạ `type` property Notion → gợi ý PropType/role/defaultAgg, mirror AIRTABLE_TYPE_MAP
 * (airtable.ts) / SUPABASE_FORMAT_MAP (supabase.ts). Chỉ liệt kê type XÁC ĐỊNH RÕ ngữ nghĩa scalar;
 * type nào trả về ĐỘNG/phức hợp (formula/rollup/relation/people/files…) KHÔNG có mặt ở đây → rơi về
 * "unknown" trong `mapNotionProperty()` (đoán sai kiểu là số ra sai).
 */
export const NOTION_TYPE_MAP: Record<
  string,
  { type: "text" | "number" | "date" | "boolean"; role?: "dimension" | "measure"; defaultAgg?: "sum" | "avg" }
> = {
  title: { type: "text", role: "dimension" },
  rich_text: { type: "text", role: "dimension" },
  select: { type: "text", role: "dimension" },
  status: { type: "text", role: "dimension" },
  url: { type: "text", role: "dimension" },
  email: { type: "text", role: "dimension" },
  phone_number: { type: "text", role: "dimension" },
  multi_select: { type: "text", role: "dimension" },
  number: { type: "number", role: "measure", defaultAgg: "sum" },
  checkbox: { type: "boolean", role: "dimension" },
  date: { type: "date", role: "dimension" },
  created_time: { type: "date", role: "dimension" },
  last_edited_time: { type: "date", role: "dimension" },
};

/** Một property trong `properties{}` của `GET /v1/databases/{id}` — chỉ khai phần ta dùng. */
interface NotionMetaProperty {
  id?: string;
  name?: string;
  type?: string;
}

/** Property meta Notion → field CHƯA HOÀ cho nhánh `published` (mirror `mapAirtableField`). */
export function mapNotionProperty(f: NotionMetaProperty): PublishedField {
  const key = String(f.name ?? f.id ?? "");
  const mapped = f.type ? NOTION_TYPE_MAP[f.type] : undefined;
  const field: PublishedField = { key, type: mapped?.type ?? "unknown" };
  if (mapped?.role) field.role = mapped.role;
  if (mapped?.defaultAgg) field.defaultAgg = mapped.defaultAgg;
  return field;
}

/**
 * Một property VALUE trong `properties{}` của 1 row trả về từ `POST /databases/{id}/query`. Mỗi
 * `type` lồng KHÁC NHAU (title/rich_text là mảng đoạn văn bản có `plain_text`; select/status là
 * object {name}; multi_select là mảng {name}; date là {start,end}; còn lại phần lớn là scalar
 * trực tiếp) — chỉ khai phần ta dùng, KHÔNG khai formula/rollup/relation/people/files (rơi vào
 * nhánh `default` của `flattenNotionProperties`, xem bên dưới).
 */
interface NotionPropertyValue {
  type?: string;
  title?: Array<{ plain_text?: string }>;
  rich_text?: Array<{ plain_text?: string }>;
  number?: number | null;
  select?: { name?: string } | null;
  status?: { name?: string } | null;
  multi_select?: Array<{ name?: string }>;
  date?: { start?: string } | null;
  checkbox?: boolean;
  url?: string | null;
  email?: string | null;
  phone_number?: string | null;
  created_time?: string;
  last_edited_time?: string;
}

/**
 * CN6 (phần L) — phẳng hoá `properties{}` của MỘT row Notion thành `Record<string, unknown>` cho
 * `RawRecord.frontmatter`. Mỗi `type` lồng khác nhau nên phải rẽ nhánh theo type; property/nested
 * rỗng hoặc thiếu (undefined) PHẢI trả giá trị an toàn — KHÔNG BAO GIỜ ném (dữ liệu Notion do
 * người dùng tự tạo, field bỏ trống là chuyện bình thường).
 *
 * type ĐỘNG/phức hợp (formula/rollup/relation/people/files, hoặc type lạ chưa biết) KHÔNG suy được
 * ngữ nghĩa chắc chắn (formula/rollup trả kiểu lồng thêm 1 tầng tuỳ cấu hình database, quan hệ/tệp
 * là danh sách tham chiếu) → GIỮ KEY (để field vẫn xuất hiện, người dùng biết property này tồn
 * tại) nhưng BỎ QUA giá trị (gán chuỗi rỗng) thay vì đoán bừa hoặc JSON.stringify lồng sâu (dễ
 * tràn UI với chuỗi rác không đọc được).
 */
export function flattenNotionProperties(props: Record<string, NotionPropertyValue> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, p] of Object.entries(props ?? {})) {
    switch (p?.type) {
      case "title":
        out[key] = (p.title ?? []).map((t) => t?.plain_text ?? "").join("");
        break;
      case "rich_text":
        out[key] = (p.rich_text ?? []).map((t) => t?.plain_text ?? "").join("");
        break;
      case "number":
        out[key] = p.number ?? null;
        break;
      case "select":
        out[key] = p.select?.name ?? "";
        break;
      case "status":
        out[key] = p.status?.name ?? "";
        break;
      case "multi_select":
        out[key] = (p.multi_select ?? []).map((t) => t?.name ?? "").join(", ");
        break;
      case "date":
        out[key] = p.date?.start ?? "";
        break;
      case "checkbox":
        out[key] = p.checkbox ?? false;
        break;
      case "url":
        out[key] = typeof p.url === "string" ? p.url : "";
        break;
      case "email":
        out[key] = typeof p.email === "string" ? p.email : "";
        break;
      case "phone_number":
        out[key] = typeof p.phone_number === "string" ? p.phone_number : "";
        break;
      case "created_time":
        out[key] = typeof p.created_time === "string" ? p.created_time : "";
        break;
      case "last_edited_time":
        out[key] = typeof p.last_edited_time === "string" ? p.last_edited_time : "";
        break;
      default:
        // formula/rollup/relation/people/files/type lạ/thiếu type → giữ key, bỏ qua giá trị phức hợp.
        out[key] = "";
        break;
    }
  }
  return out;
}

function authHeaders(token: string, version: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Notion-Version": version,
    "Content-Type": "application/json",
  };
}

function effectiveVersion(config: NotionConfig): string {
  return config.notionVersion || DEFAULT_VERSION;
}

/**
 * Adapter Notion (CN6): CHỈ HTTP qua `httpJson` (mobile-safe, bypass CORS) — Notion bắt POST cho
 * query/search nên dùng `httpJson` thay vì `httpGetJson`. config (notionVersion) + secret (token)
 * resolve LƯỜI theo `source.connectionId` qua `resolve` — không nằm trong source (tránh lộ qua
 * vault sync).
 */
export function makeNotionAdapter(resolve: ConnResolver): DataSourceAdapter {
  return {
    kind: "notion",
    label: "Notion",
    isAvailable() {
      return true;
    },
    async query(_app, source) {
      const s = source as NotionSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as NotionConfig;
      if (!r?.secret || !s.databaseId) {
        throw new Error(vt("Notion: connection chưa cấu hình/thiếu token"));
      }
      const headers = authHeaders(r.secret, effectiveVersion(config));
      const wanted = s.limit && s.limit > 0 ? s.limit : MAX_ROWS;
      const rowsRaw: Array<{ id?: string; properties?: Record<string, NotionPropertyValue> }> = [];
      // Phân trang bằng has_more/next_cursor (KHÁC Airtable chỉ có `offset` mờ): còn `has_more` thì
      // truyền lại `next_cursor` làm `start_cursor` lần sau; hết has_more hoặc đã đủ `wanted` thì dừng.
      let cursor: string | undefined;
      for (;;) {
        const take = Math.min(PAGE_SIZE, wanted - rowsRaw.length);
        let body: unknown;
        try {
          body = await httpJson({
            url: `${BASE_URL}/databases/${s.databaseId}/query`,
            method: "POST",
            headers,
            body: cursor ? { page_size: take, start_cursor: cursor } : { page_size: take },
          });
        } catch (e) {
          if (e instanceof HttpStatusError) {
            throw new Error(vt("Notion {status}: lỗi khi tải bản ghi (kiểm tra databaseId/token/quyền)", { status: e.status }));
          }
          throw e;
        }
        const bodyResults = at(body, "results");
        const page = (Array.isArray(bodyResults) ? bodyResults : []) as Array<{ id?: string; properties?: Record<string, NotionPropertyValue> }>;
        rowsRaw.push(...page);
        const nextCursor = at(body, "next_cursor");
        cursor = at(body, "has_more") && typeof nextCursor === "string" ? nextCursor : undefined;
        if (!cursor || rowsRaw.length >= wanted) break;
      }
      return rowsRaw.map((rec): RawRecord => {
        const flattened = flattenNotionProperties(rec.properties ?? {});
        const titleValue = Object.values(rec.properties ?? {}).find((p) => p?.type === "title");
        const title = titleValue ? (titleValue.title ?? []).map((t) => t?.plain_text ?? "").join("") : pickTitle(flattened);
        return { title, frontmatter: flattened, extra: { remote: true, notion: true } };
      });
    },
    /**
     * CN6 — đọc schema database qua `GET /v1/databases/{id}` (property đã khai sẵn trên Notion,
     * KHÁC endpoint POST query dùng để đọc dữ liệu). Thiếu tham số → trả `null`: "không đọc được
     * schema" là TRẠNG THÁI BÌNH THƯỜNG, KHÔNG ném, KHÔNG gọi mạng (mirror Airtable/Supabase).
     */
    async describeResource(_app, source): Promise<PartialEntitySchema | null> {
      const s = source as NotionSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as NotionConfig;
      if (!r?.secret || !s.databaseId) {
        return null;
      }
      let body: unknown;
      try {
        body = await httpJson({
          url: `${BASE_URL}/databases/${s.databaseId}`,
          method: "GET",
          headers: authHeaders(r.secret, effectiveVersion(config)),
        });
      } catch (e) {
        // Gọi được nhưng server từ chối (token/version sai/thiếu quyền) → NÉM để UI hiện lỗi, KHÔNG
        // nuốt thành null (null nghĩa là "không có schema", khác "bị từ chối").
        if (e instanceof HttpStatusError) {
          throw new Error(vt("Notion {status}: không đọc được schema database (kiểm tra token/Notion-Version/quyền)", { status: e.status }));
        }
        throw e;
      }
      const props = (at(body, "properties") ?? {}) as Record<string, NotionMetaProperty>;
      const fields = Object.entries(props)
        .map(([name, spec]) => mapNotionProperty({ name, type: spec?.type }))
        .filter((f) => f.key);
      return { fields };
    },
  };
}

/**
 * Liệt kê database mà integration đang có quyền qua `POST /v1/search`. Lỗi (token sai/mạng) hoặc
 * kết quả rỗng đều trả `[]` để wizard fallback ô nhập tay (Database ID) — KHÁC Airtable/Supabase
 * (ném khi lỗi thật): Notion `/search` không phải nguồn "khai schema chính thức" như Meta API/
 * OpenAPI, chỉ là tiện ích liệt kê — lỗi ở đây không đáng để chặn luồng, người dùng luôn dán được
 * Database ID tay từ URL Notion.
 */
export async function listNotionDatabases(ctx: {
  config: Record<string, unknown>;
  secret?: string;
}): Promise<ResourceOption[]> {
  if (!ctx.secret) return [];
  const cfg = ctx.config as NotionConfig;
  const headers = authHeaders(ctx.secret, effectiveVersion(cfg));
  let body: unknown;
  try {
    body = await httpJson({
      url: `${BASE_URL}/search`,
      method: "POST",
      headers,
      body: { filter: { property: "object", value: "database" } },
    });
  } catch {
    return [];
  }
  const bodyResults = at(body, "results");
  const results = (Array.isArray(bodyResults) ? bodyResults : []) as Array<{ id?: string; title?: Array<{ plain_text?: string }> }>;
  const out: ResourceOption[] = [];
  for (const d of results) {
    const databaseId = String(d.id ?? "");
    if (!databaseId) continue;
    const label = (d.title ?? []).map((t) => t?.plain_text ?? "").join("") || databaseId;
    out.push({ label, values: { databaseId } });
  }
  return out;
}

/** ConnectionType Notion (CN6) — settings-UI + wizard render generic từ đây. */
export const notionConnectionType: ConnectionType = {
  type: "notion",
  label: "Notion",
  icon: "file-text",
  configFields: [
    { key: "notionVersion", label: "Notion-Version", type: "text", default: DEFAULT_VERSION },
    { key: "ttlSec", label: vt("TTL cache (giây)"), type: "number", default: 300 },
  ],
  secretFields: [{ key: "token", label: "Integration Token", type: "password" }],
  resourceFields: [{ key: "databaseId", label: "Database ID", type: "text" }],
  listResources: listNotionDatabases,
  makeAdapter: makeNotionAdapter,
};
