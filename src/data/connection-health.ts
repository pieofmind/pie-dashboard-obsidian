import { vt } from "../i18n";
/**
 * Lịch sử đồng bộ của kết nối remote → trạng thái + đường biểu đồ nhỏ trên thẻ kết nối. THUẦN, bất biến.
 * Mỗi lần tải một nguồn của kết nối ghi một mục { t: thời điểm, n: số bản ghi, ms: thời gian, ok }; giữ 20 lần mới nhất.
 */
export interface SyncEntry {
  t: number;
  n: number;
  ms: number;
  ok: boolean;
}
export type SyncHistory = Record<string, SyncEntry[]>;

export const MAX_SYNC_ENTRIES = 20;

const clip = (list: SyncEntry[]): SyncEntry[] => list.slice(-MAX_SYNC_ENTRIES);

export function appendSync(history: SyncHistory, connectionId: string, entry: SyncEntry): SyncHistory {
  return { ...history, [connectionId]: clip([...(history[connectionId] ?? []), entry]) };
}

export function dropConnection(history: SyncHistory, connectionId: string): SyncHistory {
  if (!(connectionId in history)) return history;
  const { [connectionId]: _gone, ...rest } = history;
  return rest;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Đọc file lịch sử: chịu file hỏng — bỏ mục sai, bỏ trường thừa, cắt còn 20. */
export function parseHistory(raw: unknown): SyncHistory {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: SyncHistory = {};
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const good: SyncEntry[] = [];
    for (const x of list) {
      const o = x as Partial<SyncEntry> | null;
      if (o && isNum(o.t) && isNum(o.n) && o.n >= 0 && isNum(o.ms) && typeof o.ok === "boolean") good.push({ t: o.t, n: o.n, ms: o.ms, ok: o.ok });
    }
    out[id] = clip(good);
  }
  return out;
}

export interface Health {
  status: "none" | "ok" | "error";
  lastAt?: number;
  /** Số bản ghi của lần đồng bộ ok gần nhất. */
  lastN?: number;
}

export function healthOf(entries: SyncEntry[] | undefined): Health {
  if (!entries?.length) return { status: "none" };
  const last = entries[entries.length - 1];
  const lastOk = [...entries].reverse().find((e) => e.ok);
  return { status: last.ok ? "ok" : "error", lastAt: last.t, ...(lastOk ? { lastN: lastOk.n } : {}) };
}

export function sparkValues(entries: SyncEntry[] | undefined): number[] {
  return clip((entries ?? []).filter((e) => e.ok)).map((e) => e.n);
}

/** Đường + vùng tô cho viewBox 100×30. Dưới 2 điểm: null (không vẽ đường giả). Đường phẳng nằm giữa. */
export function sparkPath(values: number[]): { line: string; area: string } | null {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pts = values.map((v, i) => {
    const x = Math.round((i * 100) / (values.length - 1) * 100) / 100;
    const y = hi === lo ? 15 : Math.round((27 - ((v - lo) / (hi - lo)) * 24) * 100) / 100;
    return `${x},${y}`;
  });
  const line = pts.join(" ");
  return { line, area: `0,30 ${line} 100,30` };
}

/** "vừa xong / 2 phút trước / 3 giờ trước / 2 ngày trước". Đồng hồ lệch (tương lai) coi là vừa xong. */
export function agoVi(now: number, t: number): string {
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return vt("vừa xong");
  if (s < 3600) return vt("{v0} phút trước", { v0: Math.floor(s / 60) });
  if (s < 86400) return vt("{v0} giờ trước", { v0: Math.floor(s / 3600) });
  return vt("{v0} ngày trước", { v0: Math.floor(s / 86400) });
}
