// Thanh tìm kiếm: các việc ra mạng (tỷ giá, Wikipedia, thời tiết, cổ phiếu) và tạo note mới theo cấu hình.
import { Notice, TFile, TFolder, normalizePath, type App } from "obsidian";
import { httpGetJson } from "../data/remote-http";
import { isOffline } from "../data/net-gate";
import { fillDailyTemplate } from "./home-models";
import { convertFx, formatNumber, newNoteName, wikiSummaryUrl, type SearchQuery } from "./search-models";
import { weatherText, type RemoteAsk } from "./search-answers";
import type { Group } from "./search-sources";

// Hình JSON các API ngoài trả về (chỉ những trường đọc tới).
interface FxJson { rates?: Record<string, number> }
interface WikiJson { content_urls?: { desktop?: { page?: string } }; title?: string; extract?: string }
interface GeoJson { results?: { latitude: number; longitude: number; name?: string; country?: string }[] }
interface WeatherJson { current?: { weather_code: number; temperature_2m: number; relative_humidity_2m: number; wind_speed_10m: number } }
interface QuoteMeta { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number; symbol?: string; longName?: string; currency?: string }
interface ChartJson { chart?: { result?: { meta?: QuoteMeta }[] } }

const FX_TTL = 60 * 60 * 1000;
let fxCache: { at: number; rates: Promise<Record<string, number>> } | null = null;
function loadRates(): Promise<Record<string, number>> {
  if (fxCache && Date.now() - fxCache.at < FX_TTL) return fxCache.rates;
  const rates = httpGetJson("https://open.er-api.com/v6/latest/USD", {}).then((r) => {
    const j = r as FxJson | null;
    if (!j?.rates) throw new Error("Không đọc được bảng tỷ giá");
    return j.rates;
  });
  fxCache = { at: Date.now(), rates };
  rates.catch(() => (fxCache = null));
  return rates;
}

export const netMsg = (e: unknown) => (isOffline() ? "Đang bật chế độ không ra mạng (Settings › Pie Dashboard)" : `Lỗi: ${(e as Error)?.message || String(e)}`);

export async function fxWikiGroup(q: SearchQuery, lang: string): Promise<Group> {
  if (q.kind === "fx") {
    const v = convertFx(await loadRates(), q.amount, q.from, q.to);
    if (v === null) return { title: "Đổi tiền", items: [{ icon: "web", title: `Không có mã tiền ${q.from} hoặc ${q.to}` }] };
    return { title: "Đổi tiền · open.er-api.com", items: [], calc: { expr: `${formatNumber(q.amount)} ${q.from} =`, value: `${formatNumber(v)} ${q.to}`, raw: Math.round(v * 100) / 100 } };
  }
  if (q.kind !== "wiki") return { title: "", items: [] };
  const url = wikiSummaryUrl(lang, q.text);
  const j = url ? ((await httpGetJson(url, {})) as WikiJson | null) : null;
  const page = j?.content_urls?.desktop?.page;
  return { title: "Wikipedia", items: [{ icon: "web", title: j?.title || q.text, snippet: j?.extract || "Không có tóm tắt", verb: "Mở trang", run: page ? () => window.open(page) : undefined }] };
}

export async function askGroup(a: RemoteAsk): Promise<Group> {
  if (a.kind === "weather") {
    const geo = (await httpGetJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=vi&name=${encodeURIComponent(a.place)}`, {})) as GeoJson | null;
    const p = geo?.results?.[0];
    if (!p) return { title: "Thời tiết", items: [{ icon: "web", title: `Không tìm thấy nơi "${a.place}"` }] };
    const w = (await httpGetJson(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`, {})) as WeatherJson | null;
    const c = w?.current;
    if (!c) throw new Error("Không đọc được thời tiết");
    const where = [p.name, p.country].filter(Boolean).join(", ");
    return { title: "Thời tiết · open-meteo.com", items: [], calc: { expr: `${where} · ${weatherText(c.weather_code)}`, value: `${Math.round(c.temperature_2m)}°C · ẩm ${c.relative_humidity_2m}% · gió ${Math.round(c.wind_speed_10m)} km/h`, raw: c.temperature_2m } };
  }
  const j = (await httpGetJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(a.symbol)}?range=1d&interval=1d`, {})) as ChartJson | null;
  const m = j?.chart?.result?.[0]?.meta;
  if (!m?.regularMarketPrice) return { title: "Cổ phiếu", items: [{ icon: "web", title: `Không có mã ${a.symbol}`, path: "Cổ phiếu Việt Nam thêm đuôi .VN, ví dụ VNM.VN" }] };
  const prev = m.chartPreviousClose ?? m.previousClose;
  const ch = prev ? ((m.regularMarketPrice - prev) / prev) * 100 : null;
  const sign = ch === null ? "" : ` · ${ch >= 0 ? "+" : ""}${ch.toFixed(2)}%`;
  return { title: "Giá · Yahoo Finance", items: [], calc: { expr: `${m.symbol}${m.longName ? " · " + m.longName : ""}`, value: `${formatNumber(m.regularMarketPrice)} ${m.currency ?? ""}${sign}`, raw: m.regularMarketPrice } };
}

export interface NewNoteCfg { folder?: unknown; template?: unknown; name?: unknown }
const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

async function ensureFolder(app: App, dir: string): Promise<TFolder> {
  const ex = app.vault.getAbstractFileByPath(dir);
  if (ex instanceof TFolder) return ex;
  await app.vault.createFolder(dir);
  return app.vault.getAbstractFileByPath(dir) as TFolder;
}

/** Tạo note theo cấu hình (thư mục, mẫu, tên) rồi trả file; tên trùng thì thêm " 2", " 3"… */
export async function createNote(app: App, cfg: NewNoteCfg, query: string): Promise<TFile | null> {
  const fmt = (p: string) => window.moment().format(p);
  const name = newNoteName(s(cfg.name), query, fmt);
  try {
    const folder = s(cfg.folder) ? await ensureFolder(app, normalizePath(s(cfg.folder))) : app.fileManager.getNewFileParent("");
    const base = folder.isRoot() ? "" : folder.path + "/";
    let path = normalizePath(`${base}${name}.md`);
    for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = normalizePath(`${base}${name} ${i}.md`);
    let body = "";
    const tp = s(cfg.template);
    if (tp) {
      const t = app.metadataCache.getFirstLinkpathDest(tp.replace(/\.md$/, ""), "") ?? app.vault.getAbstractFileByPath(normalizePath(tp));
      if (t instanceof TFile) body = fillDailyTemplate(await app.vault.read(t), name, fmt, "YYYY-MM-DD");
      else new Notice(`Không thấy mẫu "${tp}", tạo note trống`);
    }
    return await app.vault.create(path, body);
  } catch (e) {
    new Notice(`Không tạo được note: ${(e as Error).message}`);
    return null;
  }
}
