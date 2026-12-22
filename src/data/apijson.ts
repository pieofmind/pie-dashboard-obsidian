import { requestUrl } from "obsidian";
import type { ConnectionType, ConnResolver } from "./connection-types";
import type { ApiJsonDateFormat, ApiJsonSource, DataSourceAdapter, RawRecord } from "./source-types";
import { assertNetAllowed } from "./net-gate";
import { pickTitle } from "./remote-http";
import { markTruncation } from "./row-truncation";
import { formatEn } from "./format-number";
import { vt } from "../i18n";

/**
 * #79 — nguồn "API JSON" (Q6 của #69): một URL trả JSON (webhook bán hàng, API báo cáo). Người dùng khai Đường dẫn và
 * Mảng dòng (đường dẫn chấm tới mảng đối tượng). Token lưu như mọi kết nối khác (settings.secrets qua secretRef, đọc/ghi
 * chỉ qua src/settings/api-json-secret.ts) và tới adapter qua ConnResolver. Tham số ngày tuỳ chọn: bật thì Dashboard gửi khoảng ngày
 * của nó (`source.range` do CollectionService gắn), tắt thì lấy cả bảng rồi lọc trên máy.
 */

/** Trần một lần gọi: phản hồi to hơn bị từ chối (gợi ý bật Tham số ngày hoặc gộp ở nguồn). */
export const MAX_RESPONSE_BYTES = 20 * 1024 * 1024;

/** Cấu hình non-secret của kết nối API JSON (connection.config). */
export interface ApiJsonConfig {
  baseUrl?: string;
  headerName?: string;
  ttlSec?: number;
}

/** Lỗi đọc nguồn có tiêu đề + chi tiết để bước Xem trước và khối lỗi widget hiện đúng chữ (màn 20). */
export class ApiJsonError extends Error {
  constructor(readonly title: string, readonly detail: string) {
    super(`${title}: ${detail}`);
    this.name = "ApiJsonError";
    Object.setPrototypeOf(this, ApiJsonError.prototype);
  }
}

/** Một mảng đối tượng tìm thấy trong phản hồi. `path` rỗng = cả phản hồi là mảng. */
export interface RowArray {
  path: string;
  rows: number;
  cols: number;
}

/** Chỉ http(s) — chặn ftp:, file:, javascript:… ở cả form lẫn adapter. */
export function isHttpUrl(s: string): boolean {
  if (!/^https?:\/\//i.test(s.trim())) return false;
  try {
    new URL(s.trim());
    return true;
  } catch {
    return false;
  }
}

const isRow = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Mọi mảng đối tượng trong JSON (tối đa 6 tầng), nhiều dòng trước — để người dùng chọn Mảng dòng như "Chọn bảng". */
export function findRowArrays(json: unknown): RowArray[] {
  const out: RowArray[] = [];
  const walk = (v: unknown, path: string, depth: number): void => {
    if (Array.isArray(v)) {
      if (v.length && v.every(isRow)) {
        const cols = new Set<string>();
        for (const r of v) for (const k of Object.keys(r)) cols.add(k);
        out.push({ path, rows: v.length, cols: cols.size });
      }
      return;
    }
    if (!isRow(v) || depth >= 6) return;
    for (const [k, child] of Object.entries(v)) walk(child, path ? `${path}.${k}` : k, depth + 1);
  };
  walk(json, "", 0);
  return out.sort((a, b) => b.rows - a.rows);
}

/** Mảng dòng ở đường dẫn chấm (`data.facts`); rỗng = cả phản hồi. Không phải mảng đối tượng → undefined. */
export function rowsAt(json: unknown, path: string): Record<string, unknown>[] | undefined {
  let v: unknown = json;
  for (const k of path.split(".").map((s) => s.trim()).filter(Boolean)) {
    if (!isRow(v)) return undefined;
    v = v[k];
  }
  return Array.isArray(v) && v.every(isRow) ? v : undefined;
}

/** Ngày "YYYY-MM-DD" → giá trị tham số. Unix giây: biên từ = đầu ngày, biên đến = cuối ngày (giờ máy). */
export function formatDateParam(ymd: string, format: ApiJsonDateFormat, edge: "from" | "to"): string {
  const [y, mo, d] = ymd.split("-");
  if (format === "DD/MM/YYYY") return `${d}/${mo}/${y}`;
  if (format === "unix") {
    const t = edge === "from" ? new Date(+y, +mo - 1, +d) : new Date(+y, +mo - 1, +d, 23, 59, 59);
    return String(Math.floor(t.getTime() / 1000));
  }
  return ymd;
}

/** URL gốc + Đường dẫn (+ tham số ngày khi nguồn bật và Dashboard có khoảng ngày). URL không phải http(s) → ném. */
export function apiJsonUrl(config: ApiJsonConfig, s: Pick<ApiJsonSource, "path" | "dateParams" | "range">): string {
  const base = String(config.baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!isHttpUrl(base)) throw new ApiJsonError(vt("URL không hợp lệ"), vt("URL phải bắt đầu bằng http:// hoặc https://"));
  const path = String(s.path ?? "").trim().replace(/^\/+/, "");
  let url = path ? `${base}/${path}` : base;
  if (s.dateParams && s.range) {
    const { from, to, format } = s.dateParams;
    const q = [
      `${encodeURIComponent(from)}=${encodeURIComponent(formatDateParam(s.range.from, format, "from"))}`,
      `${encodeURIComponent(to)}=${encodeURIComponent(formatDateParam(s.range.to, format, "to"))}`,
    ].join("&");
    url += (url.includes("?") ? "&" : "?") + q;
  }
  return url;
}

/** Header token khi kết nối khai Tên header và kho có token. */
export function apiJsonHeaders(headerName: string | undefined, token: string | undefined): Record<string, string> {
  const name = String(headerName ?? "").trim();
  return name && token ? { [name]: token } : {};
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

/** Một lần GET: trả JSON đã parse + cỡ phản hồi + thời gian. Lỗi luôn là ApiJsonError có chữ của màn 20. */
export async function fetchApiJson(
  url: string,
  headers: Record<string, string>
): Promise<{ json: unknown; bytes: number; ms: number; status: number }> {
  assertNetAllowed(url);
  const started = Date.now();
  let res;
  try {
    res = await requestUrl({ url, method: "GET", headers, throw: false });
  } catch {
    throw new ApiJsonError(vt("Không kết nối được"), vt("{v0} không phản hồi. Kiểm mạng hoặc URL gốc.", { v0: hostOf(url) }));
  }
  const ms = Date.now() - started;
  const bytes = res.arrayBuffer?.byteLength ?? res.text.length;
  if (bytes > MAX_RESPONSE_BYTES) {
    const mb = (n: number) => formatEn(n / 1024 / 1024, 0, 1);
    throw new ApiJsonError(
      vt("Phản hồi quá lớn"),
      vt("{v0} MB, quá giới hạn {v1} MB cho một lần gọi. Bật Tham số ngày để lấy từng khoảng, hoặc tạo bảng tổng hợp ở nguồn.", { v0: mb(bytes), v1: mb(MAX_RESPONSE_BYTES) })
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(res.text);
  } catch {
    const kind = /^\s*</.test(res.text) ? "trang HTML" : vt("nội dung không phải JSON");
    throw new ApiJsonError(vt("Phản hồi không phải JSON"), vt("Máy chủ trả về {kind} (mã {status}). Kiểm lại Đường dẫn.", { kind, status: res.status }));
  }
  if (res.status < 200 || res.status >= 300) {
    const auth = res.status === 401 || res.status === 403;
    throw new ApiJsonError(vt("Máy chủ trả mã {status}", { status: res.status }), auth ? vt("Kiểm lại Tên header và Token của kết nối.") : vt("Kiểm lại Đường dẫn."));
  }
  return { json, bytes, ms, status: res.status };
}

/** Nơi chứa mảng dòng trong chữ lỗi: "phản hồi" (API JSON) hoặc "file" (Tệp JSON). */
export type RowsHost = "phản hồi" | "file";

/** Lỗi Mảng dòng: liệt kê các mảng có thật trong phản hồi (hoặc file). */
export function rowsPathError(rowsPath: string, arrays: RowArray[], hostKey: RowsHost = "phản hồi"): ApiJsonError { // i18n-ignore: khoá RowsHost
  const host = hostKey === "file" ? vt("file") : vt("phản hồi");
  const has = arrays.map((a) => `${a.path || vt("(cả {host})", { host })} (${formatEn(a.rows)})`).join(", ");
  const Host = host[0].toUpperCase() + host.slice(1);
  return new ApiJsonError(vt("Sai Mảng dòng"), vt("{Host} không có {v1}. {v2}", { Host, v1: rowsPath || vt("mảng dòng ở gốc"), v2: has ? vt("Có: {has}.", { has }) : vt("Không thấy mảng đối tượng nào trong {host}.", { host }) }));
}

/** Gọi Đường dẫn một lần, liệt kê mọi mảng đối tượng trong phản hồi (ô "Chọn mảng dòng" của wizard). */
export async function listApiJsonArrays(
  config: ApiJsonConfig,
  token: string | undefined,
  s: Pick<ApiJsonSource, "path" | "dateParams" | "range">
): Promise<RowArray[]> {
  const res = await fetchApiJson(apiJsonUrl(config, s), apiJsonHeaders(config.headerName, token));
  return findRowArrays(res.json);
}

/** Gọi nguồn một lần (wizard + adapter dùng chung): dòng ở Mảng dòng + mọi mảng tìm được + cỡ + thời gian. */
export async function probeApiJson(
  config: ApiJsonConfig,
  token: string | undefined,
  s: Pick<ApiJsonSource, "path" | "rowsPath" | "dateParams" | "range">
): Promise<{ rows: Record<string, unknown>[]; arrays: RowArray[]; bytes: number; ms: number }> {
  const url = apiJsonUrl(config, s);
  const res = await fetchApiJson(url, apiJsonHeaders(config.headerName, token));
  const arrays = findRowArrays(res.json);
  const rows = rowsAt(res.json, s.rowsPath ?? "");
  if (!rows) throw rowsPathError(s.rowsPath ?? "", arrays);
  return { rows, arrays, bytes: res.bytes, ms: res.ms };
}

/** Adapter AD-9: kết nối + token resolve lười theo `connectionId` (như NocoDB). */
export function makeApiJsonAdapter(resolve: ConnResolver): DataSourceAdapter {
  return {
    kind: "apijson",
    label: "API JSON",
    isAvailable() {
      return true;
    },
    async query(_app, source) {
      const s = source as ApiJsonSource;
      const r = resolve(s.connectionId);
      const config = (r?.config ?? {}) as ApiJsonConfig;
      let rows: Record<string, unknown>[];
      try {
        rows = (await probeApiJson(config, r?.secret, s)).rows;
      } catch (e) {
        // Mất mạng → lỗi trơn để #78 dùng số đã lưu / hiện "Chưa tải được nguồn"; lỗi cấu hình giữ nguyên.
        if (e instanceof ApiJsonError && e.title === vt("Không kết nối được")) throw new Error(e.detail);
        throw e;
      }
      const toRecords = (list: Record<string, unknown>[]): RawRecord[] =>
        list.map((row) => ({ title: pickTitle(row), frontmatter: row, extra: { remote: true } }));
      const limit = s.limit && s.limit > 0 ? s.limit : undefined;
      if (limit && rows.length > limit) return markTruncation(toRecords(rows.slice(0, limit)), limit, rows.length, "limit");
      return toRecords(rows);
    },
  };
}

/** ConnectionType API JSON (AD-9). Form Settings và bước 2 wizard riêng (settings-apijson.ts, apijson-wizard.ts). */
export const apiJsonConnectionType: ConnectionType = {
  type: "apijson",
  label: "API JSON",
  icon: "braces",
  configFields: [
    { key: "baseUrl", label: vt("URL gốc"), type: "text", placeholder: "https://api.example.vn" },
    { key: "headerName", label: vt("Tên header"), type: "text", placeholder: "X-Internal-Token" },
    { key: "ttlSec", label: vt("TTL cache (giây)"), type: "number", default: 300 },
  ],
  secretFields: [{ key: "token", label: "Token", type: "password" }],
  resourceFields: [],
  makeAdapter: makeApiJsonAdapter,
};
