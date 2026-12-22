// Widget màn hình nhà (thiết kế prototype/search-home-prototype.html): File gần đây, Đánh dấu, Note hôm nay.
import { MarkdownRenderer, Notice, TFile, normalizePath, setIcon, type App, type EventRef, type TAbstractFile } from "obsidian";
import type { WidgetDef } from "../registry";
import { openNote } from "../prefs";
import { dailyNotePath, dailyParts, fillDailyTemplate, flattenBookmarks, relWhen, splitFrontmatter, toggleTaskLine, type BookmarkItem } from "./home-models";
import { fileKind } from "./search-models";
import { ICON } from "./search-sources";
import { vt } from "../i18n";

const num = (v: unknown, d: number) => (typeof v === "number" && v > 0 ? Math.floor(v) : d);

function group(list: HTMLElement, text: string, icon?: string): void {
  const g = list.createDiv({ cls: "pdw-hm-grp" });
  if (icon) setIcon(g.createSpan({ cls: "pdw-hm-gic" }), icon);
  g.appendText(text);
}

function item(list: HTMLElement, k: string, title: string, sub: string | undefined, right: string | null, run: () => void): void {
  const r = list.createDiv({ cls: "pdw-hm-it", attr: { role: "button", tabindex: "0" } });
  setIcon(r.createSpan({ cls: "pdw-hm-ib", attr: { "data-k": k } }), ICON[k as keyof typeof ICON] ?? "file");
  const tx = r.createDiv({ cls: "pdw-hm-tx" });
  tx.createDiv({ cls: "pdw-hm-t", text: title });
  if (sub) tx.createDiv({ cls: "pdw-hm-s", text: sub });
  if (right !== null) r.createSpan({ cls: "pdw-hm-when", text: right });
  else setIcon(r.createSpan({ cls: "pdw-hm-pin" }), "arrow-up-right");
  r.onclick = run;
  r.onkeydown = (e) => { if (e.key === "Enter") run(); };
}

function empty(el: HTMLElement, icon: string, title: string, text: string): void {
  const e = el.createDiv({ cls: "pdw-hm-empty" });
  setIcon(e.createDiv({ cls: "pdw-hm-em" }), icon);
  e.createEl("b", { text: title });
  e.createEl("p", { text });
}

export const recentFilesWidget: WidgetDef = {
  type: "recent-files",
  title: vt("File gần đây"),
  icon: "history",
  desc: vt("Các file mở gần nhất trong vault, chia hôm nay và trước đó, bấm để mở lại"),
  defaultSize: { w: 4, h: 5 },
  category: "personal",
  fields: [
    { key: "limit", label: vt("Số file hiện"), type: "number", placeholder: "8" },
    { key: "notesOnly", label: vt("Chỉ note .md"), type: "toggle" },
  ],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-hm");
    const app = ctx.app;
    const limit = num(inst.config.limit, 8);
    const files = app.workspace.getLastOpenFiles()
      .map((p) => app.vault.getAbstractFileByPath(p))
      .filter((f): f is TFile => f instanceof TFile && (inst.config.notesOnly === true ? f.extension === "md" : fileKind(f.path) !== "other"))
      .slice(0, limit);
    if (!files.length) { empty(el, "history", vt("Chưa mở file nào"), vt("File anh mở gần đây sẽ hiện ở đây.")); return; }
    const now = Date.now();
    const today = new Date(now).toDateString();
    const isToday = (f: TFile) => new Date(f.stat.mtime).toDateString() === today;
    const list = el.createDiv({ cls: "pdw-hm-list" });
    for (const [label, part] of [[vt("Hôm nay"), files.filter(isToday)], [vt("Trước đó"), files.filter((f) => !isToday(f))]] as const) {
      if (!part.length) continue;
      group(list, label);
      for (const f of part) {
        const k = fileKind(f.path);
        const name = k === "note" || k === "draw" || k === "canvas" ? f.basename.replace(/\.excalidraw$/, "") : f.name;
        item(list, k, name, f.parent?.isRoot() ? "/" : f.parent?.path, relWhen(f.stat.mtime, now), () => openNote(app, f.path));
      }
    }
    ctx.component.registerEvent(app.workspace.on("file-open", () => ctx.requestRerender?.()));
  },
};

/** Plugin lõi của Obsidian qua API nội bộ (không có trong typings) — `T` là phần `instance` mà chỗ gọi dùng tới. */
function corePlugin<T>(app: App, id: string): { enabled?: boolean; instance?: T } | undefined {
  return (app as unknown as { internalPlugins?: { getPluginById?: (id: string) => { enabled?: boolean; instance?: T } | undefined } }).internalPlugins?.getPluginById?.(id);
}

interface BookmarksInstance { items?: BookmarkItem[]; on?: (name: string, cb: () => void) => EventRef }

function bookmarkItems(app: App): BookmarkItem[] | null {
  const plug = corePlugin<BookmarksInstance>(app, "bookmarks");
  return plug?.enabled ? (plug.instance?.items ?? []) : null;
}

export const bookmarksWidget: WidgetDef = {
  type: "bookmarks",
  title: vt("Đánh dấu"),
  icon: "bookmark",
  desc: vt("Note, thư mục, link và tìm kiếm đã đánh dấu (Bookmarks của Obsidian), chia theo nhóm"),
  defaultSize: { w: 4, h: 5 },
  category: "personal",
  integrates: [{ id: "bookmarks", name: vt("Bookmarks (lõi Obsidian)"), required: true }],
  fields: [{ key: "group", label: vt("Chỉ nhóm (để trống = tất cả)"), type: "text" }],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-hm");
    const app = ctx.app;
    const items = bookmarkItems(app);
    if (!items) { empty(el, "bookmark", vt("Bookmarks đang tắt"), vt("Bật plugin lõi Bookmarks trong Cài đặt › Core plugins.")); return; }
    const want = typeof inst.config.group === "string" ? inst.config.group.trim() : "";
    const rows = flattenBookmarks(items).filter((r) => !want || r.group === want);
    if (!rows.length) {
      empty(el, "bookmark", want ? vt("Nhóm \"{want}\" chưa có mục nào", { want }) : vt("Chưa đánh dấu note nào"), vt("Bấm biểu tượng dấu trang ở góc note, hoặc gõ lệnh \"Bookmark…\". Note sẽ hiện ở đây."));
    } else {
      const list = el.createDiv({ cls: "pdw-hm-list" });
      let last: string | undefined = "\u0000";
      for (const r of rows) {
        if (r.group !== last) { last = r.group; if (r.group) group(list, r.group, "folder"); }
        const k = r.kind === "url" ? "web" : r.kind === "search" ? "tag" : r.kind === "folder" ? "folder" : fileKind(r.target);
        const sub = r.kind === "url" ? r.target.replace(/^https?:\/\//, "").replace(/\/$/, "") : r.kind === "search" ? vt("tìm kiếm đã lưu") : r.kind === "folder" ? vt("thư mục") : r.target.includes("/") ? r.target.slice(0, r.target.lastIndexOf("/")) : "/";
        item(list, k, r.label, sub, null, () => {
          if (r.kind === "url") window.open(r.target);
          else if (r.kind === "search") corePlugin<{ openGlobalSearch?: (q: string) => void }>(app, "global-search")?.instance?.openGlobalSearch?.(r.target);
          else if (r.kind === "folder") corePlugin<{ revealInFolder?: (f: TAbstractFile | null) => void }>(app, "file-explorer")?.instance?.revealInFolder?.(app.vault.getAbstractFileByPath(r.target));
          else openNote(app, r.target);
        });
      }
    }
    const inst2 = corePlugin<BookmarksInstance>(app, "bookmarks")?.instance;
    if (inst2?.on) ctx.component.registerEvent(inst2.on("changed", () => ctx.requestRerender?.()));
  },
};

interface DailyOpts { folder: string; format: string; template: string }
function dailyOptions(app: App): DailyOpts {
  const o = corePlugin<{ options?: Partial<DailyOpts> }>(app, "daily-notes")?.instance?.options ?? {};
  return { folder: o.folder ?? "", format: o.format || "YYYY-MM-DD", template: o.template ?? "" };
}

async function createDaily(app: App, path: string, title: string, opts: DailyOpts, extra = ""): Promise<TFile> {
  let tpl = "";
  if (opts.template) {
    const t = app.metadataCache.getFirstLinkpathDest(opts.template, "") ?? app.vault.getAbstractFileByPath(normalizePath(opts.template.endsWith(".md") ? opts.template : opts.template + ".md"));
    if (t instanceof TFile) tpl = fillDailyTemplate(await app.vault.read(t), title, (p) => window.moment().format(p), opts.format);
  }
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  if (dir && !app.vault.getAbstractFileByPath(dir)) await app.vault.createFolder(dir);
  return app.vault.create(path, tpl + extra);
}

const DOW = [vt("Chủ nhật"), vt("Thứ Hai"), vt("Thứ Ba"), vt("Thứ Tư"), vt("Thứ Năm"), vt("Thứ Sáu"), vt("Thứ Bảy")];

export const dailyNoteWidget: WidgetDef = {
  type: "daily-note",
  title: vt("Note hôm nay"),
  icon: "calendar-check",
  desc: vt("Note hằng ngày ngay trên dashboard: tick việc, ghi nhanh, xem ngày khác, sửa tại chỗ"),
  defaultSize: { w: 4, h: 7 },
  category: "personal",
  integrates: [{ id: "daily-notes", name: vt("Daily notes (lõi Obsidian)") }],
  render(el, _inst, ctx) {
    el.addClass("pdw", "pdw-hm", "pdw-dn");
    const app = ctx.app;
    const opts = dailyOptions(app);
    let offset = 0;
    let editing = false;
    let saveT = 0;
    let lastSaved = "";
    let pending: Promise<void> = Promise.resolve();

    const acts = el.createDiv({ cls: "pdw-dn-acts" });
    const head = el.createDiv({ cls: "pdw-dn-date" });
    const body = el.createDiv({ cls: "pdw-dn-body" });
    const quick = el.createEl("label", { cls: "pdw-dn-quick" });
    setIcon(quick.createSpan(), "plus");
    const qin = quick.createEl("input", { type: "text", attr: { placeholder: vt("Thêm việc hoặc ghi nhanh, Enter để lưu"), "aria-label": vt("Thêm việc") } });

    const day = () => window.moment().startOf("day").add(offset, "days");
    const pathOf = () => normalizePath(dailyNotePath(opts.folder, day().format(opts.format)));
    const fileOf = () => { const f = app.vault.getAbstractFileByPath(pathOf()); return f instanceof TFile ? f : null; };
    const iconBtn = (parent: HTMLElement, icon: string, label: string, fn: () => void) => {
      const b = parent.createEl("button", { cls: "pdw-dn-ib", attr: { "aria-label": label, title: label } });
      setIcon(b, icon);
      b.onclick = fn;
      return b;
    };
    const editBtn = iconBtn(acts, "pencil", vt("Sửa tại chỗ"), () => void (editing ? draw() : showEdit()));
    iconBtn(acts, "external-link", vt("Mở note"), () => { const f = fileOf(); if (f) openNote(app, f.path); });

    const drawHead = () => {
      head.empty();
      const d = day();
      head.createEl("b", { text: `${DOW[d.day()]}, ${d.date()}` });
      head.createSpan({ text: vt("tháng {v0}", { v0: d.month() + 1 }) });
      const nav = head.createDiv({ cls: "pdw-dn-nav" });
      iconBtn(nav, "chevron-left", vt("Ngày trước"), () => { offset--; void draw(); });
      const t = nav.createEl("button", { cls: "pdw-dn-today", text: vt("Hôm nay") });
      t.onclick = () => { offset = 0; void draw(); };
      iconBtn(nav, "chevron-right", vt("Ngày sau"), () => { offset++; void draw(); });
    };

    const draw = async () => {
      editing = false;
      await pending;
      setIcon(editBtn, "pencil");
      drawHead();
      body.empty();
      const file = fileOf();
      if (!file) {
        const e = body.createDiv({ cls: "pdw-hm-empty" });
        setIcon(e.createDiv({ cls: "pdw-hm-em" }), "calendar-plus");
        e.createEl("b", { text: offset === 0 ? vt("Chưa có note hôm nay") : vt("Ngày này chưa có note") });
        const b = e.createEl("button", { cls: "pdw-dn-create", text: vt("Tạo note") });
        b.onclick = async () => {
          try { await createDaily(app, pathOf(), day().format(opts.format), opts); void draw(); }
          catch (err) { new Notice(vt("Không tạo được note: {message}", { message: (err as Error).message })); }
        };
        return;
      }
      const { body: md, offset: fmLines } = splitFrontmatter(await app.vault.cachedRead(file));
      const { tasks, notes } = dailyParts(md);
      if (tasks.length) {
        const done = tasks.filter((t) => t.done).length;
        const prog = body.createDiv({ cls: "pdw-dn-prog" });
        prog.createDiv({ cls: "pdw-dn-bar" }).createEl("i").style.width = `${(done / tasks.length) * 100}%`;
        prog.createSpan({ text: vt("{done}/{length} việc", { done, length: tasks.length }) });
        for (const t of tasks) {
          const row = body.createDiv({ cls: "pdw-dn-task" + (t.done ? " is-done" : ""), attr: { role: "checkbox", "aria-checked": String(t.done), tabindex: "0" } });
          row.createSpan({ cls: "pdw-dn-cb" });
          row.createSpan({ cls: "pdw-dn-tt", text: t.text });
          const flip = () => {
            row.toggleClass("is-done", !row.hasClass("is-done"));
            void app.vault.process(file, (s) => toggleTaskLine(s, t.line + fmLines));
          };
          row.onclick = flip;
          row.onkeydown = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } };
        }
      }
      if (notes) {
        body.createEl("h5", { text: vt("Ghi chú") });
        await MarkdownRenderer.render(app, notes, body.createDiv({ cls: "pdw-dn-notes markdown-rendered" }), file.path, ctx.component);
      }
      if (!tasks.length && !notes) body.createDiv({ cls: "pdw-dn-blank", text: vt("Note trống. Gõ vào ô bên dưới để thêm việc.") });
    };

    const showEdit = async () => {
      const file = fileOf();
      if (!file) return;
      editing = true;
      setIcon(editBtn, "eye");
      body.empty();
      const ta = body.createEl("textarea", { cls: "pdw-daily-edit", attr: { "aria-label": vt("Nội dung note"), spellcheck: "false" } });
      ta.value = lastSaved = await app.vault.read(file);
      ta.focus();
      const save = () => {
        window.clearTimeout(saveT);
        if (ta.value === lastSaved) return;
        lastSaved = ta.value;
        pending = app.vault.modify(file, ta.value).catch((e) => { new Notice(vt("Không lưu được note: {message}", { message: (e as Error).message })); });
      };
      ta.oninput = () => { window.clearTimeout(saveT); saveT = window.setTimeout(save, 600); };
      ta.onblur = save;
    };

    qin.onkeydown = async (e) => {
      if (e.key !== "Enter" || !qin.value.trim()) return;
      const line = `- [ ] ${qin.value.trim()}`;
      qin.value = "";
      try {
        const file = fileOf();
        if (file) await app.vault.process(file, (s) => s.replace(/\n*$/, "\n") + line + "\n");
        else await createDaily(app, pathOf(), day().format(opts.format), opts, `${line}\n`);
        if (!file) void draw();
      } catch (err) { new Notice(vt("Không ghi được: {message}", { message: (err as Error).message })); }
    };

    ctx.component.registerEvent(app.vault.on("modify", (f) => { if (f.path === pathOf() && !editing) void draw(); }));
    void draw();
    return () => window.clearTimeout(saveT);
  },
};

export const homePackWidgets: WidgetDef[] = [recentFilesWidget, bookmarksWidget, dailyNoteWidget];
