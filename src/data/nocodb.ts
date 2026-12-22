import type { ConnectionType, ConnResolver, ResourceOption } from "./connection-types";
import type { PartialEntitySchema } from "./entity-schema";
import type { MeasureAgg } from "./source-types";
import type { PropType } from "./field-types";
import { DataSourceAdapter, NocoDBSource, RawRecord } from "./source-types";
import { httpGetJson, HttpStatusError, legacyString, mapLimit, pickTitle } from "./remote-http";
import { at } from "./json-read";
import { markTruncation } from "./row-truncation";
import { vt } from "../i18n";

/** CN4 — pickTitle chuyển sang remote-http.ts (dùng chung NocoDB + Airtable); re-export để giữ nguyên import cũ. */
export { pickTitle };

/** Field chưa hoà — trùng shape phần tử `PartialEntitySchema.fields` (không export type riêng ở entity-schema.ts). */
type PublishedField = NonNullable<PartialEntitySchema["fields"]>[number];

/** Cấu hình non-secret của một connection NocoDB (đọc từ connection.config). */
interface NocoDBConfig {
  baseUrl?: string;
  apiVersion?: string; // "v1" | "v2"
  ttlSec?: number;
}

/** Số dòng mỗi lần gọi (NocoDB cap ở 1000; server đặt thấp hơn thì đi theo cỡ trang server trả). */
const PAGE_SIZE = 1000;
/** #77 — số trang tải cùng lúc: đủ nhanh mà không dồn server. */
const PARALLEL_PAGES = 4;

function buildUrl(config: NocoDBConfig, s: NocoDBSource, limit: number, offset: number, fields?: readonly string[], where?: string): string {
  const base = String(config.baseUrl ?? "").replace(/\/+$/, "");
  const ver = config.apiVersion || "v2";
  const page = `limit=${limit}&offset=${offset}${fields?.length ? `&fields=${encodeURIComponent(fields.join(","))}` : ""}${where ? `&where=${encodeURIComponent(where)}` : ""}`;
  if (ver === "v1") {
    return `${base}/api/v1/db/data/v1/${s.projectId}/${s.tableName}?${page}`;
  }
  return `${base}/api/v2/tables/${s.tableId}/records?${page}${s.viewId ? `&viewId=${s.viewId}` : ""}`;
}

/**
 * S17.3 — ánh xạ `uidt` (NocoDB "UI Data Type", xem packages/nocodb-sdk/src/lib/UITypes.ts của
 * NocoDB) → gợi ý PropType/role/defaultAgg. Chỉ liệt kê `uidt` XÁC ĐỊNH RÕ ngữ nghĩa scalar; `uidt`
 * nào ngữ nghĩa phụ thuộc thứ khác (quan hệ, kiểu trả về động, đối tượng phức hợp…) KHÔNG có mặt ở
 * đây → cột đó rơi về mặc định "unknown" trong `mapNocodbColumn()` (đoán sai kiểu là số ra sai, xem
 * Dev Notes của story). `role`/`defaultAgg` CHỈ đề xuất cho các `uidt` số đo thật sự rõ ràng
 * (Number/Decimal/Currency/Percent/Duration/Count) — `ID`/`AutoNumber`/`Year`/`Rating` tuy CŨNG là
 * số nhưng ngữ nghĩa là định danh/thứ hạng, không phải số đo để cộng dồn, nên chỉ gán `type`, để
 * `role` mặc định "dimension" qua `mergeField()` (entity-schema.ts).
 */
const UIDT_MAP: Record<string, { type: PropType; role?: "dimension" | "measure"; defaultAgg?: MeasureAgg }> = {
  ID: { type: "number", role: "dimension" },
  AutoNumber: { type: "number", role: "dimension" },
  Year: { type: "number", role: "dimension" },
  Rating: { type: "number", role: "dimension" },
  SingleLineText: { type: "text", role: "dimension" },
  LongText: { type: "text", role: "dimension" },
  Email: { type: "text", role: "dimension" },
  URL: { type: "text", role: "dimension" },
  PhoneNumber: { type: "text", role: "dimension" },
  SingleSelect: { type: "text", role: "dimension" },
  MultiSelect: { type: "text", role: "dimension" },
  Colour: { type: "text", role: "dimension" },
  Barcode: { type: "text", role: "dimension" },
  QrCode: { type: "text", role: "dimension" },
  UUID: { type: "text", role: "dimension" },
  Checkbox: { type: "boolean", role: "dimension" },
  Date: { type: "date", role: "dimension" },
  DateTime: { type: "date", role: "dimension" },
  CreatedTime: { type: "date", role: "dimension" },
  LastModifiedTime: { type: "date", role: "dimension" },
  Number: { type: "number", role: "measure", defaultAgg: "sum" },
  Decimal: { type: "number", role: "measure", defaultAgg: "sum" },
  Currency: { type: "number", role: "measure", defaultAgg: "sum" },
  // Percent: cộng dồn phần trăm vô nghĩa (10% + 20% ≠ 30% có ý nghĩa gộp) → đề xuất avg, không sum.
  Percent: { type: "number", role: "measure", defaultAgg: "avg" },
  Duration: { type: "number", role: "measure", defaultAgg: "sum" },
  Count: { type: "number", role: "measure", defaultAgg: "sum" },
};

/** Một cột trong `columns[]` của `GET /api/v2/meta/tables/{tableId}`. Chỉ khai phần ta dùng. */
interface NocodbMetaColumn {
  title?: string;
  column_name?: string;
  uidt?: string;
}

/**
 * Cột meta NocoDB → field CHƯA HOÀ cho nhánh `published`. Key ưu tiên `title` (đây là key thật sự
 * xuất hiện trong JSON của `/records`, xem `pickTitle`/test v2 ở verify-nocodb.mjs), fallback
 * `column_name` khi thiếu title (hiếm, nhưng an toàn hơn bỏ sót cột).
 */
function mapNocodbColumn(c: NocodbMetaColumn): PublishedField {
  const key = String(c.title ?? c.column_name ?? "");
  const mapped = c.uidt ? UIDT_MAP[c.uidt] : undefined;
  const field: PublishedField = { key, type: mapped?.type ?? "unknown" };
  if (mapped?.role) field.role = mapped.role;
  if (mapped?.defaultAgg) field.defaultAgg = mapped.defaultAgg;
  return field;
}

function toRecords(rows: Record<string, unknown>[]): RawRecord[] {
  return rows.map((row): RawRecord => ({ title: pickTitle(row), frontmatter: row, extra: { remote: true, nocodb: true } }));
}

/**
 * Adapter NocoDB (AD-7/AD-9): CHỈ HTTP qua requestUrl (mobile-safe, bypass CORS).
 * config (baseUrl/apiVersion) + secret (token) resolve LƯỜI theo `source.connectionId`
 * qua `resolve` — không nằm trong source (tránh lộ qua vault sync).
 */
export function makeNocodbAdapter(resolve: ConnResolver): DataSourceAdapter {
  return {
    kind: "nocodb",
    label: "NocoDB",
    supportsSince: true,
    // Availability không biết connectionId của source cụ thể ở đây → coi như khả dụng nếu adapter tồn tại;
    // guard thật nằm trong query() theo từng source.connectionId.
    isAvailable() {
      return true;
    },
    async query(_app, source, opts) {
      const s = source as NocoDBSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as NocoDBConfig;
      if (!config.baseUrl || !r?.secret) {
        throw new Error(vt("NocoDB: connection chưa cấu hình/thiếu token"));
      }
      const secret = r.secret;
      // #80 — chỉ phần mới: lọc ở NocoDB theo Field ngày (≥ ngày, so phần ngày).
      const where = opts?.since ? `(${opts.since.field},ge,exactDate,${opts.since.from})` : undefined;
      const fetchPage = async (take: number, offset: number): Promise<{ list: Record<string, unknown>[]; body: unknown }> => {
        let body: unknown;
        try {
          body = await httpGetJson(buildUrl(config, s, take, offset, opts?.fields, where), {
            "xc-token": secret,
            "Content-Type": "application/json",
          });
        } catch (e) {
          if (e instanceof HttpStatusError) {
            throw new Error(vt("NocoDB {status}: lỗi khi tải bản ghi (kiểm tra baseUrl/table/quyền token)", { status: e.status }));
          }
          throw e;
        }
        const bodyList = at(body, "list");
        const list = (Array.isArray(bodyList) ? bodyList : Array.isArray(body) ? body : []) as Record<string, unknown>[];
        opts?.onProgress?.();
        return { list, body };
      };
      /**
       * #77 — tải đủ bảng, không còn trần 10k im lặng. Trang đầu cho tổng số dòng (pageInfo.totalRows), các trang
       * còn lại tải song song tối đa PARALLEL_PAGES. `s.limit` là ý muốn tường minh của người dùng → tôn trọng.
       */
      const userLimit = s.limit && s.limit > 0 ? s.limit : undefined;
      const first = await fetchPage(Math.min(PAGE_SIZE, userLimit ?? PAGE_SIZE), 0);
      const total = Number(at(first.body, "pageInfo", "totalRows"));
      // #80 — dựng bảng tổng hợp: trao từng trang rồi bỏ, không gom dòng thô.
      const onPage = opts?.onPage;
      let done = 0;
      const deliver = (list: Record<string, unknown>[], wanted?: number): void => {
        done += list.length;
        onPage!(toRecords(list), { done, ...(wanted !== undefined ? { total: wanted } : {}) });
      };
      let rows: Record<string, unknown>[];
      if (Number.isFinite(total) && total >= 0) {
        const wanted = Math.min(userLimit ?? total, total);
        // Cỡ trang thật = số dòng trang đầu trả về (server có thể đặt thấp hơn PAGE_SIZE).
        const step = first.list.length;
        const offsets: number[] = [];
        for (let off = step; step > 0 && off < wanted; off += step) offsets.push(off);
        if (onPage) {
          deliver(first.list.slice(0, wanted), wanted);
          await mapLimit(offsets, PARALLEL_PAGES, async (off) => deliver((await fetchPage(Math.min(step, wanted - off), off)).list, wanted));
          return [];
        }
        const pages = await mapLimit(offsets, PARALLEL_PAGES, (off) => fetchPage(Math.min(step, wanted - off), off));
        rows = first.list.concat(...pages.map((p) => p.list)).slice(0, wanted);
        // "limit" chỉ khi đúng giới hạn của Entity là thứ cắt; nhận thiếu hơn nữa là nguồn không trả hết.
        const cause = userLimit !== undefined && userLimit < total && rows.length === userLimit ? "limit" : "source";
        return markTruncation(toRecords(rows), rows.length, total, cause);
      }
      // Bản cũ không trả pageInfo: không biết tổng → tải tuần tự tới trang ngắn (thiếu điều kiện này sẽ lặp vô tận).
      rows = [...first.list];
      const wanted = userLimit ?? Infinity;
      let take = Math.min(PAGE_SIZE, wanted);
      let fetched = rows.length;
      if (onPage) {
        deliver(rows);
        rows = [];
      }
      for (let page = first; fetched < wanted && at(page.body, "pageInfo", "isLastPage") !== true && page.list.length >= take; ) {
        take = Math.min(PAGE_SIZE, wanted - fetched);
        page = await fetchPage(take, fetched);
        fetched += page.list.length;
        if (onPage) deliver(page.list);
        else rows.push(...page.list);
      }
      return toRecords(rows);
    },
    /** #81 — một request limit=1, đọc pageInfo.totalRows (bản NocoDB không trả → undefined, quyết mức sau lần nạp). */
    async countRows(_app, source) {
      const s = source as NocoDBSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as NocoDBConfig;
      if (!config.baseUrl || !r?.secret) return undefined;
      const body = (await httpGetJson(buildUrl(config, s, 1, 0), { "xc-token": r.secret, "Content-Type": "application/json" })) as {
        pageInfo?: { totalRows?: unknown };
      };
      const total = Number(body?.pageInfo?.totalRows);
      return Number.isFinite(total) && total >= 0 ? total : undefined;
    },
    /**
     * S17.3 (AD-12 R3) — đọc schema đã khai sẵn trên NocoDB qua `GET /api/v2/meta/tables/{tableId}`
     * (KHÁC endpoint `listResources()` dùng — `/meta/bases/{baseId}/tables` chỉ liệt kê BẢNG, không
     * có cột). Chỉ hỗ trợ v2 + có `tableId` (v1 dùng projectId/tableName, meta API khác hẳn, chưa
     * cài ở story này) — thiếu điều kiện thì trả `null`: "không đọc được schema" là TRẠNG THÁI BÌNH
     * THƯỜNG (AC2), KHÔNG ném, KHÔNG gọi mạng.
     */
    async describeResource(_app, source): Promise<PartialEntitySchema | null> {
      const s = source as NocoDBSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as NocoDBConfig;
      if (!config.baseUrl || !r?.secret || (config.apiVersion || "v2") !== "v2" || !s.tableId) {
        return null;
      }
      const base = config.baseUrl.replace(/\/+$/, "");
      let body: unknown;
      try {
        body = await httpGetJson(`${base}/api/v2/meta/tables/${s.tableId}`, {
          "xc-token": r.secret,
          "Content-Type": "application/json",
        });
      } catch (e) {
        // Gọi được nhưng server từ chối (token hết quyền đọc meta) → NÉM để UI hiện lỗi (AC2 nhánh
        // "ném"), KHÔNG nuốt thành null (null nghĩa là "không có schema", khác "bị từ chối").
        if (e instanceof HttpStatusError) {
          throw new Error(vt("NocoDB {status}: không đọc được schema bảng (kiểm tra token/quyền)", { status: e.status }));
        }
        throw e;
      }
      const bodyColumns = at(body, "columns");
      const columns = (Array.isArray(bodyColumns) ? bodyColumns : []) as NocodbMetaColumn[];
      const fields = columns.map(mapNocodbColumn).filter((f) => f.key);
      return { fields };
    },
  };
}

/** GET meta API + parse `list`. Ném lỗi kèm status để UI hiện được nguyên nhân (token sai/hết hạn). */
async function metaList(baseUrl: string, path: string, token: string): Promise<Record<string, unknown>[]> {
  let body: unknown;
  try {
    body = await httpGetJson(`${baseUrl}${path}`, { "xc-token": token, "Content-Type": "application/json" });
  } catch (e) {
    if (e instanceof HttpStatusError) {
      throw new Error(vt("NocoDB {status}: không liệt kê được (kiểm tra token/quyền)", { status: e.status }));
    }
    throw e;
  }
  const list = at(body, "list");
  return (Array.isArray(list) ? list : []) as Record<string, unknown>[];
}

/**
 * Liệt kê base — NocoDB có 2 kiểu triển khai với endpoint KHÁC NHAU, phải tự dò:
 *  - Cloud (app.nocodb.com): có workspace → /meta/workspaces rồi /meta/workspaces/{id}/bases
 *  - Self-hosted OSS: không có API workspaces (404) → /meta/bases
 * Bắt được lỗi ở nhánh workspace thì THỬ TIẾP /meta/bases; nếu nhánh đó cũng hỏng thì để lỗi
 * ném ra (token sai phải báo cho người dùng, KHÔNG nuốt thành "không có bảng nào").
 */
async function listBases(baseUrl: string, token: string): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  try {
    for (const w of await metaList(baseUrl, "/api/v2/meta/workspaces", token)) {
      const wid = legacyString(w.id ?? "");
      if (wid) out.push(...(await metaList(baseUrl, `/api/v2/meta/workspaces/${wid}/bases`, token)));
    }
  } catch {
    /* không phải bản có workspace → rơi xuống nhánh dưới */
  }
  return out.length ? out : metaList(baseUrl, "/api/v2/meta/bases", token);
}

/**
 * Liệt kê mọi bảng trong mọi base → dropdown chọn, khỏi đi copy Table ID từ URL.
 * CHỈ hỗ trợ v2 (meta API v1 khác hẳn, và v1 là bản legacy) — v1 trả [] để wizard giữ ô nhập tay.
 */
async function listNocodbTables(ctx: {
  config: Record<string, unknown>;
  secret?: string;
}): Promise<ResourceOption[]> {
  const cfg = ctx.config as NocoDBConfig;
  const baseUrl = String(cfg.baseUrl ?? "").replace(/\/+$/, "");
  // Thiếu cấu hình hoặc v1 → KHÔNG gọi mạng, trả [] để UI fallback ô nhập tay.
  if (!baseUrl || !ctx.secret || (cfg.apiVersion || "v2") !== "v2") return [];
  const bases = await listBases(baseUrl, ctx.secret);
  const out: ResourceOption[] = [];
  for (const b of bases) {
    const baseId = legacyString(b.id ?? "");
    if (!baseId) continue;
    const baseTitle = legacyString(b.title ?? baseId);
    for (const t of await metaList(baseUrl, `/api/v2/meta/bases/${baseId}/tables`, ctx.secret)) {
      const tableId = legacyString(t.id ?? "");
      if (!tableId) continue;
      // Nhãn kèm tên base vì bảng trùng tên giữa các base là chuyện thường.
      out.push({ label: `${baseTitle} › ${legacyString(t.title ?? tableId)}`, values: { tableId } });
    }
  }
  return out;
}

/** ConnectionType NocoDB (AD-9) — settings-UI + wizard render generic từ đây. */
export const nocodbConnectionType: ConnectionType = {
  type: "nocodb",
  label: "NocoDB",
  icon: "database",
  configFields: [
    { key: "baseUrl", label: "Base URL", type: "text", placeholder: "https://app.nocodb.com" },
    { key: "apiVersion", label: "API version", type: "select", options: ["v2", "v1"], default: "v2" },
    { key: "ttlSec", label: vt("TTL cache (giây)"), type: "number", default: 300 },
  ],
  secretFields: [{ key: "token", label: "API Token", type: "password" }],
  // dependsOn theo apiVersion: v2 dùng tableId/viewId, v1 dùng projectId/tableName.
  // Hiện cả 4 (như trước) khiến người dùng tưởng phải khai lại toàn bộ kết nối.
  resourceFields: [
    { key: "tableId", label: "Table ID", type: "text", dependsOn: { key: "apiVersion", values: ["v2"] } },
    { key: "viewId", label: "View ID", type: "text", dependsOn: { key: "apiVersion", values: ["v2"] } },
    { key: "projectId", label: "Project/Base ID", type: "text", dependsOn: { key: "apiVersion", values: ["v1"] } },
    { key: "tableName", label: "Table name", type: "text", dependsOn: { key: "apiVersion", values: ["v1"] } },
  ],
  listResources: listNocodbTables,
  makeAdapter: makeNocodbAdapter,
};
