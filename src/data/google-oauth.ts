import type { ConnectionType, ConnResolver, ConnPersist, ResourceOption } from "./connection-types";
import type { DataSourceAdapter, GoogleSheetsSource, RawRecord } from "./source-types";
import { tabularToRaw, type Tabular } from "./tabular";
import { httpGetJson, HttpStatusError, legacyString } from "./remote-http";
import { at } from "./json-read";
import { getAccessToken, parseBundle } from "./google-auth";
import { vt } from "../i18n";

/**
 * Connector Google Sheets (CN7.1): đọc Values API. Phần đăng nhập (OAuth loopback + PKCE, refresh,
 * kiểm scope) nằm ở `google-auth.ts`, dùng chung với Google Calendar / Google Tasks.
 */

/* ============================================================
   CN7.1 — đọc DỮ LIỆU Sheets. Values API trả mảng 2 chiều (hàng 0 = header, không kiểu cột) nên
   dùng lại hạ tầng tabular.ts (tabularToRaw) — chỉ đổi `extra` sang remote (Sheets KHÔNG phải file).
   ============================================================ */

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
/** TRẦN an toàn khi kéo cả range — giống các adapter remote khác, tránh treo Obsidian trên sheet khổng lồ. */
const MAX_ROWS = 10000;

/**
 * Mảng 2 chiều của Values API (`values[0]` = header, hàng sau = data) → Tabular. THUẦN.
 * Hàng thiếu ô so với header → điền "" (Sheets bỏ trống ô cuối). Header rỗng/thiếu → {headers:[],rows:[]}.
 */
export function valuesToTabular(values: unknown[][]): Tabular {
  const grid = Array.isArray(values) ? values : [];
  const head = Array.isArray(grid[0]) ? grid[0] : [];
  const headers = head.map((h) => legacyString(h ?? ""));
  if (headers.length === 0) return { headers: [], rows: [] };
  const rows = grid.slice(1).map((rec) => {
    const cells = Array.isArray(rec) ? rec : [];
    const r: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      const cell = cells[idx];
      r[h] = cell !== undefined && cell !== null ? cell : "";
    });
    return r;
  });
  return { headers, rows };
}

/** Values API → RawRecord[]. REMOTE (extra.remote+googlesheets, KHÔNG file — tái dùng tabularToRaw). */
export function valuesToRaw(values: unknown[][]): RawRecord[] {
  return tabularToRaw(valuesToTabular(values), { remote: true, googlesheets: true });
}

/** Nhận ID trần hoặc link Google Sheets (…/spreadsheets/d/<ID>/edit) → ID. Thuần. */
export function parseSpreadsheetId(input: string): string {
  const t = input.trim();
  return /\/spreadsheets\/d\/([\w-]+)/.exec(t)?.[1] ?? t;
}

function valuesUrl(spreadsheetId: string, range: string): string {
  return `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
}

/**
 * Adapter Google Sheets (CN7.1). CHỈ HTTP qua `httpGetJson` (mobile-safe). Access token lấy qua
 * `getAccessToken` (CN7.0) — tự refresh + persist khi hết hạn. spreadsheetId: source tự khai → dùng
 * nó; không thì suy từ config connection (1 connection = 1 spreadsheet, theo mẫu Airtable baseId).
 * describeResource → null: Values API không trả kiểu cột → rơi về suy kiểu AD-11 (như CSV).
 */
export function makeGoogleSheetsAdapter(resolve: ConnResolver, persist?: ConnPersist): DataSourceAdapter {
  // persist chỉ cần khi refresh token; collection-service luôn nối persist thật cho connector OAuth.
  const persistFn: ConnPersist = persist ?? (async () => {});
  return {
    kind: "googlesheets",
    label: "Google Sheets",
    isAvailable() {
      return true;
    },
    async query(_app, source) {
      const s = source as GoogleSheetsSource;
      const config = resolve(s.connectionId)?.config ?? {};
      const spreadsheetId = parseSpreadsheetId(s.spreadsheetId || legacyString(config.spreadsheetId ?? ""));
      if (!spreadsheetId || !s.range) {
        throw new Error(vt("Google Sheets: chưa cấu hình spreadsheet/range"));
      }
      const access = await getAccessToken(s.connectionId, resolve, persistFn);
      let body: unknown;
      try {
        body = await httpGetJson(valuesUrl(spreadsheetId, s.range), { Authorization: `Bearer ${access}` });
      } catch (e) {
        if (e instanceof HttpStatusError) {
          throw new Error(vt("Google Sheets {status}: lỗi khi tải (kiểm tra quyền/Reconnect)", { status: e.status }));
        }
        throw e;
      }
      // Values API KHÔNG phân trang (trả cả range) → cắt: giữ header + tối đa MAX_ROWS hàng data.
      const bodyValues = at(body, "values");
      const values = (Array.isArray(bodyValues) ? bodyValues : []) as unknown[][];
      return valuesToRaw(values.slice(0, MAX_ROWS + 1));
    },
    async describeResource(): Promise<null> {
      return null;
    },
  };
}

/**
 * Liệt kê các tab của spreadsheet đã cấu hình → dropdown chọn (khỏi gõ tên tab tay). listResources
 * KHÔNG có resolve/persist nên đọc access token TRỰC TIẾP từ secret bundle; token hết hạn/từ chối →
 * trả [] (wizard fallback ô nhập tay), KHÔNG tự refresh ở đây (không có persist để lưu token mới).
 */
export async function listGoogleSheetsTabs(ctx: {
  config: Record<string, unknown>;
  secret?: string;
}): Promise<ResourceOption[]> {
  const spreadsheetId = legacyString(ctx.config.spreadsheetId ?? "");
  const access = parseBundle(ctx.secret)?.access ?? "";
  if (!spreadsheetId || !access) return [];
  let body: unknown;
  try {
    body = await httpGetJson(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties`, {
      Authorization: `Bearer ${access}`,
    });
  } catch {
    return [];
  }
  const bodySheets = at(body, "sheets");
  const sheets = (Array.isArray(bodySheets) ? bodySheets : []) as Array<{ properties?: { title?: string } }>;
  const out: ResourceOption[] = [];
  for (const sh of sheets) {
    const title = String(sh.properties?.title ?? "");
    if (!title) continue;
    out.push({ label: title, values: { range: title } });
  }
  return out;
}

/* ============================================================
   ConnectionType Google Sheets — token qua Connect (OAuth), KHÔNG dán tay (secretFields rỗng).
   CN7.1: adapter đọc thật (makeGoogleSheetsAdapter) + dropdown tab (listGoogleSheetsTabs) →
   connection-types.ts push vào CONNECTION_TYPES (an toàn hiện UI Settings/Wizard).
   ============================================================ */

export const googleSheetsConnectionType: ConnectionType = {
  type: "googlesheets",
  label: "Google Sheets",
  icon: "sheet",
  accountType: "google",
  configFields: [],
  secretFields: [],
  resourceFields: [
    { key: "spreadsheetId", label: vt("Spreadsheet (ID hoặc link)"), type: "text", placeholder: vt("1AbC… hoặc link Google Sheets") },
    { key: "range", label: "Tab/Range", type: "text", placeholder: "Sheet1" },
  ],
  listResources: listGoogleSheetsTabs,
  makeAdapter: makeGoogleSheetsAdapter,
};
