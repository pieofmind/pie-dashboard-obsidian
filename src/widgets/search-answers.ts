import { locale, vt } from "../i18n";
// Trả lời nhanh của thanh tìm kiếm: đồng xu/xúc xắc/số ngẫu nhiên, ngày tháng, giờ nơi khác (hàm thuần),
// cùng cách nhận câu hỏi thời tiết / cổ phiếu (gọi mạng ở search-pack).

export type Answer =
  | { kind: "random"; expr: string; value: string }
  | { kind: "date"; expr: string; value: string }
  | { kind: "worldtime"; expr: string; value: string };
export type RemoteAsk = { kind: "weather"; place: string } | { kind: "stock"; symbol: string };

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();

export const CITY_TZ: Record<string, [string, string]> = {
  "ha noi": [vt("Hà Nội"), "Asia/Ho_Chi_Minh"], hanoi: [vt("Hà Nội"), "Asia/Ho_Chi_Minh"], "sai gon": [vt("Sài Gòn"), "Asia/Ho_Chi_Minh"],
  "ho chi minh": ["TP.HCM", "Asia/Ho_Chi_Minh"], "viet nam": [vt("Việt Nam"), "Asia/Ho_Chi_Minh"], tokyo: ["Tokyo", "Asia/Tokyo"],
  "nhat ban": [vt("Nhật Bản"), "Asia/Tokyo"], seoul: ["Seoul", "Asia/Seoul"], "han quoc": [vt("Hàn Quốc"), "Asia/Seoul"],
  "bac kinh": [vt("Bắc Kinh"), "Asia/Shanghai"], beijing: [vt("Bắc Kinh"), "Asia/Shanghai"], shanghai: [vt("Thượng Hải"), "Asia/Shanghai"],
  "trung quoc": [vt("Trung Quốc"), "Asia/Shanghai"], "hong kong": [vt("Hồng Kông"), "Asia/Hong_Kong"], taipei: [vt("Đài Bắc"), "Asia/Taipei"],
  singapore: ["Singapore", "Asia/Singapore"], bangkok: ["Bangkok", "Asia/Bangkok"], "thai lan": [vt("Thái Lan"), "Asia/Bangkok"],
  jakarta: ["Jakarta", "Asia/Jakarta"], manila: ["Manila", "Asia/Manila"], "kuala lumpur": ["Kuala Lumpur", "Asia/Kuala_Lumpur"],
  delhi: ["New Delhi", "Asia/Kolkata"], "an do": [vt("Ấn Độ"), "Asia/Kolkata"], dubai: ["Dubai", "Asia/Dubai"],
  moscow: ["Moskva", "Europe/Moscow"], london: ["London", "Europe/London"], anh: ["Anh", "Europe/London"],
  paris: ["Paris", "Europe/Paris"], phap: [vt("Pháp"), "Europe/Paris"], berlin: ["Berlin", "Europe/Berlin"], duc: [vt("Đức"), "Europe/Berlin"],
  amsterdam: ["Amsterdam", "Europe/Amsterdam"], madrid: ["Madrid", "Europe/Madrid"], rome: ["Rome", "Europe/Rome"],
  "new york": ["New York", "America/New_York"], "los angeles": ["Los Angeles", "America/Los_Angeles"],
  "san francisco": ["San Francisco", "America/Los_Angeles"], chicago: ["Chicago", "America/Chicago"], toronto: ["Toronto", "America/Toronto"],
  sydney: ["Sydney", "Australia/Sydney"], uc: [vt("Úc"), "Australia/Sydney"], melbourne: ["Melbourne", "Australia/Melbourne"],
  "sao paulo": [vt("São Paulo"), "America/Sao_Paulo"], utc: ["UTC", "UTC"],
};

const p2 = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
const DOW = [vt("Chủ nhật"), vt("Thứ Hai"), vt("Thứ Ba"), vt("Thứ Tư"), vt("Thứ Năm"), vt("Thứ Sáu"), vt("Thứ Bảy")];
const dayLabel = (d: Date) => `${DOW[d.getDay()]}, ${ymd(d)}`;
const DAY = 86400000;
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Số tuần ISO của ngày `d`. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / DAY + 1) / 7);
}

export function randomAnswer(raw: string, rng: () => number): Answer | null {
  const q = fold(raw);
  if (/^(tung )?(dong xu|coin|flip( a coin)?|sap ngua)$/.test(q)) return { kind: "random", expr: vt("Tung đồng xu"), value: rng() < 0.5 ? vt("Ngửa") : vt("Sấp") };
  const dice = /^(?:(\d{0,2})d(\d{1,3})|(?:xuc xac|dice)(?: (\d{1,2}))?)$/.exec(q);
  if (dice) {
    const n = Math.min(Math.max(Number(dice[1] || dice[3] || 1), 1), 20);
    const sides = Math.min(Math.max(Number(dice[2] || 6), 2), 1000);
    const rolls = Array.from({ length: n }, () => 1 + Math.floor(rng() * sides));
    return { kind: "random", expr: vt("{n} xúc xắc {sides} mặt", { n, sides }), value: n > 1 ? `${rolls.join(" + ")} = ${rolls.reduce((a, b) => a + b, 0)}` : String(rolls[0]) };
  }
  const r = /^(?:random|ngau nhien|so ngau nhien)\s+(-?\d+)\s*(?:-|den|to|\s)\s*(-?\d+)$/.exec(q);
  if (r) {
    const lo = Math.min(+r[1], +r[2]), hi = Math.max(+r[1], +r[2]);
    return { kind: "random", expr: vt("Số ngẫu nhiên {lo} đến {hi}", { lo, hi }), value: String(lo + Math.floor(rng() * (hi - lo + 1))) };
  }
  return null;
}

export function dateAnswer(raw: string, now: Date): Answer | null {
  const q = fold(raw);
  if (/^(hom nay|today|ngay mai|tomorrow|hom qua|yesterday)$/.test(q)) {
    const off = /mai|tomorrow/.test(q) ? 1 : /qua|yesterday/.test(q) ? -1 : 0;
    const d = new Date(startOf(now).getTime() + off * DAY);
    return { kind: "date", expr: raw.trim(), value: vt("{v0} · tuần {v1}", { v0: dayLabel(d), v1: isoWeek(d) }) };
  }
  if (/^(tuan nay|tuan may|week)$/.test(q)) return { kind: "date", expr: vt("Tuần này"), value: vt("Tuần {v0} năm {v1}", { v0: isoWeek(now), v1: now.getFullYear() }) };
  const rel = /^(\d{1,4})\s*(ngay|tuan|thang|days?|weeks?|months?)\s*(nua|toi|sau|truoc|later|ago)?$/.exec(q) ?? /^in (\d{1,4}) (days?|weeks?|months?)$/.exec(q);
  if (rel && (rel[3] || q.startsWith("in "))) {
    const n = Number(rel[1]) * (/truoc|ago/.test(rel[3] ?? "") ? -1 : 1);
    const unit = rel[2];
    const d = startOf(now);
    if (/thang|month/.test(unit)) d.setMonth(d.getMonth() + n);
    else d.setDate(d.getDate() + n * (/tuan|week/.test(unit) ? 7 : 1));
    return { kind: "date", expr: raw.trim(), value: dayLabel(d) };
  }
  const until = /^(?:den|until|con bao lau (?:den|toi)|bao lau (?:den|toi))\s+(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/.exec(q);
  if (until) {
    let t = new Date(Number(until[3] ?? now.getFullYear()), Number(until[2]) - 1, Number(until[1]));
    if (!until[3] && t < startOf(now)) t = new Date(t.getFullYear() + 1, t.getMonth(), t.getDate());
    const days = Math.round((t.getTime() - startOf(now).getTime()) / DAY);
    return { kind: "date", expr: vt("Đến {v0}", { v0: dayLabel(t) }), value: days === 0 ? vt("Hôm nay") : days > 0 ? vt("Còn {days} ngày", { days }) : vt("Đã qua {v0} ngày", { v0: -days }) };
  }
  return null;
}

export function worldTimeAnswer(raw: string, now: Date): Answer | null {
  const m = /^(?:gio|time in|time at|mấy giờ ở|may gio o|gio o)\s+(.+)$/.exec(fold(raw));
  const city = m ? CITY_TZ[m[1].trim()] : undefined;
  if (!city) return null;
  const t = new Intl.DateTimeFormat(locale(), { timeZone: city[1], hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
  const day = new Intl.DateTimeFormat(locale(), { timeZone: city[1], weekday: "long", day: "2-digit", month: "2-digit" }).format(now);
  return { kind: "worldtime", expr: vt("Giờ ở {v0}", { v0: city[0] }), value: `${t} · ${day}` };
}

export function remoteAsk(raw: string): RemoteAsk | null {
  const w = /^(?:thoi tiet|weather)\s+(.+)$/.exec(fold(raw));
  if (w) return { kind: "weather", place: raw.trim().replace(/^\S+\s+(tiết\s+|tiet\s+)?/i, "").trim() || w[1] };
  const s = /^(?:co phieu|stock|gia|quote)\s+([a-z0-9.^=-]{1,15})$/.exec(fold(raw)) ?? /^\$([a-z0-9.^=-]{1,15})$/.exec(fold(raw));
  if (s) return { kind: "stock", symbol: s[1].toUpperCase() };
  const c = /^(btc|eth|sol|bnb|xrp|doge|ada|ton)$/.exec(fold(raw));
  if (c) return { kind: "stock", symbol: `${c[1].toUpperCase()}-USD` };
  return null;
}

const WMO: Array<[number[], string]> = [
  [[0], vt("Trời quang")], [[1, 2], vt("Ít mây")], [[3], vt("Nhiều mây")], [[45, 48], vt("Sương mù")], [[51, 53, 55, 56, 57], vt("Mưa phùn")],
  [[61, 63, 65, 66, 67, 80, 81, 82], vt("Mưa")], [[71, 73, 75, 77, 85, 86], vt("Tuyết")], [[95, 96, 99], vt("Dông")],
];
export const weatherText = (code: number) => WMO.find(([c]) => c.includes(code))?.[1] ?? vt("Không rõ");

export const WEB_ENGINES: Record<string, [string, string]> = {
  google: ["Google", "https://www.google.com/search?q="],
  duckduckgo: ["DuckDuckGo", "https://duckduckgo.com/?q="],
  bing: ["Bing", "https://www.bing.com/search?q="],
  brave: ["Brave", "https://search.brave.com/search?q="],
  perplexity: ["Perplexity", "https://www.perplexity.ai/search?q="],
};
export function webSearchUrl(engine: unknown, q: string): string {
  const e = WEB_ENGINES[typeof engine === "string" ? engine : ""] ?? WEB_ENGINES.google;
  return e[1] + encodeURIComponent(q.trim());
}
