import { httpJson } from "./remote-http";
import type { ConnectionType, ConnResolver } from "./connection-types";
import type { DataSourceAdapter, GarminSource, RawRecord } from "./source-types";
import { asArr, at, isObj } from "./json-read";
import { GARMIN_BASE_URL, GARMIN_TOKEN_URL, clearGarminTokenCache, clearGarminCache, exchangeGarminToken, dataCache } from "./garmin-auth";
import { computeDateRange, round2, mapGarminDaily, mapGarminSleep, mapGarminActivity } from "./garmin-map";
import { bodyBatteryReportUrl, parseBodyBatteryReport, trySeries, latestDate, attach, listOf, row } from "./garmin-series";
import { GARMIN_SCHEMAS, describeGarminResource, listGarminResources } from "./garmin-schemas";
import type { SeriesPoint } from "./garmin-series";
import { vt } from "../i18n";

export { GARMIN_BASE_URL, GARMIN_TOKEN_URL, clearGarminTokenCache, clearGarminCache, exchangeGarminToken };
export { computeDateRange, mapGarminDaily, mapGarminSleep, mapGarminActivity };
export { bodyBatteryReportUrl, parseBodyBatteryReport };
export type { SeriesPoint };
export { GARMIN_SCHEMAS, describeGarminResource, listGarminResources };

/* ============================================================
   makeGarminAdapter
   ============================================================ */

export function makeGarminAdapter(resolve: ConnResolver): DataSourceAdapter {
  return {
    kind: "garmin",
    label: "Garmin Connect",
    isAvailable: () => true,
    async query(_app, source) {
      const s = source as GarminSource;
      const connId = String(s.connectionId || "");
      const res = resolve(connId);
      if (!res?.secret) {
        throw new Error(vt("Garmin Connect: Chưa cấu hình Personal API Key cho kết nối này"));
      }

      const resourceType = String(s.resourceType || "daily-summary");
      const daysBack = Number(s.daysBack || res.config?.daysBack || 7);
      const ttlSec = Number(res.config?.ttlSec || 900);
      const cacheKey = `${connId}:${resourceType}:${daysBack}`;

      // Kiểm tra cache
      const cached = dataCache.get(cacheKey);
      if (cached && Date.now() < cached.expiresAt) {
        return cached.data;
      }

      const token = await exchangeGarminToken(res.secret);
      const headers = { Authorization: `Bearer ${token}` };
      const { startDate, endDate } = computeDateRange(daysBack);
      let records: RawRecord[] = [];

      if (
        resourceType === "daily-summary" ||
        resourceType === "body-battery" ||
        resourceType === "vo2-max" ||
        resourceType === "hrv" ||
        resourceType === "weight"
      ) {
        const url = `${GARMIN_BASE_URL}/usersummary-service/v2/dailysummaries?startDate=${startDate}&endDate=${endDate}`;
        const list = listOf(await httpJson({ url, headers }));

        // Gọi đồng thời các endpoint bổ sung để bóc triệt để dữ liệu
        // Cân nặng & VO2 Max quét ít nhất 60 ngày để không bị mất khi người dùng không cân hoặc không chạy ngoài trời trong 7 ngày gần nhất
        const extDaysBack = Math.max(60, daysBack);
        const { startDate: extStartDate } = computeDateRange(extDaysBack);
        const [vo2Res, hrvRes, weightRes] = await Promise.allSettled([
          httpJson({
            url: `${GARMIN_BASE_URL}/metrics-service/metrics/maxmet/daily/${extStartDate}/${endDate}`,
            headers,
          }),
          httpJson({
            url: `${GARMIN_BASE_URL}/hrv-service/hrv/daily/${startDate}/${endDate}`,
            headers,
          }),
          httpJson({
            url: `${GARMIN_BASE_URL}/weight-service/weight/range/${extStartDate}/${endDate}`,
            headers,
          }),
        ]);

        // Map VO2 Max (mang giá trị gần nhất sang các ngày không có bài tập ngoài trời)
        const vo2Map = new Map<unknown, { vo2: number; precise?: number; sport?: unknown }>();
        let mostRecentVo2: { vo2: number; precise?: number; sport?: unknown } | null = null;
        if (vo2Res.status === "fulfilled" && vo2Res.value) {
          const vo2List = listOf(vo2Res.value);
          for (const item of vo2List) {
            const g = at(item, "generic") || at(item, "cycling");
            const gDate = at(g, "calendarDate");
            const gVo2 = at(g, "vo2MaxValue");
            if (gDate && gVo2) {
              const gPrecise = at(g, "vo2MaxPreciseValue");
              const obj = {
                vo2: Number(gVo2),
                precise: gPrecise !== undefined ? Number(gPrecise) : undefined,
                sport: at(g, "sport"),
              };
              vo2Map.set(gDate, obj);
              mostRecentVo2 = obj;
            }
          }
        }

        // Map HRV
        const hrvMap = new Map<unknown, unknown>();
        if (hrvRes.status === "fulfilled" && hrvRes.value) {
          const hrvSummaries = at(hrvRes.value, "hrvSummaries");
          const hrvList = asArr(Array.isArray(hrvSummaries) ? hrvSummaries : hrvRes.value);
          for (const item of hrvList) {
            const itemDate = at(item, "calendarDate");
            if (itemDate) {
              hrvMap.set(itemDate, item);
            }
          }
        }

        // Map Cân nặng (mang số cân gần nhất sang các ngày tiếp theo nếu chưa cân lại)
        const weightMap = new Map<unknown, unknown>();
        let mostRecentWeight: unknown = null;
        if (weightRes.status === "fulfilled" && weightRes.value) {
          const dailyWeights = at(weightRes.value, "dailyWeightSummaries");
          const wList = asArr(Array.isArray(dailyWeights) ? dailyWeights : weightRes.value);
          for (const item of wList) {
            const d = at(item, "summaryDate") || at(item, "calendarDate");
            if (d) {
              weightMap.set(d, item);
              mostRecentWeight = item;
            }
          }
        }

        // Gộp toàn bộ vào từng ngày trong list
        for (const row of list) {
          if (!isObj(row)) continue;
          const d = row.calendarDate;
          if (d) {
            const v = vo2Map.get(d) || mostRecentVo2;
            if (v) {
              row.vo2_max = v.vo2;
              row.vo2_max_precise = v.precise;
              row.vo2_max_sport = v.sport;
            }
            if (hrvMap.has(d)) {
              const h = hrvMap.get(d);
              row.hrv_last_night = at(h, "lastNightAvg");
              row.hrv_weekly_avg = at(h, "weeklyAvg");
              row.hrv_5min_high = at(h, "lastNight5MinHigh");
              row.hrv_status = at(h, "status");
              row.hrv_baseline_low = at(h, "baseline", "balancedLow");
              row.hrv_baseline_high = at(h, "baseline", "balancedUpper");
              row.hrv_feedback = at(h, "feedbackPhrase");
            }
            const w = weightMap.get(d) || mostRecentWeight;
            if (w) {
              const latest = at(w, "latestWeight") || {};
              const latestKg = at(latest, "weight");
              const minWeight = at(w, "minWeight");
              const latestBmi = at(latest, "bmi");
              row.weight_kg = latestKg ? round2(Number(latestKg) / 1000) : (minWeight ? round2(Number(minWeight) / 1000) : null);
              row.bmi = latestBmi ? round2(Number(latestBmi)) : null;
              row.body_fat = at(latest, "bodyFat");
              row.muscle_mass = at(latest, "muscleMass");
              row.bone_mass = at(latest, "boneMass");
              row.body_water = at(latest, "bodyWater");
            }
          }
        }

        records = list.map(mapGarminDaily);
        const day = latestDate(records);
        if (day) {
          records = attach(records, day, { bb_series: parseBodyBatteryReport(await trySeries(bodyBatteryReportUrl(day), headers)) });
        }
      } else if (resourceType === "activity-rings") {
        const url = `${GARMIN_BASE_URL}/usersummary-service/v2/dailysummaries?startDate=${startDate}&endDate=${endDate}`;
        const list = listOf(await httpJson({ url, headers }));
        const latest = list[list.length - 1] || {};

        const calActive = Number(at(latest, "calories", "burnedActive") ?? 0);
        const calGoal = 600;
        const calPct = Math.min(100, Math.round((calActive / calGoal) * 100));

        const intModerate = Number(at(latest, "intensityMinutes", "moderate") ?? 0);
        const intVigorous = Number(at(latest, "intensityMinutes", "vigorous") ?? 0);
        const intMin = intModerate + intVigorous * 2;
        const intGoal = 60;
        const intPct = Math.min(100, Math.round((intMin / intGoal) * 100));

        const stepsVal = Number(at(latest, "movement", "steps", "value") ?? 0);
        const stepsGoal = Number(at(latest, "movement", "steps", "goal") ?? 10000);
        const stepsPct = Math.min(100, Math.round((stepsVal / stepsGoal) * 100));

        records = [
          {
            title: vt("Vận động"),
            frontmatter: { label: vt("Vận động"), progress: calPct, value: calActive, goal: calGoal, unit: "kcal" },
            tags: ["garmin", "ring"],
            links: [],
          },
          {
            title: vt("Bài tập"),
            frontmatter: { label: vt("Bài tập"), progress: intPct, value: intMin, goal: intGoal, unit: vt("phút") },
            tags: ["garmin", "ring"],
            links: [],
          },
          {
            title: vt("Số bước"),
            frontmatter: { label: vt("Số bước"), progress: stepsPct, value: stepsVal, goal: stepsGoal, unit: vt("bước") },
            tags: ["garmin", "ring"],
            links: [],
          },
        ];
      } else if (resourceType === "sleep") {
        const url = `${GARMIN_BASE_URL}/sleep-service/sleep/dailySleepSummariesByDate?startDate=${startDate}&endDate=${endDate}`;
        records = listOf(await httpJson({ url, headers })).map(mapGarminSleep);
      } else if (resourceType === "body-battery-intraday") {
        records = parseBodyBatteryReport(await trySeries(bodyBatteryReportUrl(endDate), headers)).map((p) =>
          row(p.t, { date: endDate, time: p.t, body_battery: p.v }, "intraday"));
      } else if (resourceType === "activities") {
        const limit = Number(s.limit || 20);
        const url = `${GARMIN_BASE_URL}/activitylist-service/activities/search/activities?start=0&limit=${limit}`;
        records = listOf(await httpJson({ url, headers })).map(mapGarminActivity);
      }

      // Lưu cache
      dataCache.set(cacheKey, {
        data: records,
        expiresAt: Date.now() + ttlSec * 1000,
      });

      return records;
    },
    async describeResource(_app, source) {
      const s = source as GarminSource;
      return describeGarminResource(String(s.resourceType || "daily-summary"));
    },
  };
}

export const garminConnectionType: ConnectionType = {
  type: "garmin",
  label: "Garmin Connect",
  icon: "activity",
  configFields: [
    { key: "ttlSec", label: vt("TTL cache (giây)"), type: "number", default: 900 },
    { key: "daysBack", label: vt("Số ngày lấy dữ liệu (1-30)"), type: "number", default: 7 },
  ],
  secretFields: [{ key: "apiKey", label: "Personal API Key", type: "password" }],
  resourceFields: [
    {
      key: "resourceType",
      label: vt("Loại dữ liệu"),
      type: "select",
      options: ["daily-summary", "sleep", "body-battery", "activity-rings", "vo2-max", "hrv", "weight", "activities", "body-battery-intraday"],
      default: "daily-summary",
    },
  ],
  listResources: listGarminResources,
  makeAdapter: makeGarminAdapter,
};
