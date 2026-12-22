import { setIcon } from "obsidian";
import type { Connection } from "./types";
import type { ApiJsonDateFormat, ApiJsonSource, CollectionItem, DataSourceDef } from "./data/source-types";
import { selectInput, textInput } from "./config-field-kit";
import {
  ApiJsonError,
  formatDateParam,
  listApiJsonArrays,
  probeApiJson,
  rowsPathError,
  type ApiJsonConfig,
  type RowArray,
  type RowsHost,
} from "./data/apijson";
import { REMOTE_FETCH_TIMEOUT_MS } from "./data/remote-http";
import type { PropType } from "./data/field-types";
import { resolveEntitySchema } from "./data/entity-schema";
import { formatEn } from "./data/format-number";
import { toLocalYmd } from "./data/local-date";
import { str } from "./data/json-read";
import { vt } from "./i18n";

/**
 * #79 — bước 2 (Cấu hình) và bước 3 (Xem trước) của hộp "Kết nối nguồn dữ liệu" cho nguồn API JSON (màn 20 prototype).
 * Bước 2 gọi thử Đường dẫn một lần rồi liệt kê mọi mảng đối tượng tìm được, như "Chọn bảng" của NocoDB.
 */

/** Mảng dòng + kết quả dò mảng (chung API JSON và Tệp JSON). `probe.key` đổi thì dò lại; vẽ lại cùng key không dò lại. */
export interface RowsDraft {
  rowsPath: string;
  probe?: { key: string; arrays?: RowArray[]; error?: string; pending?: Promise<void> };
}

/** Bản nháp bước 2 của nguồn API JSON. `probe` giữ kết quả gọi thử theo Đường dẫn. */
export interface ApiJsonDraft extends RowsDraft {
  path: string;
  dateOn: boolean;
  dateFrom: string;
  dateTo: string;
  dateFormat: ApiJsonDateFormat;
}

export function newApiJsonDraft(): ApiJsonDraft {
  return { path: "", rowsPath: "", dateOn: false, dateFrom: "date_from", dateTo: "date_to", dateFormat: "YYYY-MM-DD" };
}

/** Bản nháp → nguồn lưu trong Entity. Tham số ngày Không → không có `dateParams` (lọc trên máy). */
export function apiJsonSource(connectionId: string, d: ApiJsonDraft): ApiJsonSource {
  return {
    kind: "apijson",
    connectionId,
    path: d.path.trim(),
    rowsPath: d.rowsPath.trim(),
    ...(d.dateOn ? { dateParams: { from: d.dateFrom.trim() || "date_from", to: d.dateTo.trim() || "date_to", format: d.dateFormat } } : {}),
  };
}

/** Khoảng ngày gọi thử khi bật Tham số ngày: đầu tháng này → hôm nay. */
function monthToDate(now: Date): { from: string; to: string } {
  const to = toLocalYmd(now);
  return { from: `${to.slice(0, 8)}01`, to };
}

/** "Ví dụ lần gọi: /webhook/x?date_from=…&date_to=…" theo tên tham số và định dạng đang chọn. */
export function exampleCall(d: ApiJsonDraft, now: Date): string {
  const r = monthToDate(now);
  const path = d.path.trim() || "/";
  const q = `${d.dateFrom.trim() || "date_from"}=${formatDateParam(r.from, d.dateFormat, "from")}&${d.dateTo.trim() || "date_to"}=${formatDateParam(r.to, d.dateFormat, "to")}`;
  return vt("Ví dụ lần gọi: {path}{v1}{q}", { path, v1: path.includes("?") ? "&" : "?", q });
}

/** Lỗi Mảng dòng (đã dò mà mảng không có) — undefined khi chưa biết hoặc đúng. */
function rowsPathMessage(d: RowsDraft, host: RowsHost): string | undefined {
  const arrays = d.probe?.arrays;
  const p = d.rowsPath.trim();
  if (!arrays || !p || arrays.some((a) => a.path === p)) return undefined;
  return rowsPathError(p, arrays, host).detail;
}

/** Xem trước bị chặn: chưa có Mảng dòng, hoặc dò rồi mà mảng đó không có. */
export function rowsBlocked(d: RowsDraft): boolean {
  return !d.rowsPath.trim() || rowsPathMessage(d, "phản hồi") /* i18n-ignore: khoá RowsHost */ !== undefined;
}
export const apiJsonBlocked = (d: ApiJsonDraft): boolean => rowsBlocked(d);

const DATE_FORMATS: Array<{ value: ApiJsonDateFormat; label: string }> = [
  { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
  { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
  { value: "unix", label: vt("Unix giây") },
];

/** Lần gọi của wizard không treo: quá giờ chờ thì báo "Không kết nối được". */
function withTimeout<T>(p: Promise<T>, config: ApiJsonConfig): Promise<T> {
  let timer: number | undefined;
  const host = (() => {
    try {
      return new URL(String(config.baseUrl)).hostname;
    } catch {
      return vt("Nguồn");
    }
  })();
  const t = new Promise<never>((_, reject) => {
    timer = window.setTimeout(
      () => reject(new ApiJsonError(vt("Không kết nối được"), vt("{host} không phản hồi sau {v1} giây. Kiểm mạng hoặc URL gốc.", { host, v1: Math.round(REMOTE_FETCH_TIMEOUT_MS / 1000) }))),
      REMOTE_FETCH_TIMEOUT_MS
    );
  });
  return Promise.race([p, t]).finally(() => window.clearTimeout(timer));
}

export const errText = (e: unknown): { title: string; detail: string } =>
  e instanceof ApiJsonError ? { title: e.title, detail: e.detail } : { title: vt("Không đọc được nguồn"), detail: e instanceof Error ? e.message : String(e) };

export interface ApiJsonStep2Ctx {
  conns: Connection[];
  connectionId: string;
  /** config + token của kết nối (CollectionService.resolveConnection). */
  resolve(connectionId: string): { config: Record<string, unknown>; secret?: string } | undefined;
  onConn(connectionId: string): void;
  draft: ApiJsonDraft;
  /** Bật/tắt nút "Xem trước →". */
  setBlocked(blocked: boolean): void;
  /** Mảng dòng đổi (wizard cập nhật tên nguồn gợi ý). */
  onChange(): void;
  /** Vẽ lại cả bước (đổi Đường dẫn / Tham số ngày). */
  rerender(): void;
}

function field(body: HTMLElement, label: string): HTMLElement {
  const wrap = body.createDiv("pd-sw-field");
  wrap.createEl("label", { text: label });
  return wrap;
}
const hint = (wrap: HTMLElement, text: string): HTMLElement => wrap.createDiv({ cls: "pd-sw-hint", text });

export interface RowsPickerCtx {
  draft: RowsDraft;
  /** Đổi key (Đường dẫn, file…) → dò lại. */
  key: string;
  list(): Promise<RowArray[]>;
  host: RowsHost;
  /** Chữ trong ô khi đang dò, gợi ý dưới ô, mở đầu câu lỗi khi dò hỏng. */
  pending: string;
  hint: string;
  failPrefix: string;
  setBlocked(blocked: boolean): void;
  onChange(): void;
}

/** "Chọn mảng dòng" (dò một lần, liệt kê kiểu "Chọn bảng") + ô "Mảng dòng" nhập tay, lỗi ngay dưới ô. */
export function renderRowsPicker(body: HTMLElement, ctx: RowsPickerCtx): void {
  const d = ctx.draft;
  const pickWrap = field(body, vt("Chọn mảng dòng"));
  const sel = selectInput(pickWrap, { options: [ctx.pending], value: ctx.pending });
  sel.disabled = true;
  const pickHint = hint(pickWrap, ctx.hint);

  const rowsWrap = field(body, vt("Mảng dòng"));
  const rowsIn = textInput(rowsWrap, { value: d.rowsPath, placeholder: "data.items" });
  const rowsSlot = rowsWrap.createDiv();
  const sync = (): void => {
    rowsSlot.empty();
    const msg = rowsPathMessage(d, ctx.host);
    if (msg) rowsSlot.createDiv({ cls: "pd-sw-hint is-err", text: msg });
    ctx.setBlocked(rowsBlocked(d));
  };
  rowsIn.addEventListener("input", () => {
    d.rowsPath = rowsIn.value;
    if (sel.isConnected && !sel.disabled) sel.value = d.probe?.arrays?.some((a) => a.path === d.rowsPath.trim()) ? d.rowsPath.trim() : "";
    sync();
    ctx.onChange();
  });

  const fillPicker = (): void => {
    const p = d.probe;
    if (!sel.isConnected || !p || p.pending) return;
    sel.empty();
    if (p.error) {
      sel.createEl("option", { value: "", text: vt("— Không có danh sách —") });
      pickHint.setText(vt("{failPrefix} {error} Vẫn nhập tay Mảng dòng được.", { failPrefix: ctx.failPrefix, error: p.error }));
      pickHint.addClass("is-err");
    } else {
      sel.createEl("option", { value: "", text: vt("— Chọn mảng dòng —") });
      for (const a of p.arrays ?? []) {
        sel.createEl("option", { value: a.path, text: vt("{v0} · {v1} dòng · {v2} cột", { v0: a.path || vt("(cả {host})", { host: ctx.host === "file" ? vt("file") : vt("phản hồi") }), v1: formatEn(a.rows), v2: formatEn(a.cols) }) });
      }
      sel.disabled = false;
      sel.value = p.arrays?.some((a) => a.path === d.rowsPath.trim()) ? d.rowsPath.trim() : "";
    }
    sync();
  };
  sel.addEventListener("change", () => {
    d.rowsPath = sel.value;
    rowsIn.value = sel.value;
    sync();
    ctx.onChange();
  });

  if (d.probe?.key !== ctx.key) {
    const probe: NonNullable<RowsDraft["probe"]> = { key: ctx.key };
    probe.pending = ctx
      .list()
      .then(
        (arrays) => {
          probe.arrays = arrays;
        },
        (e) => {
          const t = errText(e);
          probe.error = `${t.title}: ${t.detail}`;
        }
      )
      .finally(() => {
        probe.pending = undefined;
        if (d.probe === probe) fillPicker();
      });
    d.probe = probe;
  }
  fillPicker();
  sync();
}

/** Bước 2: Kết nối · Đường dẫn · Chọn mảng dòng · Mảng dòng · Tham số ngày (+ 3 ô ngày khi Có). */
export function renderApiJsonStep2(body: HTMLElement, ctx: ApiJsonStep2Ctx): void {
  const d = ctx.draft;
  if (!ctx.conns.length) {
    body.createDiv({ cls: "pd-sw-hint", text: vt("Chưa có kết nối API JSON. Vào Settings › Pie Dashboard thêm trước.") });
    ctx.setBlocked(true);
    return;
  }
  const connWrap = field(body, vt("Kết nối"));
  selectInput(connWrap, {
    options: ctx.conns.map((c) => ({ value: c.id, label: c.label })),
    value: ctx.connectionId,
    onChange: (v) => ctx.onConn(v),
  });

  const pathWrap = field(body, vt("Đường dẫn"));
  const pathIn = textInput(pathWrap, { value: d.path, placeholder: "/reports/daily", onInput: (v) => (d.path = v) });
  pathIn.addEventListener("change", () => ctx.rerender()); // gõ xong (rời ô / Enter) → gọi thử Đường dẫn mới
  hint(pathWrap, vt("Ghép sau URL gốc của kết nối."));

  const resolved = ctx.resolve(ctx.connectionId);
  const config = (resolved?.config ?? {}) as ApiJsonConfig;
  const range = d.dateOn ? monthToDate(new Date()) : undefined;
  renderRowsPicker(body, {
    draft: d,
    key: JSON.stringify([ctx.connectionId, d.path.trim(), d.dateOn ? [d.dateFrom, d.dateTo, d.dateFormat] : null]),
    list: () => withTimeout(listApiJsonArrays(config, resolved?.secret, { path: d.path, ...(range ? { dateParams: apiJsonSource("", d).dateParams, range } : {}) }), config),
    host: "phản hồi", // i18n-ignore: khoá RowsHost
    pending: vt("Đang gọi thử…"),
    hint: vt("Plugin gọi thử Đường dẫn một lần rồi liệt kê các mảng tìm được."),
    failPrefix: vt("Không gọi thử được."),
    setBlocked: (b) => ctx.setBlocked(b),
    onChange: () => ctx.onChange(),
  });

  const dateWrap = field(body, vt("Tham số ngày"));
  const seg = dateWrap.createDiv("pd-sw-seg");
  const yes = seg.createEl("button", { cls: `pd-sw-seg-btn${d.dateOn ? " on" : ""}`, text: vt("Có") });
  const no = seg.createEl("button", { cls: `pd-sw-seg-btn${d.dateOn ? "" : " on"}`, text: vt("Không") });
  const setDate = (on: boolean) => () => {
    if (d.dateOn === on) return;
    d.dateOn = on;
    ctx.rerender();
  };
  yes.addEventListener("click", setDate(true));
  no.addEventListener("click", setDate(false));
  hint(
    dateWrap,
    d.dateOn
      ? vt("Gửi khoảng ngày theo bộ lọc ngày của Dashboard. Đổi bộ lọc ngày thì gọi lại API (kiểu Marketing).")
      : vt("Lấy cả bảng đã gộp về một lần, lọc và cộng trên máy (kiểu Sale). Hợp với bảng vài nghìn dòng.")
  );
  if (!d.dateOn) return;

  textInput(field(body, vt("Tham số từ ngày")), { value: d.dateFrom, onInput: (v) => ((d.dateFrom = v), refreshExample()) });
  textInput(field(body, vt("Tham số đến ngày")), { value: d.dateTo, onInput: (v) => ((d.dateTo = v), refreshExample()) });
  const fmtWrap = field(body, vt("Định dạng ngày"));
  selectInput(fmtWrap, {
    options: DATE_FORMATS,
    value: d.dateFormat,
    onChange: (v) => ((d.dateFormat = v as ApiJsonDateFormat), refreshExample()),
  });
  const ex = hint(fmtWrap, exampleCall(d, new Date()));
  const refreshExample = (): void => ex.setText(exampleCall(d, new Date()));
  pathIn.addEventListener("input", refreshExample);
}

const TYPE_LABEL: Record<PropType, string> = { date: vt("Ngày"), number: vt("Số"), text: vt("Chữ"), boolean: vt("Đúng/sai"), unknown: vt("Chưa rõ") };

/** Ô xem trước: số in kiểu en, còn lại chuỗi gọn. */
function cell(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return formatEn(v);
  const s = typeof v === "object" ? JSON.stringify(v) : str(v);
  return s.length > 40 ? s.slice(0, 39) + "…" : s;
}

export interface ApiJsonStep3Ctx {
  config: Record<string, unknown>;
  token?: string;
  source: ApiJsonSource;
  /** Bật/tắt nút "Dùng nguồn này ✓". */
  setBlocked(blocked: boolean): void;
}

/** Bước 3: gọi nguồn thật → schema suy ra + 5 dòng đầu + số dòng/cột/KB/ms; lỗi thì khối lỗi theo màn 20. */
export async function renderApiJsonStep3(body: HTMLElement, ctx: ApiJsonStep3Ctx): Promise<void> {
  const config = ctx.config as ApiJsonConfig;
  const s = ctx.source;
  const ok = await renderRowsPreview(body, {
    load: () => withTimeout(probeApiJson(config, ctx.token, s.dateParams ? { ...s, range: monthToDate(new Date()) } : s), config),
    source: s,
    setBlocked: (b) => ctx.setBlocked(b),
  });
  if (!ok) return;
  const note = body.createDiv("pd-sw-hint pd-aj-disk");
  setIcon(note.createSpan("pd-aj-disk-ic"), "clock");
  note.createSpan({ text: vt("Lưu bản này xuống đĩa. Lần sau mở Dashboard hiện ngay, làm mới ngầm; mất mạng vẫn dùng bản đã lưu.") });
}

export interface RowsPreviewCtx {
  load(): Promise<{ rows: Record<string, unknown>[]; bytes: number; ms: number }>;
  source: DataSourceDef;
  setBlocked(blocked: boolean): void;
}

/** Xem trước chung (API JSON, Tệp JSON): đọc nguồn → đếm + schema suy ra + 5 dòng đầu, lỗi thì khối lỗi. Trả true khi đọc được. */
export async function renderRowsPreview(body: HTMLElement, ctx: RowsPreviewCtx): Promise<boolean> {
  const head = body.createDiv("pd-sw-pvhead");
  head.createEl("b", { text: "Live preview" });
  const cnt = head.createSpan("pd-sw-cnt");
  const area = body.createDiv("pd-sw-pvarea");
  area.createDiv({ cls: "pd-sw-loading", text: vt("Đang tải xem trước…") });
  ctx.setBlocked(true);
  const s = ctx.source;
  let res: Awaited<ReturnType<RowsPreviewCtx["load"]>>;
  try {
    res = await ctx.load();
  } catch (e) {
    if (!area.isConnected) return false;
    const t = errText(e);
    cnt.setText(vt("Lỗi"));
    cnt.addClass("is-err");
    area.empty();
    const st = area.createDiv("pd-sw-state err");
    setIcon(st.createSpan(), "alert-triangle");
    st.createEl("b", { text: t.title });
    st.createSpan({ text: t.detail });
    return false;
  }
  if (!area.isConnected) return false;
  const cols = [...new Set(res.rows.flatMap((r) => Object.keys(r)))];
  cnt.setText(vt("{v0} dòng · {v1} cột · {v2} KB · {v3} ms", { v0: formatEn(res.rows.length), v1: formatEn(cols.length), v2: formatEn(Math.round(res.bytes / 1024)), v3: formatEn(res.ms) }));
  area.empty();
  const sample = res.rows.slice(0, 200).map((properties) => ({ properties }) as CollectionItem);
  const types = Object.fromEntries(resolveEntitySchema(undefined, null, sample, s).fields.map((f) => [f.key, f.type])) as Record<string, PropType>;
  const schema = area.createDiv("pd-aj-schema");
  const sh = schema.createDiv("pd-sw-hint pd-aj-schema-h");
  sh.createEl("b", { text: vt("Schema suy ra từ dữ liệu") });
  sh.appendText(vt(" · sửa Vai trò, Kiểu sau ở Sửa schema"));
  const st = schema.createEl("table", { cls: "pd-sw-tbl" });
  const sr = st.createEl("tr");
  ["Field", vt("Kiểu"), vt("Mẫu")].forEach((h) => sr.createEl("th", { text: h }));
  for (const c of cols) {
    const tr = st.createEl("tr");
    tr.createEl("td").createEl("code", { text: c });
    tr.createEl("td", { text: TYPE_LABEL[types[c] ?? "unknown"] });
    const sample = res.rows.find((r) => r[c] !== undefined && r[c] !== null && r[c] !== "")?.[c];
    tr.createEl("td", { text: cell(sample) });
  }
  const shown = cols.slice(0, 5);
  const rt = area.createEl("table", { cls: "pd-sw-tbl" });
  const rh = rt.createEl("tr");
  shown.forEach((c) => rh.createEl("th", { text: c }));
  for (const r of res.rows.slice(0, 5)) {
    const tr = rt.createEl("tr");
    shown.forEach((c) => tr.createEl("td", { text: cell(r[c]) }));
  }
  ctx.setBlocked(false);
  return true;
}
