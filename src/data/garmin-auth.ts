import { httpReq } from "./remote-http";
import type { RawRecord } from "./source-types";
import { at } from "./json-read";
import { vt } from "../i18n";

/** Base URL của Garmin Connect Personal API (bản quốc tế). */
export const GARMIN_BASE_URL = "https://personal.connectapi.garmin.com";
export const GARMIN_TOKEN_URL = `${GARMIN_BASE_URL}/personalapitoken-service/personal-api/personal-api-key/token`;

/** Cache lưu Bearer token tạm trong bộ nhớ (23.5 giờ). */
interface TokenCacheEntry {
  token: string;
  expiresAt: number;
}

const tokenCache = new Map<string, TokenCacheEntry>();

export function clearGarminTokenCache(): void {
  tokenCache.clear();
}

/** Cache dữ liệu query để tránh gọi API liên tục mỗi khi chuyển dashboard. */
interface DataCacheEntry {
  data: RawRecord[];
  expiresAt: number;
}

export const dataCache = new Map<string, DataCacheEntry>();

/** Xoá cache truy vấn. Nếu truyền connectionId thì xoá của connection đó, ngược lại xoá hết. */
export function clearGarminCache(connectionId?: string): void {
  if (connectionId) {
    for (const key of dataCache.keys()) {
      if (key.startsWith(`${connectionId}:`)) {
        dataCache.delete(key);
      }
    }
  } else {
    dataCache.clear();
    clearGarminTokenCache();
  }
}

/** Đổi Personal API Key lấy 24h Bearer token từ endpoint chính thức của Garmin. */
export async function exchangeGarminToken(apiKey: string): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new Error(vt("Garmin API: Chưa cấu hình Personal API Key"));

  const cached = tokenCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  const res = await httpReq({
    url: GARMIN_TOKEN_URL,
    method: "POST",
    headers: {
      Authorization: `ApiKey ${key}`,
    },
  });

  const raw = (res.text ?? "").trim();
  let token = raw;
  if (raw.startsWith("{")) {
    try {
      const json: unknown = typeof res.json === "object" && res.json ? res.json : JSON.parse(raw);
      token = (at(json, "accessToken") || at(json, "access_token") || at(json, "token") || raw) as string;
    } catch {
      token = raw;
    }
  }

  if (!token) {
    throw new Error(vt("Garmin API: Không lấy được Bearer token từ phản hồi server"));
  }

  tokenCache.set(key, {
    token,
    expiresAt: Date.now() + 23.5 * 3600 * 1000,
  });

  return token;
}

