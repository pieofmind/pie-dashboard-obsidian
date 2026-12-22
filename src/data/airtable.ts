import type { ConnectionType, ConnResolver, ResourceOption } from "./connection-types";
import type { PartialEntitySchema } from "./entity-schema";
import { AirtableSource, DataSourceAdapter, RawRecord } from "./source-types";
import { httpGetJson, HttpStatusError, pickTitle } from "./remote-http";
import { at } from "./json-read";
import { vt } from "../i18n";

/** Field chưa hoà — trùng shape phần tử `PartialEntitySchema.fields` (không export type riêng ở entity-schema.ts). */
type PublishedField = NonNullable<PartialEntitySchema["fields"]>[number];

/** Cấu hình non-secret của một connection Airtable (đọc từ connection.config). */
export interface AirtableConfig {
  /** Base mặc định của connection (vd "appXXXXXXXXXXXXXX") — mỗi connection Airtable gắn 1 base. */
  baseId?: string;
  ttlSec?: number;
}

const BASE_URL = "https://api.airtable.com";
/** Airtable cap pageSize ở 100 (khác NocoDB PAGE_SIZE=1000). */
const PAGE_SIZE = 100;
/** TRẦN an toàn khi kéo hết bảng — giống NocoDB (nocodb.ts), tránh treo Obsidian trên bảng khổng lồ. */
const MAX_ROWS = 10000;

/**
 * CN4 — ánh xạ `type` Airtable (Meta API field type) → gợi ý PropType/role/defaultAgg, mirror
 * UIDT_MAP của NocoDB (nocodb.ts). Chỉ liệt kê type XÁC ĐỊNH RÕ ngữ nghĩa scalar; type nào trả về
 * ĐỘNG/phức hợp (formula/rollup/lookup/quan hệ/đính kèm/cộng tác viên…) KHÔNG có mặt ở đây → rơi về
 * "unknown" trong `mapAirtableField()` (đoán sai kiểu là số ra sai).
 */
export const AIRTABLE_TYPE_MAP: Record<
  string,
  { type: "text" | "number" | "date" | "boolean"; role?: "dimension" | "measure"; defaultAgg?: "sum" | "avg" }
> = {
  singleLineText: { type: "text", role: "dimension" },
  multilineText: { type: "text", role: "dimension" },
  richText: { type: "text", role: "dimension" },
  email: { type: "text", role: "dimension" },
  url: { type: "text", role: "dimension" },
  phoneNumber: { type: "text", role: "dimension" },
  singleSelect: { type: "text", role: "dimension" },
  multipleSelects: { type: "text", role: "dimension" },
  barcode: { type: "text", role: "dimension" },
  checkbox: { type: "boolean", role: "dimension" },
  date: { type: "date", role: "dimension" },
  dateTime: { type: "date", role: "dimension" },
  createdTime: { type: "date", role: "dimension" },
  lastModifiedTime: { type: "date", role: "dimension" },
  // Định danh/thứ hạng — không phải số đo để cộng dồn (giống ID/Rating của NocoDB).
  autoNumber: { type: "number", role: "dimension" },
  rating: { type: "number", role: "dimension" },
  number: { type: "number", role: "measure", defaultAgg: "sum" },
  currency: { type: "number", role: "measure", defaultAgg: "sum" },
  duration: { type: "number", role: "measure", defaultAgg: "sum" },
  count: { type: "number", role: "measure", defaultAgg: "sum" },
  // percent: cộng dồn phần trăm vô nghĩa (10% + 20% ≠ 30% có ý nghĩa gộp) → đề xuất avg, không sum.
  percent: { type: "number", role: "measure", defaultAgg: "avg" },
};

/** Một field trong `fields[]` của `GET /v0/meta/bases/{baseId}/tables`. Chỉ khai phần ta dùng. */
interface AirtableMetaField {
  id?: string;
  name?: string;
  type?: string;
}

/** Một bảng trong `tables[]` của `GET /v0/meta/bases/{baseId}/tables`. */
interface AirtableMetaTable {
  id?: string;
  name?: string;
  fields?: AirtableMetaField[];
}

/** Field meta Airtable → field CHƯA HOÀ cho nhánh `published` (mirror `mapNocodbColumn`). */
export function mapAirtableField(f: AirtableMetaField): PublishedField {
  const key = String(f.name ?? f.id ?? "");
  const mapped = f.type ? AIRTABLE_TYPE_MAP[f.type] : undefined;
  const field: PublishedField = { key, type: mapped?.type ?? "unknown" };
  if (mapped?.role) field.role = mapped.role;
  if (mapped?.defaultAgg) field.defaultAgg = mapped.defaultAgg;
  return field;
}

/** baseId hiệu lực: source tự khai → dùng nó; không thì suy từ base mặc định của connection. */
function effectiveBaseId(s: AirtableSource, config: AirtableConfig): string {
  return s.baseId || config.baseId || "";
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

function recordsUrl(baseId: string, tableId: string, pageSize: number, offset?: string): string {
  const params = `pageSize=${pageSize}${offset ? `&offset=${encodeURIComponent(offset)}` : ""}`;
  return `${BASE_URL}/v0/${baseId}/${encodeURIComponent(tableId)}?${params}`;
}

/**
 * Adapter Airtable (AD-7/AD-9, CN4): CHỈ HTTP qua `httpGetJson` (mobile-safe, bypass CORS).
 * config (baseId) + secret (PAT) resolve LƯỜI theo `source.connectionId` qua `resolve` — không
 * nằm trong source (tránh lộ qua vault sync).
 */
export function makeAirtableAdapter(resolve: ConnResolver): DataSourceAdapter {
  return {
    kind: "airtable",
    label: "Airtable",
    isAvailable() {
      return true;
    },
    async query(_app, source) {
      const s = source as AirtableSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as AirtableConfig;
      const baseId = effectiveBaseId(s, config);
      if (!baseId || !r?.secret || !s.tableId) {
        throw new Error(vt("Airtable: connection chưa cấu hình/thiếu token"));
      }
      const wanted = s.limit && s.limit > 0 ? s.limit : MAX_ROWS;
      const records: Array<{ fields?: Record<string, unknown> }> = [];
      // Phân trang bằng CURSOR (KHÁC NocoDB dùng offset số): response có `offset` (chuỗi mờ) nếu
      // còn trang → truyền lại làm offset lần sau; hết `offset` (hoặc đã đủ `wanted`) thì dừng.
      let cursor: string | undefined;
      for (;;) {
        const take = Math.min(PAGE_SIZE, wanted - records.length);
        let body: unknown;
        try {
          body = await httpGetJson(recordsUrl(baseId, s.tableId, take, cursor), authHeaders(r.secret));
        } catch (e) {
          if (e instanceof HttpStatusError) {
            throw new Error(vt("Airtable {status}: lỗi khi tải bản ghi (kiểm tra baseId/table/quyền token)", { status: e.status }));
          }
          throw e;
        }
        const bodyRecords = at(body, "records");
        const page = (Array.isArray(bodyRecords) ? bodyRecords : []) as Array<{ fields?: Record<string, unknown> }>;
        records.push(...page);
        const bodyOffset = at(body, "offset");
        cursor = typeof bodyOffset === "string" ? bodyOffset : undefined;
        if (!cursor || records.length >= wanted) break;
      }
      return records.map(
        (rec): RawRecord => ({
          title: pickTitle(rec.fields ?? {}),
          frontmatter: rec.fields ?? {},
          extra: { remote: true, airtable: true },
        })
      );
    },
    /**
     * CN4 — đọc schema đã khai sẵn trên Airtable qua Meta API `GET /v0/meta/bases/{baseId}/tables`
     * (CÙNG endpoint `listAirtableTables()` dùng để liệt kê bảng, nhưng ở đây LỌC đúng 1 bảng rồi
     * đọc `fields[]` của nó). Thiếu tham số thì trả `null`: "không đọc được schema" là TRẠNG THÁI
     * BÌNH THƯỜNG, KHÔNG ném, KHÔNG gọi mạng.
     */
    async describeResource(_app, source): Promise<PartialEntitySchema | null> {
      const s = source as AirtableSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as AirtableConfig;
      const baseId = effectiveBaseId(s, config);
      if (!baseId || !r?.secret || !s.tableId) {
        return null;
      }
      let body: unknown;
      try {
        body = await httpGetJson(`${BASE_URL}/v0/meta/bases/${baseId}/tables`, authHeaders(r.secret));
      } catch (e) {
        // Gọi được nhưng server từ chối (token thiếu quyền/hết hạn) → NÉM để UI hiện lỗi, KHÔNG
        // nuốt thành null (null nghĩa là "không có schema", khác "bị từ chối").
        if (e instanceof HttpStatusError) {
          throw new Error(vt("Airtable {status}: không đọc được schema bảng (kiểm tra token/quyền)", { status: e.status }));
        }
        throw e;
      }
      const bodyTables = at(body, "tables");
      const tables = (Array.isArray(bodyTables) ? bodyTables : []) as AirtableMetaTable[];
      const table = tables.find((t) => t.id === s.tableId || t.name === s.tableId);
      if (!table) return null;
      const fields = (table.fields ?? []).map(mapAirtableField).filter((f) => f.key);
      return { fields };
    },
  };
}

/**
 * Liệt kê mọi bảng của base đã cấu hình ở connection → dropdown chọn, khỏi đi copy Table ID.
 * Cần PAT scope `schema.bases:read`. Thiếu baseId/token → KHÔNG gọi mạng, trả [] để wizard
 * fallback ô nhập tay (mirror `listNocodbTables`, nocodb.ts).
 */
export async function listAirtableTables(ctx: {
  config: Record<string, unknown>;
  secret?: string;
}): Promise<ResourceOption[]> {
  const cfg = ctx.config as AirtableConfig;
  const baseId = String(cfg.baseId ?? "");
  if (!baseId || !ctx.secret) return [];
  const headers = authHeaders(ctx.secret);

  let basesBody: unknown;
  let tablesBody: unknown;
  try {
    [basesBody, tablesBody] = await Promise.all([
      httpGetJson(`${BASE_URL}/v0/meta/bases`, headers),
      httpGetJson(`${BASE_URL}/v0/meta/bases/${baseId}/tables`, headers),
    ]);
  } catch (e) {
    if (e instanceof HttpStatusError) {
      throw new Error(vt("Airtable {status}: không liệt kê được (kiểm tra token/quyền)", { status: e.status }));
    }
    throw e;
  }

  const basesList = at(basesBody, "bases");
  const bases = (Array.isArray(basesList) ? basesList : []) as Array<{ id?: string; name?: string }>;
  const baseName = bases.find((b) => b.id === baseId)?.name ?? baseId;
  const tablesList = at(tablesBody, "tables");
  const tables = (Array.isArray(tablesList) ? tablesList : []) as AirtableMetaTable[];

  const out: ResourceOption[] = [];
  for (const t of tables) {
    const tableId = String(t.id ?? "");
    if (!tableId) continue;
    // Nhãn kèm tên base — người dùng có thể có nhiều connection/base, tránh nhầm bảng trùng tên.
    out.push({ label: `${baseName} › ${String(t.name ?? tableId)}`, values: { tableId, baseId } });
  }
  return out;
}

/** ConnectionType Airtable (AD-9, CN4) — settings-UI + wizard render generic từ đây. */
export const airtableConnectionType: ConnectionType = {
  type: "airtable",
  label: "Airtable",
  icon: "table",
  configFields: [
    { key: "baseId", label: "Base ID", type: "text", placeholder: "appXXXXXXXXXXXXXX" },
    { key: "ttlSec", label: vt("TTL cache (giây)"), type: "number", default: 300 },
  ],
  secretFields: [{ key: "token", label: "Personal Access Token", type: "password" }],
  resourceFields: [{ key: "tableId", label: "Table", type: "text" }],
  listResources: listAirtableTables,
  makeAdapter: makeAirtableAdapter,
};
