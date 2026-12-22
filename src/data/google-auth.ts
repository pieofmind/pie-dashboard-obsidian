import { requestUrl } from "obsidian";
import { assertNetAllowed } from "./net-gate";
import type { ConnResolver, ConnPersist } from "./connection-types";
import { httpGetJson, HttpStatusError, legacyString } from "./remote-http";
import { vt } from "../i18n";

/**
 * Đăng nhập Google cho kết nối 'google' (một tài khoản dùng cho Sheets, Calendar, Tasks): OAuth loopback + PKCE,
 * refresh token, kiểm scope, và gọi API kèm thông báo lỗi dễ hiểu. Mỗi nguồn chỉ khai scope nó cần; token nằm
 * ở secretRef của chính kết nối, Client ID ở config của nó.
 *
 * Vì sao KHÔNG tái dùng httpJson cho token: endpoint bắt `application/x-www-form-urlencoded`.
 * Vì sao KHÔNG dùng thư viện OAuth: chỉ cần PKCE (crypto.subtle) + form-encode + 1 vòng loopback.
 *
 * BẢO MẬT: token bundle (access/refresh) TUYỆT ĐỐI KHÔNG log ra console, không đưa vào thông báo lỗi.
 */

export const GOOGLE_SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";
export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
export const GOOGLE_TASKS_SCOPE = "https://www.googleapis.com/auth/tasks.readonly";
const AUTHORIZE_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
/** Refresh sớm 60s trước hạn để tránh access token hết hạn giữa chừng một request. */
const EXPIRY_SKEW_MS = 60_000;
/** Loopback chờ callback tối đa 120s rồi bỏ cuộc (người dùng không hoàn tất consent). */
const LOOPBACK_TIMEOUT_MS = 120_000;

/** Bó token lưu gián tiếp trong settings.secrets dưới dạng JSON (KHÔNG dán tay). */
export interface TokenBundle {
  access: string;
  /** Refresh token dài hạn — chỉ nhận được lần đầu (prompt=consent + access_type=offline). */
  refresh: string;
  /** Mốc hết hạn access (epoch ms). */
  expiry: number;
  /** Các scope đã được cấp (cách nhau dấu cách). Bó cũ trước ticket #2 không có trường này. */
  scope?: string;
}

/** Cấu hình OAuth của một tài khoản/connection. */
export interface GoogleOAuthConfig {
  clientId: string;
  /** TÙY CHỌN — Desktop client (PKCE) có thể không cần; nếu là Web client thì gửi kèm khi đổi/refresh. */
  clientSecret?: string;
}

/** Một lần đăng nhập xin đủ ba quyền chỉ đọc: kết nối Google dùng được cho Sheets, Calendar, Tasks. */
export const GOOGLE_ALL_SCOPES = [GOOGLE_SHEETS_SCOPE, GOOGLE_CALENDAR_SCOPE, GOOGLE_TASKS_SCOPE];

/** Tên ngắn của dịch vụ ứng với mỗi scope (hiện ở trạng thái đăng nhập). */
export const GOOGLE_SCOPE_LABEL: Record<string, string> = {
  [GOOGLE_SHEETS_SCOPE]: "Sheets",
  [GOOGLE_CALENDAR_SCOPE]: "Calendar",
  [GOOGLE_TASKS_SCOPE]: "Tasks",
};

/* ============================================================
   PHẦN THUẦN (test được ở Node, không I/O).
   ============================================================ */

/** base64url (RFC 4648 §5): base64 chuẩn rồi +→-, /→_, bỏ padding `=`. */
function base64UrlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** challenge = base64url(SHA-256(verifier)). Dùng crypto.subtle (có ở cả Obsidian renderer lẫn Node ≥20). */
export async function pkceChallengeFromVerifier(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}

/** Sinh cặp PKCE: verifier ngẫu nhiên (32 byte → 43 ký tự base64url) + challenge S256 của nó. */
export async function pkceChallenge(): Promise<{ verifier: string; challenge: string }> {
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const verifier = base64UrlEncode(random);
  const challenge = await pkceChallengeFromVerifier(verifier);
  return { verifier, challenge };
}

/**
 * URL authorize (bước 1). CHỈ chứa challenge — KHÔNG bao giờ verifier/client_secret. `scopes` không
 * truyền → Sheets readonly (hành vi cũ). KHÔNG include_granted_scopes: nó gộp mọi quyền Client ID này từng được cấp
 * ở nơi khác (gmail.send, drive…) vào token — rộng hơn nhiều so với ba quyền chỉ đọc cần.
 */
export function buildAuthorizeUrl(
  cfg: GoogleOAuthConfig,
  args: { challenge: string; state: string; redirectUri: string; scopes?: string[] }
): string {
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: args.redirectUri,
    response_type: "code",
    scope: (args.scopes?.length ? args.scopes : [GOOGLE_SHEETS_SCOPE]).join(" "),
    access_type: "offline",
    prompt: "consent",
    code_challenge: args.challenge,
    code_challenge_method: "S256",
    state: args.state,
  });
  return `${AUTHORIZE_ENDPOINT}?${params.toString()}`;
}

/**
 * Phản hồi token endpoint → TokenBundle. `prevRefresh`/`prevScope` giữ lại khi response KHÔNG kèm
 * (refresh-grant thường không trả refresh mới — mất nó là buộc đăng nhập lại oan). Thiếu access_token
 * = phản hồi lỗi → ném.
 */
export function parseTokenResponse(json: unknown, now: number, prevRefresh?: string, prevScope?: string): TokenBundle {
  const j = (json ?? {}) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; scope?: unknown };
  if (typeof j.access_token !== "string" || !j.access_token) {
    throw new Error(vt("Google OAuth: phản hồi token thiếu access_token"));
  }
  const expiresIn = typeof j.expires_in === "number" ? j.expires_in : 0;
  const refresh = typeof j.refresh_token === "string" && j.refresh_token ? j.refresh_token : prevRefresh ?? "";
  const scope = typeof j.scope === "string" && j.scope ? j.scope : prevScope;
  const out: TokenBundle = { access: j.access_token, refresh, expiry: now + expiresIn * 1000 };
  if (scope) out.scope = scope;
  return out;
}

/** Body x-www-form-urlencoded — URLSearchParams tự escape & và = trong value. */
export function tokenFormBody(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

/** JSON.parse an toàn bó token trong secret; hỏng/rỗng → null (coi như chưa đăng nhập). */
export function parseBundle(secret: string | undefined): TokenBundle | null {
  if (!secret) return null;
  try {
    const b = JSON.parse(secret) as Partial<TokenBundle>;
    if (typeof b?.expiry !== "number") return null;
    const out: TokenBundle = { access: String(b.access ?? ""), refresh: String(b.refresh ?? ""), expiry: b.expiry };
    if (typeof b.scope === "string" && b.scope) out.scope = b.scope;
    return out;
  } catch {
    return null;
  }
}

/** Các scope đã cấp ghi trong bó token (rỗng nếu chưa đăng nhập hoặc bó cũ không ghi scope). */
export function grantedScopes(secret: string | undefined): string[] {
  return (parseBundle(secret)?.scope ?? "").split(/\s+/).filter(Boolean);
}

/**
 * Bó token CHƯA có scope `needed`? Chưa đăng nhập → true. Bó cũ không ghi scope → false (không biết thì
 * để API trả lời, không chặn oan kết nối Sheets đã chạy từ trước).
 */
export function bundleLacksScope(secret: string | undefined, needed: string): boolean {
  const b = parseBundle(secret);
  if (!b) return true;
  if (b.scope === undefined) return false;
  return !b.scope.split(/\s+/).includes(needed);
}

/**
 * Lấy access token còn hạn cho một connection: đọc bó từ secret; còn hạn (now < expiry - skew) →
 * trả access cũ (KHÔNG gọi mạng); hết hạn → refresh → persist bó mới → trả access mới; thiếu refresh
 * (chưa Connect / bó hỏng) → ném yêu cầu Reconnect. `deps` cho phép inject clock + refresh khi test.
 */
export async function getAccessToken(
  connectionId: string,
  resolve: ConnResolver,
  persist: ConnPersist,
  deps: {
    now?: () => number;
    refresh?: (cfg: GoogleOAuthConfig, refreshToken: string) => Promise<TokenBundle>;
  } = {}
): Promise<string> {
  const now = deps.now ? deps.now() : Date.now();
  const doRefresh = deps.refresh ?? ((cfg, rt) => refreshToken(cfg, rt));
  const resolved = resolve(connectionId);
  const bundle = parseBundle(resolved?.secret);
  if (!bundle || !bundle.refresh) {
    throw new Error(vt("Google: cần Reconnect (chưa có refresh token hợp lệ)"));
  }
  if (bundle.access && now < bundle.expiry - EXPIRY_SKEW_MS) {
    return bundle.access;
  }
  const config = resolved?.config ?? {};
  const cfg: GoogleOAuthConfig = {
    clientId: legacyString(config.clientId ?? ""),
    clientSecret: config.clientSecret ? legacyString(config.clientSecret) : undefined,
  };
  const fresh = { ...(await doRefresh(cfg, bundle.refresh)) };
  if (!fresh.scope && bundle.scope) fresh.scope = bundle.scope;
  await persist(connectionId, JSON.stringify(fresh));
  return fresh.access;
}

/**
 * Access token cho một dịch vụ Google, kèm kiểm đã đăng nhập + đã cấp đúng scope TRƯỚC khi gọi mạng.
 * Thông báo chỉ cho người dùng biết phải làm gì (đăng nhập / cấp quyền), không lộ token.
 */
export async function googleAccessFor(
  service: string,
  needScope: string,
  connectionId: string,
  resolve: ConnResolver,
  persist: ConnPersist,
  deps: { now?: () => number } = {}
): Promise<string> {
  const secret = resolve(connectionId)?.secret;
  if (!parseBundle(secret)?.refresh) {
    throw new Error(vt("{service}: chưa đăng nhập Google — vào Cài đặt › Kết nối, bấm \"Cấp quyền Google\"", { service }));
  }
  if (bundleLacksScope(secret, needScope)) {
    throw new Error(vt("{service}: tài khoản Google chưa cấp quyền cho dịch vụ này — vào Cài đặt › Kết nối, bấm \"Cấp quyền Google\"", { service }));
  }
  return getAccessToken(connectionId, resolve, persist, deps);
}

/**
 * GET JSON tới API Google kèm access token. Lỗi HTTP → câu dễ hiểu theo mã (KHÔNG lộ nội dung phản hồi
 * hay token); lỗi khác (vd chế độ riêng tư chặn mạng) ném nguyên.
 */
export async function googleGetJson(service: string, url: string, access: string): Promise<unknown> {
  try {
    return await httpGetJson(url, { Authorization: `Bearer ${access}` });
  } catch (e) {
    if (!(e instanceof HttpStatusError)) throw e;
    if (e.status === 401) throw new Error(vt("{service}: phiên đăng nhập Google hết hạn — kết nối lại ở Cài đặt › Kết nối", { service }));
    if (e.status === 403) throw new Error(vt("{service}: Google từ chối — chưa cấp quyền, hoặc chưa bật API {v1} trong Google Cloud", { service, v1: service }));
    if (e.status === 429) throw new Error(vt("{service}: Google đang giới hạn tần suất — thử lại sau ít phút", { service }));
    throw new Error(vt("{service} {status}: lỗi khi tải dữ liệu", { service, status: e.status }));
  }
}

/* ============================================================
   PHẦN I/O (không test được ở gate thuần — requestUrl/loopback/browser).
   ============================================================ */

/** POST token endpoint (form-encoded, mobile-safe qua requestUrl). Dùng chung cho exchange + refresh. */
async function postToken(params: Record<string, string>, prevRefresh: string | undefined, now: number): Promise<TokenBundle> {
  assertNetAllowed("Google OAuth");
  const res = await requestUrl({
    method: "POST",
    url: TOKEN_ENDPOINT,
    contentType: "application/x-www-form-urlencoded",
    body: tokenFormBody(params),
    throw: false,
  });
  if (res.status < 200 || res.status >= 300) {
    // KHÔNG lộ body (có thể chứa token/mã lỗi nhạy cảm) — chỉ status.
    throw new Error(vt("Google OAuth {status}: đổi/refresh token thất bại (có thể cần Reconnect)", { status: res.status }));
  }
  return parseTokenResponse(res.json, now, prevRefresh);
}

/** Đổi authorization code → token bundle (bước cuối của Connect). redirect_uri PHẢI trùng lúc authorize. */
export async function exchangeCode(
  cfg: GoogleOAuthConfig,
  args: { code: string; verifier: string; redirectUri: string },
  now: number = Date.now()
): Promise<TokenBundle> {
  const params: Record<string, string> = {
    client_id: cfg.clientId,
    grant_type: "authorization_code",
    code: args.code,
    code_verifier: args.verifier,
    redirect_uri: args.redirectUri,
  };
  if (cfg.clientSecret) params.client_secret = cfg.clientSecret;
  return postToken(params, undefined, now);
}

/** Đổi refresh token → access token mới (giữ refresh cũ nếu response không trả refresh mới). */
export async function refreshToken(cfg: GoogleOAuthConfig, refresh: string, now: number = Date.now()): Promise<TokenBundle> {
  const params: Record<string, string> = {
    client_id: cfg.clientId,
    grant_type: "refresh_token",
    refresh_token: refresh,
  };
  if (cfg.clientSecret) params.client_secret = cfg.clientSecret;
  return postToken(params, refresh, now);
}

/** Mở URL bằng trình duyệt ngoài (Electron shell ưu tiên; fallback window.open). */
function openExternal(url: string): void {
  try {
    const electron = window.require?.("electron") as { shell?: { openExternal?: (url: string) => Promise<void> } } | undefined;
    if (electron?.shell?.openExternal) {
      void electron.shell.openExternal(url);
      return;
    }
  } catch {
    /* không có electron (mobile) → thử window.open */
  }
  if (typeof window !== "undefined" && typeof window.open === "function") {
    window.open(url, "_blank");
  }
}

/**
 * Vòng loopback (desktop-only, v1): dựng HTTP server trên cổng ngẫu nhiên (127.0.0.1), suy ra
 * redirect_uri, dựng authorize URL qua `makeAuthorizeUrl(redirectUri)` (redirect_uri phải biết cổng
 * TRƯỚC nên URL được dựng ở đây, không truyền sẵn), mở browser, chờ `/callback?code=&state=`, khớp
 * state, đóng server. Timeout ~120s. Không có `require("http")` (mobile) → ném "chưa hỗ trợ mobile".
 */
/** Phần module Node "http" mà loopback dùng — khai riêng để không phụ thuộc @types/node (bot duyệt đọc ra any). */
interface LoopbackHttp {
  createServer(
    handler: (
      req: { url?: string },
      res: { writeHead(status: number, headers?: Record<string, string>): void; end(body?: string): void }
    ) => void
  ): {
    close(): void;
    on(event: "error", cb: (e: Error) => void): void;
    listen(port: number, host: string, cb: () => void): void;
    address(): { port: number } | string | null;
  };
}

export async function runLoopbackAuth(
  makeAuthorizeUrl: (redirectUri: string) => string,
  expectedState: string
): Promise<{ code: string; redirectUri: string }> {
  let http: LoopbackHttp | undefined;
  try {
    http = window.require?.("http") as LoopbackHttp | undefined;
  } catch {
    throw new Error(vt("Google: đăng nhập loopback chưa hỗ trợ trên mobile (dùng bản desktop)"));
  }
  if (!http?.createServer) {
    throw new Error(vt("Google: đăng nhập loopback chưa hỗ trợ trên mobile (dùng bản desktop)"));
  }

  return await new Promise((resolve, reject) => {
    let redirectUri = "";
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (!url.pathname.startsWith("/callback")) {
        res.writeHead(404);
        res.end();
        return;
      }
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(vt("<html><body>Đã kết nối Google. Bạn có thể đóng tab này và quay lại Obsidian.</body></html>"));
      window.clearTimeout(timer);
      server.close();
      if (!code || state !== expectedState) {
        reject(new Error(vt("Google: callback thiếu code hoặc state không khớp (nghi giả mạo)")));
        return;
      }
      resolve({ code, redirectUri });
    });
    const timer = window.setTimeout(() => {
      server.close();
      reject(new Error(vt("Google: hết thời gian chờ đăng nhập (120s)")));
    }, LOOPBACK_TIMEOUT_MS);
    server.on("error", (e: Error) => {
      window.clearTimeout(timer);
      reject(e);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = addr && typeof addr === "object" ? addr.port : 0;
      redirectUri = `http://127.0.0.1:${port}/callback`;
      openExternal(makeAuthorizeUrl(redirectUri));
    });
  });
}

/** Orchestrate đăng nhập: pkce → loopback → exchange → TokenBundle (kèm scope đã cấp). */
export async function authorizeGoogle(cfg: GoogleOAuthConfig, scopes: string[]): Promise<TokenBundle> {
  if (!cfg.clientId) {
    throw new Error(vt("Google: thiếu OAuth Client ID — điền ở thẻ Tài khoản Google (Cài đặt › Kết nối)"));
  }
  const { verifier, challenge } = await pkceChallenge();
  const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));
  const { code, redirectUri } = await runLoopbackAuth(
    (redirect) => buildAuthorizeUrl(cfg, { challenge, state, redirectUri: redirect, scopes }),
    state
  );
  return exchangeCode(cfg, { code, verifier, redirectUri });
}

/** `ConnectionType.oauth.authorize` cho kết nối có Client ID trong config (Sheets cũ) — xin đúng `scopes`. */
export function makeAuthorize(scopes: string[]) {
  return (ctx: { config: Record<string, unknown>; secret?: string }): Promise<TokenBundle> =>
    authorizeGoogle(
      { clientId: legacyString(ctx.config.clientId ?? ""), clientSecret: ctx.config.clientSecret ? legacyString(ctx.config.clientSecret) : undefined },
      scopes
    );
}
