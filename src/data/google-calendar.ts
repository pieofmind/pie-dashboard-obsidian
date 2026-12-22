import type { ConnectionType, ConnResolver, ConnPersist, ResourceOption } from "./connection-types";
import type { DataSourceAdapter, GoogleCalendarSource, RawRecord } from "./source-types";
import { GOOGLE_CALENDAR_SCOPE, googleAccessFor, googleGetJson, parseBundle } from "./google-auth";
import { at } from "./json-read";
import { vt } from "../i18n";

/**
 * Connector Google Calendar (chỉ đọc). Sự kiện của MỘT lịch trong cửa sổ [hôm nay − daysBack, hôm nay + daysAhead]
 * thành bản ghi để widget lịch / lịch tuần / nhắc việc / collection calendar đọc theo `dateProp: date`.
 * Đăng nhập + kiểm scope + lỗi dễ hiểu ở `google-auth.ts`.
 */

const API = "https://www.googleapis.com/calendar/v3";
const SERVICE = "Google Calendar";
const PAGE_SIZE = 250;
const MAX_PAGES = 10;
/** Trần an toàn: cửa sổ quá rộng không làm treo Obsidian. */
const MAX_EVENTS = PAGE_SIZE * MAX_PAGES;

const p2 = (n: number) => String(n).padStart(2, "0");

/** ms → "YYYY-MM-DDTHH:mm:ssZ" (UTC, RFC3339 mà Calendar API đòi cho timeMin/timeMax). */
function rfc3339(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}Z`;
}

/** "YYYY-MM-DD" → ngày liền trước (phép toán lịch thuần, không phụ thuộc múi giờ máy). */
function prevDay(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}

interface CalEvent {
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

/**
 * Sự kiện → RawRecord. THUẦN. Ngày/giờ lấy THẲNG từ chuỗi Google trả (đã theo múi giờ của lịch) — không
 * qua Date nên không dính bẫy múi giờ. Sự kiện cả ngày: Google ghi `end` là ngày SAU ngày cuối → trừ 1.
 */
export function eventsToRaw(events: CalEvent[], calendarName: string): RawRecord[] {
  const out: RawRecord[] = [];
  for (const e of events) {
    if (e.status === "cancelled") continue;
    const allDay = !e.start?.dateTime && !!e.start?.date;
    const start = e.start?.dateTime ?? e.start?.date ?? "";
    const end = e.end?.dateTime ?? e.end?.date ?? "";
    out.push({
      title: e.summary?.trim() || vt("(không tên)"),
      frontmatter: {
        start,
        end: allDay ? prevDay(end) : end,
        date: start.slice(0, 10),
        time: allDay ? "" : start.slice(11, 16),
        endTime: allDay ? "" : end.slice(11, 16),
        allDay,
        location: e.location ?? "",
        description: e.description ?? "",
        link: e.htmlLink ?? "",
        calendar: calendarName,
        status: e.status ?? "",
      },
      extra: { remote: true, googlecalendar: true },
    });
  }
  return out;
}

/** URL liệt kê sự kiện: bung sự kiện lặp (singleEvents) + sắp theo giờ bắt đầu. */
export function eventsUrl(calendarId: string, q: { timeMin: string; timeMax: string; pageToken?: string }): string {
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: String(PAGE_SIZE),
    timeMin: q.timeMin,
    timeMax: q.timeMax,
  });
  if (q.pageToken) params.set("pageToken", q.pageToken);
  return `${API}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;
}

const days = (v: unknown, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export function makeGoogleCalendarAdapter(
  resolve: ConnResolver,
  persist?: ConnPersist,
  deps: { now?: () => number } = {}
): DataSourceAdapter {
  const persistFn: ConnPersist = persist ?? (async () => {});
  return {
    kind: "googlecalendar",
    label: SERVICE,
    isAvailable() {
      return true;
    },
    async query(_app, source) {
      const s = source as GoogleCalendarSource;
      if (!s.calendarId) throw new Error(vt("{SERVICE}: chưa cấu hình — chọn lịch trong widget", { SERVICE }));
      const config = resolve(s.connectionId)?.config ?? {};
      const now = deps.now ? deps.now() : Date.now();
      const timeMin = rfc3339(now - days(config.daysBack, 30) * 86_400_000);
      const timeMax = rfc3339(now + days(config.daysAhead, 90) * 86_400_000);
      const access = await googleAccessFor(SERVICE, GOOGLE_CALENDAR_SCOPE, s.connectionId, resolve, persistFn, deps);

      const out: RawRecord[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const body = await googleGetJson(SERVICE, eventsUrl(s.calendarId, { timeMin, timeMax, pageToken }), access);
        const summary = at(body, "summary");
        const name = typeof summary === "string" && summary ? summary : s.calendarId;
        const items = at(body, "items");
        out.push(...eventsToRaw((Array.isArray(items) ? items : []) as CalEvent[], name));
        const nextPageToken = at(body, "nextPageToken");
        pageToken = typeof nextPageToken === "string" && nextPageToken ? nextPageToken : undefined;
        if (!pageToken || out.length >= MAX_EVENTS) break;
      }
      return out.slice(0, MAX_EVENTS);
    },
    async describeResource(): Promise<null> {
      return null;
    },
  };
}

/**
 * Liệt kê lịch của tài khoản → dropdown chọn lịch. listResources chỉ nhận secret (không có persist) nên đọc
 * access token TRỰC TIẾP từ bó; token hết hạn / thiếu quyền / lỗi → [] (wizard fallback ô nhập tay).
 */
export async function listGoogleCalendars(ctx: { config: Record<string, unknown>; secret?: string }): Promise<ResourceOption[]> {
  const access = parseBundle(ctx.secret)?.access ?? "";
  if (!access) return [];
  let body: unknown;
  try {
    body = await googleGetJson(SERVICE, `${API}/users/me/calendarList?minAccessRole=reader&maxResults=250`, access);
  } catch {
    return [];
  }
  const bodyItems = at(body, "items");
  const items = (Array.isArray(bodyItems) ? bodyItems : []) as Array<{ id?: string; summary?: string }>;
  const out: ResourceOption[] = [];
  for (const c of items) {
    if (!c.id) continue;
    out.push({ label: c.summary || c.id, values: { calendarId: c.id } });
  }
  return out;
}

export const googleCalendarConnectionType: ConnectionType = {
  type: "googlecalendar",
  label: SERVICE,
  icon: "calendar",
  accountType: "google",
  configFields: [],
  secretFields: [],
  resourceFields: [{ key: "calendarId", label: vt("Lịch"), type: "text", placeholder: "primary" }],
  listResources: listGoogleCalendars,
  makeAdapter: makeGoogleCalendarAdapter,
};
