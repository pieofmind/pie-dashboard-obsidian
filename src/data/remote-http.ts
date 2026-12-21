import { assertNetAllowed } from "./net-gate";
import { requestUrl } from "obsidian";

/**
 * CN4 — tách 2 mảnh generic dùng chung giữa mọi adapter remote qua HTTP (NocoDB, Airtable, ...).
 * Trước đây `pickTitle`/vòng gọi `requestUrl` sống RIÊNG trong nocodb.ts; Airtable là remote thứ 2
 * cần y hệt hai thứ này → rút ra đây để không chép lại logic HTTP ở mỗi adapter.
 */

/** #78 — chờ mạng tối đa bấy nhiêu cho một lần tải nguồn remote; quá thì coi như lỗi (không treo "Đang nạp"). */
export const REMOTE_FETCH_TIMEOUT_MS = 30_000;

/** Chuyển chuỗi y hệt `String(v)` cũ (object vẫn ra "[object Object]") — title/id/khoá đi vào dữ liệu, đổi cách chuyển là đổi kết quả. */
export const legacyString = (v: unknown): string => `${v as string}`;

/** Chọn title từ 1 row remote (không có convention cố định → thử các key phổ biến). */
export function pickTitle(row: Record<string, unknown>): string {
  const named = row.Title ?? row.title ?? row.Name ?? row.name;
  if (typeof named === "string" && named.trim()) return named;
  if (named !== undefined && named !== null) return legacyString(named);
  for (const v of Object.values(row)) {
    if (typeof v === "string" && v.trim()) return v;
  }
  return legacyString(row.Id ?? row.id ?? "");
}

/**
 * Lỗi HTTP status non-2xx từ `httpGetJson()`. Mang theo `status` để caller tự bọc thông điệp
 * riêng (vd "NocoDB 401: ..." / "Airtable 403: ...") — `httpGetJson()` không biết ngữ cảnh gọi để
 * viết message có nghĩa, chỉ biết "server trả về mã lỗi gì".
 */
export class HttpStatusError extends Error {
  constructor(public readonly status: number) {
    super(`HTTP ${status}`);
    this.name = "HttpStatusError";
  }
}

/**
 * CN6 — bọc `requestUrl` cho MỌI method (GET/POST/...) qua `requestUrl` (AD-7: mobile-safe, bypass
 * CORS). Notion API bắt POST (query database, search) nên `httpGetJson` (chỉ GET) không đủ dùng —
 * rút phần lõi ra đây, `httpGetJson` gọi lại hàm này để giữ NGUYÊN hành vi cũ (behavior-preserving).
 * `body` (nếu có) được JSON.stringify trước khi gửi. Status ngoài [200,300) → ném `HttpStatusError`
 * kèm status; 2xx → trả thẳng đối tượng response.
 */
export async function httpReq(opts: {
  url: string;
  method?: string;
  headers: Record<string, string>;
  body?: unknown;
}): Promise<{ status: number; headers: Record<string, string>; json: unknown; text: string; arrayBuffer: ArrayBuffer }> {
  assertNetAllowed(opts.url);
  const res = await requestUrl({
    url: opts.url,
    method: opts.method ?? "GET",
    headers: opts.headers,
    body: opts.body !== undefined ? (typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body)) : undefined,
    throw: false,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new HttpStatusError(res.status);
  }
  return res;
}

export async function httpJson(opts: {
  url: string;
  method?: string;
  headers: Record<string, string>;
  body?: unknown;
}): Promise<unknown> {
  const res = await httpReq(opts);
  return res.json;
}

/** GET JSON — tương thích ngược, giờ chỉ là lớp mỏng gọi `httpJson()` với method mặc định GET. */
export async function httpGetJson(url: string, headers: Record<string, string>): Promise<unknown> {
  return httpJson({ url, headers });
}

/** #77 — chạy `fn` cho từng phần tử, tối đa `limit` lời gọi cùng lúc; kết quả giữ đúng thứ tự đầu vào. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
