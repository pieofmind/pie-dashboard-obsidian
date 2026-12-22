// Thời tiết thật cho widget Weather — Open-Meteo (miễn phí, không cần key). Gửi TÊN THÀNH PHỐ tới
// geocoding-api.open-meteo.com và toạ độ tới api.open-meteo.com. Gọi mạng qua httpGetJson (ADR-0005:
// remote chỉ qua requestUrl). Phần dựng URL / đọc kết quả là hàm thuần để test trong Node.

import { httpGetJson } from "./remote-http";
import { asObj, at } from "./json-read";
import { vt } from "../i18n";

/** Một ngày dự báo. */
export interface WeatherDay {
  /** `YYYY-MM-DD` theo múi giờ địa điểm. */
  date: string;
  code: number;
  max: number;
}

/** Thời tiết hiện tại + dự báo các ngày tới. */
export interface WeatherReport {
  place: string;
  temp: number;
  feels: number;
  humidity: number;
  wind: number;
  code: number;
  days: WeatherDay[];
}

/** Mã thời tiết WMO → nhãn tiếng Việt + icon lucide + có phải nắng (tô màu amber như prototype). */
export function describeWeather(code: number): { label: string; icon: string; sunny: boolean } {
  if (code === 0) return { label: vt("Trời quang"), icon: "sun", sunny: true };
  if (code === 1 || code === 2) return { label: vt("Mây rải rác"), icon: "cloud-sun", sunny: true };
  if (code === 3) return { label: vt("Nhiều mây"), icon: "cloud", sunny: false };
  if (code === 45 || code === 48) return { label: vt("Sương mù"), icon: "cloud-fog", sunny: false };
  if (code >= 51 && code <= 57) return { label: vt("Mưa phùn"), icon: "cloud-drizzle", sunny: false };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: vt("Mưa"), icon: "cloud-rain", sunny: false };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: vt("Tuyết"), icon: "cloud-snow", sunny: false };
  if (code >= 95) return { label: vt("Dông"), icon: "cloud-lightning", sunny: false };
  return { label: vt("Không rõ"), icon: "cloud", sunny: false };
}

/** URL tìm toạ độ theo tên thành phố. */
export function geocodeUrl(city: string): string {
  return `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=vi&format=json`;
}

/** URL dự báo: hiện tại + 5 ngày (hôm nay + 4 ngày tới). */
export function forecastUrl(lat: number, lon: number): string {
  return (
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code" +
    "&daily=weather_code,temperature_2m_max&timezone=auto&forecast_days=5"
  );
}

/** Đọc kết quả geocoding; không thấy thành phố → ném lỗi rõ ràng. */
export function parseGeocode(json: unknown, city: string): { lat: number; lon: number; name: string } {
  const results = at(json, "results");
  const hit: unknown = Array.isArray(results) ? results[0] : undefined;
  const lat = Number(at(hit, "latitude"));
  const lon = Number(at(hit, "longitude"));
  if (!hit || !Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error(vt("Không tìm thấy địa điểm \"{city}\"", { city }));
  const name: unknown = at(hit, "name") || city;
  return { lat, lon, name: String(name) };
}

/** Đọc kết quả dự báo; thiếu trường hiện tại → ném lỗi (để widget hiện lỗi, không bịa số). */
export function parseForecast(json: unknown, place: string): WeatherReport {
  const cur = at(json, "current");
  const n = (v: unknown) => Number(v);
  if (!cur || !Number.isFinite(n(at(cur, "temperature_2m")))) throw new Error(vt("Open-Meteo trả dữ liệu thiếu"));
  const d = asObj(at(json, "daily"));
  const dates: unknown[] = Array.isArray(d.time) ? d.time : [];
  const days = dates.map((date, i) => ({
    date: String(date),
    code: n((d.weather_code as unknown[] | undefined)?.[i]),
    max: n((d.temperature_2m_max as unknown[] | undefined)?.[i]),
  })).filter((x) => Number.isFinite(x.code) && Number.isFinite(x.max));
  return {
    place,
    temp: n(at(cur, "temperature_2m")),
    feels: n(at(cur, "apparent_temperature")),
    humidity: n(at(cur, "relative_humidity_2m")),
    wind: n(at(cur, "wind_speed_10m")),
    code: n(at(cur, "weather_code")),
    days,
  };
}

const CACHE_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; report: Promise<WeatherReport> }>();

/** Thời tiết của thành phố, cache 30 phút (nhiều widget/rerender không gọi lặp). Lỗi thì bỏ cache để lần sau thử lại. */
export function loadWeather(city: string): Promise<WeatherReport> {
  const key = city.trim().toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.report;
  const report = (async () => {
    const geo = parseGeocode(await httpGetJson(geocodeUrl(city), {}), city);
    return parseForecast(await httpGetJson(forecastUrl(geo.lat, geo.lon), {}), geo.name);
  })();
  cache.set(key, { at: Date.now(), report });
  report.catch(() => cache.delete(key));
  return report;
}
