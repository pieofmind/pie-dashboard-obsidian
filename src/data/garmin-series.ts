import { httpJson } from "./remote-http";
import type { RawRecord } from "./source-types";
import { asArr, at, str } from "./json-read";
import { GARMIN_BASE_URL } from "./garmin-auth";
import { fmtHm } from "./garmin-map";

/* ============================================================
   #46 — Chuỗi theo mốc giờ. Theo thăm dò Personal API THẬT (2026-11-22, Bearer token):
   - 200 GET {base}/wellness-service/wellness/bodyBattery/reports/daily?startDate=D&endDate=D
       → [{ date, charged, drained, bodyBatteryValuesArray: [[ms, mức]] (~6 điểm/ngày),
            bodyBatteryValueDescriptorDTOList (khoá timestamp, bodyBatteryLevel), … }]
   - Pha ngủ và stress KHÔNG có chuỗi: dailySleepData / dailyStress / stressValues đều 404,
     dailySleepSummariesByDate không có sleepLevels → không gọi, widget hiện lý do rỗng.
   ============================================================ */

export interface SeriesPoint { t: string; ms: number; v: number }

export function bodyBatteryReportUrl(date: string): string {
  return `${GARMIN_BASE_URL}/wellness-service/wellness/bodyBattery/reports/daily?startDate=${date}&endDate=${date}`;
}

/** Vị trí cột theo descriptor (mặc định [ms, mức]). */
function descriptorIndex(list: unknown, key: string, fallback: number): number {
  const d = asArr(list).find((x) => at(x, "bodyBatteryValueDescriptorKey") === key);
  const i = Number(at(d, "bodyBatteryValueDescriptorIndex"));
  return Number.isInteger(i) && i >= 0 ? i : fallback;
}

export function parseBodyBatteryReport(json: unknown): SeriesPoint[] {
  const days = asArr(json);
  return days.flatMap((d: unknown) => {
    const arr = at(d, "bodyBatteryValuesArray");
    if (!Array.isArray(arr)) return [];
    const ti = descriptorIndex(at(d, "bodyBatteryValueDescriptorDTOList"), "timestamp", 0);
    const vi = descriptorIndex(at(d, "bodyBatteryValueDescriptorDTOList"), "bodyBatteryLevel", 1);
    return asArr(arr)
      .filter((r): r is unknown[] => Array.isArray(r))
      .map((r) => ({ ms: Number(r[ti]), v: r[vi] == null ? NaN : Number(r[vi]) }))
      .filter((p) => Number.isFinite(p.ms) && Number.isFinite(p.v) && p.v >= 0)
      .map((p) => ({ t: fmtHm(p.ms), ms: p.ms, v: p.v }));
  }).sort((x, y) => x.ms - y.ms);
}

/** Chuỗi là phần thêm: lỗi/không có thì trả undefined, bản ghi ngày giữ nguyên. */
export async function trySeries(url: string, headers: Record<string, string>): Promise<unknown> {
  try {
    return await httpJson({ url, headers });
  } catch {
    return undefined;
  }
}

export const latestDate = (records: RawRecord[]): string =>
  records.map((r) => str(r.frontmatter?.date || "")).filter(Boolean).sort().pop() || "";

/** Gắn chuỗi vào bản ghi của `date` (bản sao mới); mảng rỗng = không gắn. */
export function attach(records: RawRecord[], date: string, fields: Record<string, unknown[]>): RawRecord[] {
  const extra = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.length));
  if (!Object.keys(extra).length) return records;
  return records.map((r) => (r.frontmatter?.date === date ? { ...r, frontmatter: { ...r.frontmatter, ...extra } } : r));
}

/** Danh sách bản ghi của phản hồi: mảng gốc hoặc `{ data: [...] }`. */
export const listOf = (data: unknown): unknown[] => asArr(Array.isArray(data) ? data : at(data, "data"));

export const row = (title: string, frontmatter: Record<string, unknown>, tag: string): RawRecord => ({ title, frontmatter, tags: ["garmin", tag], links: [] });
