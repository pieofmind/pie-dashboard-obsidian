// Thanh tìm kiếm: gom kết quả theo nhóm (tên, nội dung, tag, thuộc tính, lệnh, lịch sử, duyệt theo loại).
import { formatEn } from "../data/format-number";
import { TFile, TFolder, type App, type TAbstractFile } from "obsidian";
import type { WidgetCtx } from "../registry";
import { findSnippet } from "./home-models";
import { fileKind, fuzzyScore, histLabel, type FileKind } from "./search-models";
import { vt } from "../i18n";

export type Chip = "all" | "folder" | FileKind;
export type IconKey = Chip | "text" | "tag" | "cmd" | "calc" | "hist" | "search" | "web" | "dash" | "tip";
export type How = "open" | "tab" | "split";

export interface Item {
  icon: IconKey;
  title: string;
  path?: string;
  acc?: string;
  snippet?: string;
  /** Chữ để tô trong tiêu đề/đoạn trích. */
  mark?: string;
  file?: TFile;
  /** Chữ điền vào ô tìm thay vì mở (lịch sử, mẹo). */
  fill?: string;
  /** Nhãn nút chính ở chân. */
  verb?: string;
  run?: (how: How) => void;
}
export interface Group { title: string; count?: string; items: Item[]; /** Kết quả chưa hiện; nút "Xem thêm" lấy dần. */ more?: Item[]; calc?: { expr: string; value: string; raw: number } }

export const CHIPS: Array<[Chip, string]> = [
  ["all", vt("Tất cả")], ["folder", vt("Thư mục")], ["note", "Note"], ["draw", "Excalidraw"], ["canvas", "Canvas"],
  ["base", "Bases"], ["img", vt("Ảnh")], ["video", "Video"], ["audio", vt("Âm thanh")], ["pdf", "PDF"],
  ["doc", vt("Tài liệu")], ["sheet", vt("Bảng tính")], ["slide", "Slide"], ["model", "3D"], ["other", vt("Khác")],
];
export const ICON: Record<IconKey, string> = {
  all: "circle-dot", folder: "folder", note: "file-text", draw: "pen-tool", canvas: "layout-dashboard", base: "database",
  img: "image", pdf: "file-type", video: "film", audio: "music", doc: "file-text", sheet: "sheet", slide: "presentation",
  model: "box", other: "file", text: "align-left", tag: "tag", cmd: "terminal", calc: "calculator", hist: "history",
  search: "search", web: "globe", dash: "layout-grid", tip: "lightbulb",
};
const MAX = 8;
export const MORE_STEP = 20;
const BROWSE_MAX = 60;
export const fmtCount = (n: number) => formatEn(n);

export interface Openers {
  file: (f: TFile, how: How) => void;
  at: (f: TFile, text: string, index: number, how: How) => void | Promise<void>;
  folder: (f: TFile | TFolder) => void;
  dash: (id: string) => void | Promise<void>;
}

function chipOf(f: TAbstractFile): Chip | null {
  return f instanceof TFolder ? (f.isRoot() ? null : "folder") : fileKind(f.path);
}

export function countByChip(app: App): Record<Chip, number> {
  const c = Object.fromEntries(CHIPS.map(([k]) => [k, 0])) as Record<Chip, number>;
  for (const f of app.vault.getAllLoadedFiles()) {
    const k = chipOf(f);
    if (k) { c[k]++; c.all++; }
  }
  return c;
}

function fileItem(f: TFile | TFolder, op: Openers, mark?: string): Item {
  const k = chipOf(f)!;
  const title = f instanceof TFile ? (k === "note" || k === "draw" || k === "canvas" ? f.basename.replace(/\.excalidraw$/, "") : f.name) : f.name;
  return {
    icon: k, title, path: f.parent?.isRoot() ? "/" : f.parent?.path, mark,
    file: f instanceof TFile ? f : undefined,
    run: (how) => (f instanceof TFile ? op.file(f, how) : op.folder(f)),
  };
}

/** Ô tìm trống + đã chọn loại: liệt kê A→Z. */
export function browseGroup(app: App, chip: Exclude<Chip, "all">, total: number, label: string, op: Openers): Group {
  const all = app.vault.getAllLoadedFiles().filter((f): f is TFile | TFolder => (f instanceof TFile || f instanceof TFolder) && chipOf(f) === chip);
  const items = all.map((f) => fileItem(f, op)).sort((a, b) => a.title.localeCompare(b.title, "vi")).slice(0, BROWSE_MAX);
  return { title: vt("Tất cả {v0}, A đến Z", { v0: label.toLowerCase() }), count: fmtCount(total), items };
}

/** `allowed` = các loại được tìm khi đang ở "Tất cả" (null = mọi loại). */
export function nameGroups(ctx: WidgetCtx, q: string, chip: Chip, showDash: boolean, op: Openers, label: string, allowed: Set<Chip> | null): Group[] {
  const out: Group[] = [];
  if (showDash && chip === "all") {
    const d = (ctx.store?.getAll() ?? [])
      .map((x) => ({ x, r: fuzzyScore(q, x.name) }))
      .filter((y) => y.r !== null).sort((a, b) => b.r! - a.r!).slice(0, 3)
      .map(({ x }): Item => ({ icon: "dash", title: x.name, path: "Dashboard", mark: q, verb: vt("Chuyển"), run: () => void op.dash(x.id) }));
    if (d.length) out.push({ title: "Dashboard", items: d });
  }
  const scored: Array<{ f: TFile | TFolder; r: number }> = [];
  for (const f of ctx.app.vault.getAllLoadedFiles() as Array<TFile | TFolder>) {
    const k = chipOf(f);
    if (!k || (chip !== "all" ? k !== chip : allowed && !allowed.has(k))) continue;
    const r = fuzzyScore(q, f instanceof TFile ? f.basename : f.name);
    if (r !== null) scored.push({ f, r: k === "folder" ? r - 1 : r });
  }
  scored.sort((a, b) => b.r - a.r);
  if (scored.length) {
    out.push({
      title: chip === "all" ? vt("Theo tên") : vt("{label} khớp \"{q}\"", { label, q }),
      count: fmtCount(scored.length),
      items: scored.slice(0, MAX).map(({ f }) => fileItem(f, op, q)),
      more: scored.slice(MAX).map(({ f }) => fileItem(f, op, q)),
    });
  }
  return out;
}

const tagsOf = (app: App, f: TFile): string[] => {
  const c = app.metadataCache.getFileCache(f);
  const fm: unknown = c?.frontmatter?.tags;
  const list: unknown[] = [...(c?.tags ?? []).map((t) => t.tag), ...(Array.isArray(fm) ? (fm as unknown[]) : typeof fm === "string" ? fm.split(/[,\s]+/) : [])];
  return list.map((t) => `${t as string}`.replace(/^#/, "")).filter(Boolean);
};

export function tagGroup(app: App, tag: string, op: Openers): Group {
  const want = tag.toLowerCase();
  const hits: Item[] = [];
  let n = 0;
  for (const f of app.vault.getMarkdownFiles()) {
    const t = tagsOf(app, f).find((x) => x.toLowerCase() === want || x.toLowerCase().startsWith(want + "/"));
    if (!t) continue;
    n++;
    if (hits.length < MAX * 2) hits.push({ ...fileItem(f, op), acc: "#" + t });
  }
  return { title: `Tag #${tag}`, count: fmtCount(n), items: hits };
}

export function propGroup(app: App, key: string, value: string, op: Openers): Group {
  const want = value.toLowerCase();
  const hits: Item[] = [];
  let n = 0;
  for (const f of app.vault.getMarkdownFiles()) {
    const fm = app.metadataCache.getFileCache(f)?.frontmatter;
    if (!fm) continue;
    const k = Object.keys(fm).find((x) => x.toLowerCase() === key.toLowerCase());
    if (!k) continue;
    const v: unknown = fm[k];
    const s = (Array.isArray(v) ? v.join(", ") : `${(v ?? "") as string}`).trim();
    if (!s.toLowerCase().includes(want)) continue;
    n++;
    if (hits.length < MAX * 2) hits.push({ ...fileItem(f, op), acc: s.length > 18 ? s.slice(0, 17) + "…" : s });
  }
  return { title: vt("Thuộc tính {key}: {value}", { key, value }), count: fmtCount(n), items: hits };
}

/** `app.commands` là API nội bộ của Obsidian (không có trong typings). */
const commandsOf = (app: App) => (app as unknown as { commands?: { listCommands?: () => unknown; executeCommandById: (id: string) => boolean } }).commands;

export function commandGroup(app: App, q: string): Group {
  const cmds = (commandsOf(app)?.listCommands?.() ?? []) as Array<{ id: string; name: string }>;
  const items = cmds
    .map((c) => ({ c, r: fuzzyScore(q, c.name) }))
    .filter((x) => x.r !== null).sort((a, b) => b.r! - a.r!).slice(0, MAX)
    .map(({ c }): Item => ({ icon: "cmd", title: c.name, mark: q, verb: vt("Chạy"), run: () => commandsOf(app)!.executeCommandById(c.id) }));
  return { title: vt("Lệnh"), count: String(items.length), items };
}

export const TIPS: Array<[IconKey, string, string]> = [
  ["tag", "#project", vt("Note có tag")],
  ["note", "status:doing", vt("Theo thuộc tính")],
  ["cmd", ">reload", vt("Chạy lệnh")],
  ["calc", "12*350k", vt("Tính nhẩm, k nghìn, tr triệu")],
  ["web", "100 usd vnd", vt("Đổi tiền")],
  ["web", vt("wiki Hà Nội"), vt("Tóm tắt Wikipedia")],
];
export function tipsGroup(): Group {
  return { title: vt("Gõ được gì"), items: TIPS.map(([icon, title, path]) => ({ icon, title, path, fill: title, verb: vt("Dùng") })) };
}

export interface Hist { q: string; at: number }
export function historyGroup(list: Hist[]): Group | null {
  if (!list.length) return null;
  const now = Date.now();
  return { title: vt("Tìm gần đây"), items: list.map((h) => ({ icon: "hist", title: h.q, acc: histLabel(h.at, now), fill: h.q, verb: vt("Tìm lại") })) };
}

const CONTENT_MIN = 3;
/** Quét nội dung note lần lượt; dừng khi đủ hoặc câu gõ đã đổi (`alive()` sai). */
export async function scanContent(app: App, q: string, skip: Set<string>, alive: () => boolean, op: Openers, onHit: (h: Item) => void): Promise<void> {
  if (q.length < CONTENT_MIN) return;
  let n = 0, found = 0;
  for (const f of app.vault.getMarkdownFiles()) {
    if (!alive() || found >= MAX) return;
    if (skip.has(f.path) || fileKind(f.path) !== "note") continue;
    const text = await app.vault.cachedRead(f);
    const m = findSnippet(text, q);
    if (m && alive()) {
      found++;
      const line = text.slice(0, m.index).split("\n").length;
      onHit({ icon: "text", title: f.basename, path: vt("{v0} · dòng {line}", { v0: f.parent?.isRoot() ? "/" : f.parent?.path ?? "", line }), snippet: m.snippet, mark: q, file: f, run: (how) => void op.at(f, text, m.index, how) });
    }
    if (++n % 200 === 0) await new Promise((r) => window.setTimeout(r, 0));
  }
}

/** Kiểu Quick switcher của Obsidian: chỉ file, khớp cả alias, không tìm nội dung. */
export function switcherGroup(app: App, q: string, op: Openers, allowed: Set<Chip> | null): Group[] {
  const scored: Array<{ f: TFile; r: number; alias?: string }> = [];
  for (const f of app.vault.getFiles()) {
    const k = fileKind(f.path);
    if (allowed && !allowed.has(k)) continue;
    let r = fuzzyScore(q, f.basename);
    let alias: string | undefined;
    const al: unknown = app.metadataCache.getFileCache(f)?.frontmatter?.aliases;
    for (const a of Array.isArray(al) ? al : typeof al === "string" ? [al] : []) {
      const ra = fuzzyScore(q, String(a));
      if (ra !== null && (r === null || ra > r)) { r = ra; alias = String(a); }
    }
    if (r !== null) scored.push({ f, r, alias });
  }
  scored.sort((a, b) => b.r - a.r);
  if (!scored.length) return [];
  return [{ title: "Quick switcher", count: fmtCount(scored.length), items: scored.slice(0, MAX).map(({ f, alias }) => ({ ...fileItem(f, op, q), acc: alias })) }];
}

interface OmniResult { path: string; basename: string; excerpt?: string; score?: number }
/** Dùng API của plugin Omnisearch (window.omnisearch). null = Omnisearch chưa bật. */
export async function omniGroup(app: App, q: string, op: Openers): Promise<Group[] | null> {
  const api = (window as unknown as { omnisearch?: { search: (q: string) => Promise<OmniResult[]> } }).omnisearch;
  if (!api?.search) return null;
  const res = await api.search(q);
  const items: Item[] = [];
  for (const r of res.slice(0, MAX * 2)) {
    const f = app.vault.getAbstractFileByPath(r.path);
    if (!(f instanceof TFile)) continue;
    items.push({ ...fileItem(f, op, q), snippet: r.excerpt?.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 160) || undefined });
  }
  return items.length ? [{ title: "Omnisearch", count: fmtCount(res.length), items }] : [];
}
