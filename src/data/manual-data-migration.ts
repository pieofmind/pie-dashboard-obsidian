// #40 (spec #30, ADR-0012) — dữ liệu gõ tay trong cấu hình widget → bảng markdown trong vault, widget Bind qua
// Entity (Source "mdtable"). Link, ảnh, tiêu đề, màu (trình bày) ở lại widget.
//
// Không phải MIGRATIONS[n] của store: bước này ghi file vào vault nên chạy SAU khi nạp (main.ts), theo luật:
// - sao lưu dashboard trước khi ghi; sao lưu lỗi = không ghi gì;
// - không ghi đè file có sẵn (trùng tên khác nội dung → chọn tên khác; file y hệt của CHÍNH widget này → dùng lại,
//   chống crash giữa chừng; dòng nguồn gốc mang id widget nên hai widget không dùng chung bảng);
// - widget chỉ đổi cấu hình khi bảng của nó đã thành file, và chỉ khi cấu hình chưa bị sửa trong lúc chạy —
//   chính hình cấu hình là cờ "đã chuyển", nên chạy lại không tạo gì (không bump DATA_VERSION, như ADR-0008).
import type { CollectionDef, DashboardDef } from "../types";
import type { CollectionItem, DataSourceDef } from "./source-types";
import { canonicalStringify, entityIdOf } from "./entity-identity";
import { vt } from "../i18n";

type Config = Record<string, unknown>;
/** raw = widget hiển thị đọc ô thô (không chuẩn hoá ngày/số) để trông y như trước. */
interface Table { name: string; headers: string[]; rows: unknown[][]; config: Config; raw: boolean }

export interface ManualDataStore {
  getAll(): DashboardDef[];
  getCollections(): CollectionDef[];
  addCollection(def: CollectionDef): Promise<void>;
  updateWidgetConfig(dashboardId: string, widgetId: string, config: Record<string, unknown>): Promise<void>;
}
export interface ManualDataIO {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  create(path: string, text: string): Promise<void>;
  /** File vừa tạo là note vault thật (Obsidian đã nhận) — không thì không Bind. */
  isFile(path: string): Promise<boolean>;
  ensureFolder(dir: string): Promise<void>;
  /** Sao lưu nguyên văn trước khi ghi; false = không được ghi gì. */
  backup(json: string): Promise<boolean>;
}

const str = (v: unknown): string => (v === undefined || v === null ? "" : `${v as string}`);
const without = (c: Config, keys: string[]): Config => Object.fromEntries(Object.entries(c).filter(([k]) => !keys.includes(k)));
function jsonList(v: unknown): Record<string, unknown>[] {
  let raw: unknown = v;
  if (typeof v === "string") {
    try {
      raw = v.trim() ? JSON.parse(v) : [];
    } catch {
      return [];
    }
  }
  return Array.isArray(raw) ? raw.filter((r): r is Record<string, unknown> => !!r && typeof r === "object") : [];
}
const ROUTINE_LINE = /^\s*(\d{1,2}:\d{2})\s*[-–—:]?\s*(.*?)\s*$/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
const TASK_KEYS = ["task", "project", "priority", "status", "due", "priorityColor", "statusColor"];

/** Tên cột không trùng nhau (thứ trùng tên, thứ tên "time"). */
function uniqueHeaders(names: string[]): string[] {
  const seen = new Set<string>();
  return names.map((n) => {
    let h = n.trim() || "cột"; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
    for (let i = 2; seen.has(h); i++) h = `${n.trim() || "cột"} ${i}`; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
    seen.add(h);
    return h;
  });
}

function timetableTable(c: Config, title: string): Table {
  const days: string[] = Array.isArray(c.days) && c.days.length ? c.days.map(str) : ["Hai", "Ba", "Tư", "Năm", "Sáu"]; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  const headers = uniqueHeaders(["time", ...days]);
  const colors: Record<string, string> = {};
  const colorAt: Record<string, string> = {};
  const rows = jsonList(c.rows).map((r, ri) => {
    const cells = Array.isArray(r.cells) ? r.cells : [];
    return [r.time, ...days.map((_, di) => {
      const cell = cells[di] as { label?: unknown; color?: unknown } | null | undefined;
      const label = str(cell?.label);
      if (label && cell?.color) {
        const color = str(cell.color);
        if (!(label in colors)) colors[label] = color;
        else if (colors[label] !== color) colorAt[`${ri}:${di}`] = color; // cùng nhãn khác màu → màu theo ô
      }
      return label;
    })];
  });
  const dayColumns = headers.slice(1);
  return {
    name: title || "Lịch tuần", // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
    headers,
    rows,
    raw: true,
    config: { ...without(c, ["rows"]), days, cellColors: colors, ...(Object.keys(colorAt).length ? { cellColorAt: colorAt } : {}), ...(dayColumns.join("\u0000") !== days.join("\u0000") ? { dayColumns } : {}) },
  };
}

/** Widget nhập tay → bảng + cấu hình mới (chưa có collectionId); undefined = không có gì để chuyển. */
function tableOf(type: string, c: Config): Table | undefined {
  if (c.collectionId || c.sourceKind) return undefined;
  const title = str(c.title).trim();
  if (type === "task-table" && Array.isArray(c.rows) && c.rows.length) {
    const rows = jsonList(c.rows);
    const extra = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !TASK_KEYS.includes(k));
    const headers = [...TASK_KEYS, ...extra];
    return { name: title || "Bảng việc", headers, rows: rows.map((r) => headers.map((k) => r[k])), config: without(c, ["rows"]), raw: true }; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  }
  if (type === "goal-tracker") {
    const goals = jsonList(c.goalsJson).filter((g) => str(g.label));
    if (!goals.length) return undefined;
    return { name: title || "Mục tiêu", headers: ["label", "progress"], rows: goals.map((g) => [g.label, Number(g.percent) || 0]), config: { ...without(c, ["goalsJson"]), valueProp: "progress" }, raw: false }; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  }
  if (type === "reminder-events") {
    const evs = jsonList(c.eventsJson).filter((e) => str(e.text).trim());
    if (!evs.length) return undefined;
    return { name: title || "Nhắc việc", headers: ["text", "date"], rows: evs.map((e) => [str(e.text).trim(), e.date]), config: { ...without(c, ["eventsJson"]), dateProp: "date" }, raw: true }; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  }
  if (type === "timetable" && Array.isArray(c.rows) && c.rows.length) return timetableTable(c, title);
  if (type === "routine") {
    const lines = str(c.items).split("\n").map((l) => ROUTINE_LINE.exec(l)).filter((m): m is RegExpExecArray => !!m);
    if (!lines.length) return undefined;
    return { name: title || "Lịch trong ngày", headers: ["time", "label"], rows: lines.map((m) => [m[1], m[2]]), config: without(c, ["items"]), raw: true }; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  }
  if (type === "kpi" && c.dataMode === "static") {
    const v = str(c.value).trim();
    // shortcut: chỉ số thuần ("1200", "-2.5"); "1.24B" / "85%" / "0x10" giữ nhập tay — chuyển khi có Định dạng số đọc ngược được.
    if (!PLAIN_NUMBER.test(v)) return undefined;
    return { name: str(c.label).trim() || "Chỉ số", headers: ["label", "value"], rows: [[str(c.label) || "Chỉ số", Number(v)]], config: { ...without(c, ["dataMode", "value"]), dataSpec: { measures: [{ agg: "sum", prop: "value" }] } }, raw: false }; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  }
  return undefined;
}

// Xuống dòng trong ô → <br> (bảng markdown một dòng một hàng); đọc lại bằng unbr().
const cell = (v: unknown): string => str(v).replace(/\r?\n/g, "<br>").replace(/\|/g, "\\|");
const unbr = (v: unknown): string => str(v).replace(/<br\s*\/?>/gi, "\n");
export function toMarkdownTable(headers: string[], rows: unknown[][]): string {
  const line = (cells: unknown[]) => `| ${cells.map(cell).join(" | ")} |`;
  return [line(headers), line(headers.map(() => "---")), ...rows.map(line)].join("\n");
}
function noteText(t: Table, dashboardName: string, widgetId: string): string {
  return `Dữ liệu của widget "${t.name}" (dashboard "${dashboardName}", widget ${widgetId}), chuyển từ cấu hình widget. Sửa bảng này thì widget cập nhật.\n\n${toMarkdownTable(t.headers, t.rows)}\n`; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
}

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
/** Tên file an toàn trên mọi hệ: bỏ ký tự cấm, bỏ chấm/khoảng trắng ở hai đầu, tránh tên dành riêng của Windows. */
export function safeName(s: string): string {
  // eslint-disable-next-line no-control-regex -- tên file không được chứa ký tự điều khiển U+0000–U+001F
  const cleaned = s.replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, " ").replace(/\s+/g, " ");
  let name = Array.from(cleaned).slice(0, 80).join("").replace(/^[\s.]+|[\s.]+$/g, "");
  if (!name) name = "Bảng"; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  return RESERVED.test(name) ? `${name} bảng` : name; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
}

/** Đường dẫn để ghi: file y hệt (của chính widget này) → dùng lại; tên trùng khác nội dung → thêm số. */
async function pickPath(io: ManualDataIO, folder: string, name: string, text: string): Promise<{ path: string; reuse: boolean }> {
  for (let i = 1; ; i++) {
    const path = `${folder ? folder + "/" : ""}${safeName(name)}${i > 1 ? " " + i : ""}.md`;
    if (!(await io.exists(path))) return { path, reuse: false };
    if ((await io.read(path)) === text) return { path, reuse: true };
  }
}

/** Sao lưu: y hệt bản mới nhất thì khỏi ghi; giữ tối đa `keep` bản (cũ nhất bị xoá). `existing` xếp cũ → mới. */
export function planBackup(existing: { path: string; text: string }[], json: string, keep = 5): { write: boolean; remove: string[] } {
  const write = existing[existing.length - 1]?.text !== json;
  const room = write ? keep - 1 : keep;
  return { write, remove: existing.slice(0, Math.max(0, existing.length - room)).map((e) => e.path) };
}

/** Chạy một lần sau khi nạp dashboard. Trả số widget đã chuyển. */
export async function migrateManualData(store: ManualDataStore, io: ManualDataIO, folder: string): Promise<{ converted: number }> {
  const work = store.getAll().flatMap((d) =>
    d.widgets.flatMap((w) => {
      const c: Config = w.config && typeof w.config === "object" ? w.config : {};
      const t = tableOf(w.type, c);
      return t ? [{ d, w, t, before: canonicalStringify(c) }] : [];
    })
  );
  if (!work.length) return { converted: 0 };
  if (!(await io.backup(JSON.stringify({ dashboards: [...new Set(work.map((x) => x.d))], collections: store.getCollections() }, null, 2)))) return { converted: 0 };
  await io.ensureFolder(folder);
  let converted = 0;
  for (const { d, w, t, before } of work) {
    try {
      const text = noteText(t, d.name, w.id);
      const { path, reuse } = await pickPath(io, folder, t.name, text);
      if (!reuse) await io.create(path, text);
      if (!(await io.isFile(path))) throw new Error(vt("Obsidian không nhận file bảng: ") + path);
      // Đọc lại NGAY trước khi ghi: dashboard/widget đã xoá hoặc cấu hình vừa bị sửa → bỏ qua, lần nạp sau thử lại.
      const live = store.getAll().find((x) => x.id === d.id)?.widgets.find((x) => x.id === w.id);
      if (!live || live.type !== w.type || canonicalStringify(live.config ?? {}) !== before) continue;
      const source: DataSourceDef = { kind: "mdtable", file: path, ...(t.raw ? { raw: true } : {}) };
      const id = entityIdOf(source);
      if (!store.getCollections().some((c) => c.id === id)) await store.addCollection({ id, name: t.name, entityType: "mdtable", source });
      await store.updateWidgetConfig(d.id, w.id, { ...t.config, collectionId: id });
      converted++;
    } catch (err) {
      // Không ghi được bảng → widget giữ dữ liệu nhập tay, lần nạp sau thử lại.
      console.error(vt("[PieDashboard] #40 không chuyển được widget {id} sang bảng markdown", { id: w.id }), err);
    }
  }
  return { converted };
}

/* ---- đọc lại bản ghi của bảng (ô thô) thành dữ liệu vẽ y như cấu hình cũ ---- */

export function taskRowsFromItems(items: CollectionItem[]): Record<string, string>[] {
  return items.map((it) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(it.properties)) out[k] = unbr(v);
    for (const k of TASK_KEYS) out[k] = unbr(it.properties[k]);
    return out;
  });
}

export function timetableRowsFromItems(items: CollectionItem[], c: Config): { time: string; cells: ({ label: string; color?: string } | null)[] }[] {
  const days: string[] = Array.isArray(c.days) && c.days.length ? c.days.map(str) : ["Hai", "Ba", "Tư", "Năm", "Sáu"]; // i18n-ignore: ghi vào vault (migration một lần, giữ nguyên mọi ngôn ngữ)
  const keys: string[] = Array.isArray(c.dayColumns) && c.dayColumns.length === days.length ? c.dayColumns.map(str) : days;
  const colors = (c.cellColors && typeof c.cellColors === "object" ? c.cellColors : {}) as Record<string, string>;
  const colorAt = (c.cellColorAt && typeof c.cellColorAt === "object" ? c.cellColorAt : {}) as Record<string, string>;
  return items.map((it, ri) => ({
    time: unbr(it.properties.time),
    cells: keys.map((k, di) => {
      const label = unbr(it.properties[k]).trim();
      const color = colorAt[`${ri}:${di}`] ?? colors[label];
      return label ? { label, ...(color ? { color } : {}) } : null;
    }),
  }));
}

export function routineTextFromItems(items: CollectionItem[]): string {
  return items.map((it) => `${str(it.properties.time)} ${unbr(it.properties.label).replace(/\n/g, " ")}`.trim()).join("\n");
}
