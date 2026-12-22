import { vt } from "../i18n";
/**
 * Cổng mạng duy nhất. Chế độ riêng tư bật → không lệnh gọi mạng, khung nhúng hay ảnh/âm thanh URL ngoài
 * nào của plugin được đi. Mọi `requestUrl` phải gọi `assertNetAllowed`; mọi URL ngoài đưa vào DOM đi qua `guardUrl`.
 */
let offline = false;

export function setOffline(v: boolean): void {
  offline = v;
}

export function isOffline(): boolean {
  return offline;
}

export class NetBlockedError extends Error {
  constructor(what: string) {
    super(vt("Chế độ riêng tư đang bật — không gọi mạng ({what}). Tắt trong Settings › Pie Dashboard.", { what }));
    this.name = "NetBlockedError";
  }
}

export function assertNetAllowed(what: string): void {
  if (offline) throw new NetBlockedError(what);
}

/** URL http(s) → "" khi riêng tư bật; đường dẫn trong vault (app://, đường tương đối) đi qua nguyên. */
export function guardUrl(src: string): string {
  return offline && /^https?:\/\//i.test(src.trim()) ? "" : src;
}
