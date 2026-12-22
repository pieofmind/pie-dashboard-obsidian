// #66 — Link giữ trạng thái: `obsidian://pie-dashboard?d=<id Dashboard>&s=<Trạng thái tạm>`. THUẦN (không DOM/Obsidian).
// `s` = JSON (khoá ngắn) → UTF-8 → base64url, nên giá trị chứa & = # hay dấu tiếng Việt không làm hỏng link.
// Link đến từ ngoài là dữ liệu KHÔNG tin cậy: chỉ đọc kiểu nguyên thuỷ, giới hạn độ dài/số mục, bỏ khoá lạ,
// không bao giờ chạy gì từ link. Mục sai bị bỏ và được đếm để báo người dùng.
import type { CompareSetting } from "./compare-period";
import { COMPARE_MODES, COMPARE_PERIODS } from "./compare-period";
import { ownEntity } from "./cross-filter-scope";
import type { AppliedEntry, FilterSession } from "./filter-session";
import type { FilterClause } from "./source-types";
import type { ParamValues } from "./expr";
import { dashboardParams, PARAM_MAX_NAME, PARAM_MAX_TEXT, validateParamValue } from "./parameters";
import type { CollectionDef, DashboardDef } from "../types";
import { effectiveFields, hasDeclaredFields } from "./effective-schema";
import { vt } from "../i18n";

/** Action đăng ký với registerObsidianProtocolHandler — `obsidian://pie-dashboard`. */
export const STATE_LINK_ACTION = "pie-dashboard";

/** Thông báo khi link trỏ tới Dashboard không còn. */
export const LINK_MISSING_DASHBOARD = vt("Không mở được link: Dashboard trong link không còn (đã xoá hoặc link cũ).");

const MAX_STATE_CHARS = 8000;
const MAX_ENTRIES = 50;
const MAX_ID = 200;
const MAX_TEXT = 500;
const MAX_LIST = 100;
const MAX_PARAMS = 20;
const OPS: ReadonlySet<string> = new Set<FilterClause["op"]>(["eq", "neq", "contains", "exists", "gt", "lt", "gte", "lte", "before", "after", "in", "nin"]);

/** Trạng thái tạm mà link mang: Dashboard + mọi clause trong phiên lọc (Cross-filter, Bộ lọc gồm Phạm vi ngày) + So sánh + Parameter (#62). */
export interface LinkState {
  dashboardId: string;
  entries: AppliedEntry[];
  compare?: CompareSetting;
  params?: ParamValues;
}

/** Kết quả đọc link: `broken` = có phần trạng thái nhưng không đọc được; `dropped` = số mục sai kiểu đã bỏ. */
export type ParsedLink = { ok: true; state: LinkState; broken: boolean; dropped: number } | { ok: false; error: string };

/** Chụp Trạng thái tạm hiện tại thành dữ liệu cho link. */
export function captureLinkState(dashboardId: string, entries: AppliedEntry[], compare: CompareSetting | undefined, params?: ParamValues): LinkState {
  return { dashboardId, entries, ...(compare ? { compare } : {}), ...(params && Object.keys(params).length ? { params } : {}) };
}

const toB64Url = (text: string): string => {
  let bin = "";
  new TextEncoder().encode(text).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64Url = (s: string): string => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** Dựng link `obsidian://pie-dashboard?d=…&s=…` (không bộ lọc, không So sánh → chỉ có `d`). */
export function stateLinkUrl(state: LinkState): string {
  const e = state.entries.map(({ kind, owner, clause }) => ({
    k: kind === "cross" ? "x" : "g",
    ...(owner ? { w: owner } : {}),
    p: clause.property,
    o: clause.op,
    ...(clause.value !== undefined ? { v: clause.value } : {}),
    ...(clause.range ? { r: 1 } : {}),
  }));
  const c = state.compare ? { m: state.compare.mode, p: state.compare.period } : undefined;
  const pm = state.params && Object.keys(state.params).length ? state.params : undefined;
  const d = `obsidian://${STATE_LINK_ACTION}?d=${encodeURIComponent(state.dashboardId)}`;
  return e.length || c || pm ? `${d}&s=${toB64Url(JSON.stringify({ v: 1, e, ...(c ? { c } : {}), ...(pm ? { pm } : {}) }))}` : d;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const text = (x: unknown, max: number): string | undefined => (typeof x === "string" && x.length > 0 && x.length <= max ? x : undefined);
const scalar = (x: unknown): boolean => (typeof x === "string" && x.length <= MAX_TEXT) || (typeof x === "number" && Number.isFinite(x)) || typeof x === "boolean";
const value = (x: unknown): { ok: boolean; v?: unknown } =>
  x === undefined ? { ok: true } : scalar(x) ? { ok: true, v: x } : Array.isArray(x) && x.length <= MAX_LIST && x.every(scalar) ? { ok: true, v: [...(x as unknown[])] } : { ok: false };

/** Một mục thô → AppliedEntry sạch (chỉ khoá đã biết), hoặc undefined khi sai kiểu. */
function readEntry(raw: unknown): AppliedEntry | undefined {
  if (!isRecord(raw)) return undefined;
  const kind = raw.k === "x" ? "cross" : raw.k === "g" ? "control" : undefined;
  const owner = raw.w === undefined ? undefined : text(raw.w, MAX_ID);
  const property = text(raw.p, MAX_ID);
  const op = typeof raw.o === "string" && OPS.has(raw.o) ? (raw.o as FilterClause["op"]) : undefined;
  const v = value(raw.v);
  if (!kind || !property || !op || !v.ok || (raw.w !== undefined && !owner) || (kind === "control" && !owner)) return undefined;
  const clause: FilterClause = { property, op, ...(v.v !== undefined ? { value: v.v } : {}), ...(raw.r === 1 ? { range: true as const } : {}) };
  return { clause, kind, owner };
}

function readCompare(raw: unknown): CompareSetting | undefined {
  if (!isRecord(raw)) return undefined;
  const mode = COMPARE_MODES.find((m) => m === raw.m);
  const period = COMPARE_PERIODS.find((p) => p === raw.p);
  return mode && period ? { mode, period } : undefined;
}

/** #62 — giá trị Parameter thô: chỉ số hữu hạn / chữ trong giới hạn, tên trong giới hạn. Khớp với khai báo Dashboard ở resolveLinkState. */
function readParams(raw: unknown): { params?: ParamValues; dropped: number } {
  if (!isRecord(raw)) return { dropped: 0 };
  const all = Object.entries(raw);
  const ok = all.slice(0, MAX_PARAMS).filter(([k, v]) => k.length > 0 && k.length <= PARAM_MAX_NAME && ((typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= PARAM_MAX_TEXT)));
  return { ...(ok.length ? { params: Object.fromEntries(ok) as ParamValues } : {}), dropped: all.length - ok.length };
}

/** Đọc tham số Obsidian đưa cho handler (đã giải mã URL). Thiếu/sai `d` → lỗi; `s` hỏng → mở Dashboard không bộ lọc. */
export function parseStateLink(params: Record<string, unknown>): ParsedLink {
  const dashboardId = text(params.d, MAX_ID);
  if (!dashboardId) return { ok: false, error: vt("Link trạng thái không hợp lệ: thiếu hoặc sai Dashboard.") };
  const empty = (broken: boolean): ParsedLink => ({ ok: true, state: { dashboardId, entries: [] }, broken, dropped: 0 });
  if (params.s === undefined || params.s === "") return empty(false);
  if (typeof params.s !== "string" || params.s.length > MAX_STATE_CHARS || !/^[A-Za-z0-9_-]+$/.test(params.s)) return empty(true);
  let root: unknown;
  try {
    root = JSON.parse(fromB64Url(params.s));
  } catch {
    return empty(true);
  }
  if (!isRecord(root) || !Array.isArray(root.e)) return empty(true);
  const read = root.e.slice(0, MAX_ENTRIES).map(readEntry);
  const entries = read.filter((e): e is AppliedEntry => !!e);
  const compare = readCompare(root.c);
  const pm = readParams(root.pm);
  return { ok: true, state: { dashboardId, entries, ...(compare ? { compare } : {}), ...(pm.params ? { params: pm.params } : {}) }, broken: false, dropped: root.e.length - entries.length + pm.dropped };
}

/** Kết quả đối chiếu link với Dashboard thật. `message` chỉ có khi phải bỏ bớt bộ lọc. */
export type ResolvedLink = { ok: true; entries: AppliedEntry[]; compare?: CompareSetting; params?: ParamValues; dropped: number; message?: string } | { ok: false; error: string };

/** Field mà Entity này biết (Field + Trường tính toán); undefined = Entity không có ngữ nghĩa khai sẵn → không đoán. */
const knownFields = (c: CollectionDef | undefined): Set<string> | undefined =>
  c && hasDeclaredFields(c) ? new Set([...effectiveFields(undefined, c).map((f) => f.key), ...(c.schema?.calculated ?? []).map((f) => f.key)]) : undefined;

/**
 * Đối chiếu trạng thái trong link với Dashboard đang có: Dashboard không còn → lỗi rõ; bỏ bộ lọc của
 * Widget đã xoá hoặc trên Field Entity không còn. `parsedDropped` = số mục đã bỏ lúc giải mã, gộp vào thông báo.
 */
export function resolveLinkState(
  state: LinkState,
  dash: DashboardDef | undefined,
  getCollection: (id: string) => CollectionDef | undefined,
  parsedDropped = 0
): ResolvedLink {
  if (!dash) return { ok: false, error: LINK_MISSING_DASHBOARD };
  const entityOf = (id: string | undefined): string | undefined => {
    const c = dash.widgets.find((w) => w.id === id)?.config?.collectionId;
    return typeof c === "string" && c ? c : undefined;
  };
  const keep = (e: AppliedEntry): boolean => {
    if (e.owner !== undefined && !dash.widgets.some((w) => w.id === e.owner)) return false;
    const own = ownEntity(e, entityOf);
    const fields = own.entity ? knownFields(getCollection(own.entity)) : undefined;
    return !fields || fields.has(own.clause.property);
  };
  const entries = state.entries.filter(keep);
  // #62 — Parameter phải còn trên Dashboard và giá trị đúng kiểu/khoảng/danh sách của khai báo hiện tại.
  const defs = dashboardParams(dash.widgets);
  const linked = Object.entries(state.params ?? {});
  const params = linked.flatMap(([k, v]) => {
    const def = defs.get(k);
    const ok = def ? validateParamValue(def, v) : undefined;
    return ok === undefined ? [] : [[k, ok] as const];
  });
  const dropped = parsedDropped + state.entries.length - entries.length + linked.length - params.length;
  return {
    ok: true,
    entries,
    ...(state.compare ? { compare: state.compare } : {}),
    ...(params.length ? { params: Object.fromEntries(params) } : {}),
    dropped,
    ...(dropped ? { message: vt("Đã bỏ {dropped} bộ lọc / Parameter trong link vì Widget, Field hoặc Parameter không còn (hoặc giá trị không hợp lệ) trên Dashboard \"{name}\".", { dropped, name: dash.name }) } : {}),
  };
}

/**
 * Thay hẳn phiên lọc bằng trạng thái trong link. Control trên Dashboard không có trong link được đánh dấu
 * "đã áp" để không tự áp lựa chọn đã lưu đè lên trạng thái người gửi đang xem.
 */
export function restoreLinkState(session: FilterSession, entries: AppliedEntry[], widgetIds: string[]): void {
  session.reset();
  const groups = new Map<string, FilterClause[]>();
  for (const e of entries) {
    if (e.kind === "cross") session.toggleCross(e.clause, e.owner);
    else if (e.owner) groups.set(e.owner, [...(groups.get(e.owner) ?? []), e.clause]);
  }
  for (const id of widgetIds) if (!groups.has(id)) session.setGroup(id, []);
  for (const [id, cs] of groups) session.setGroup(id, cs);
}
