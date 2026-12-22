// Widget màn hình nhà bổ sung: Thư mục, Thống kê vault, Thao tác nhanh (lưới lệnh).
import { formatEn } from "../data/format-number";
import { TFile, TFolder, setIcon, type App } from "obsidian";
import type { WidgetDef } from "../registry";
import { dayStreak } from "./home-models";
import { str } from "./life-kit";
import { linkAction, type LinkItem } from "./link-action";
import { runLinkAction } from "./builtin-media";
import { vt } from "../i18n";

const num = (v: unknown, d: number) => (typeof v === "number" && v > 0 ? Math.floor(v) : d);
const fmt = (n: number) => formatEn(n);
const reveal = (app: App, f: TFolder) => (app as unknown as { internalPlugins?: { getPluginById?: (id: string) => { instance?: { revealInFolder?: (f: TFolder) => void } } | undefined } }).internalPlugins?.getPluginById?.("file-explorer")?.instance?.revealInFolder?.(f);
const subFolders = (f: TFolder) => f.children.filter((c): c is TFolder => c instanceof TFolder).sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));

export const folderWidget: WidgetDef = {
  type: "folder-list",
  title: vt("Thư mục"),
  icon: "folder",
  desc: vt("Thư mục trong vault, dạng danh sách hoặc cây, bấm để hiện trong cây thư mục"),
  defaultSize: { w: 4, h: 6 },
  category: "personal",
  fields: [
    { key: "root", label: vt("Thư mục gốc (để trống = cả vault)"), type: "folder-suggest" },
    { key: "limit", label: vt("Số thư mục hiện trước khi gom 'thêm'"), type: "number", placeholder: "12" },
  ],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-hm", "pdw-fd");
    const app = ctx.app;
    const rootPath = str(inst.config.root, "");
    const root = rootPath ? app.vault.getAbstractFileByPath(rootPath) : app.vault.getRoot();
    if (!(root instanceof TFolder)) { el.createDiv({ cls: "pdw-hm-empty", text: vt("Không thấy thư mục \"{rootPath}\"", { rootPath }) }); return; }
    let tree = false;
    let showAll = false;
    const limit = num(inst.config.limit, 12);
    const toggle = el.createEl("button", { cls: "pdw-dn-ib pdw-fd-mode", attr: { "aria-label": vt("Đổi dạng danh sách / cây"), title: vt("Đổi dạng danh sách / cây") } });
    const list = el.createDiv({ cls: "pdw-hm-list" });

    const row = (parent: HTMLElement, f: TFolder, depth: number) => {
      const r = parent.createDiv({ cls: "pdw-fd-it", attr: { role: "treeitem", tabindex: "0" } });
      r.style.paddingLeft = `calc(var(--pd-s2) + ${depth * 16}px)`;
      const kids = tree ? subFolders(f) : [];
      const caret = r.createSpan({ cls: "pdw-fd-caret" });
      if (kids.length) setIcon(caret, "chevron-right");
      setIcon(r.createSpan({ cls: "pdw-fd-ic" }), "folder");
      r.createSpan({ cls: "pdw-fd-t", text: f.name });
      const n = f.children.filter((c) => c instanceof TFile).length;
      if (n) r.createSpan({ cls: "pdw-hm-when", text: fmt(n) });
      let box: HTMLElement | null = null;
      caret.onclick = (e) => {
        e.stopPropagation();
        if (!kids.length) return;
        if (box) { box.remove(); box = null; caret.removeClass("is-open"); return; }
        box = createDiv();
        r.after(box);
        caret.addClass("is-open");
        for (const k of kids) row(box, k, depth + 1);
      };
      r.onclick = () => reveal(app, f);
      r.onkeydown = (e) => { if (e.key === "Enter") reveal(app, f); if (e.key === "ArrowRight" || e.key === "ArrowLeft") caret.click(); };
    };
    const draw = () => {
      list.empty();
      setIcon(toggle, tree ? "list" : "list-tree");
      const all = subFolders(root);
      const shown = showAll ? all : all.slice(0, limit);
      if (!all.length) list.createDiv({ cls: "pdw-dn-blank", text: vt("Chưa có thư mục con") });
      for (const f of shown) row(list, f, 0);
      if (shown.length < all.length) {
        const more = list.createEl("button", { cls: "pdw-fd-more", text: vt("{v0} thư mục nữa…", { v0: all.length - shown.length }) });
        more.onclick = () => { showAll = true; draw(); };
      }
    };
    toggle.onclick = () => { tree = !tree; draw(); };
    draw();
    for (const ev of ["create", "delete", "rename"] as const) ctx.component.registerEvent(app.vault.on(ev as "create", () => ctx.requestRerender?.()));
  },
};

export const vaultStatsWidget: WidgetDef = {
  type: "vault-stats",
  title: "Vault",
  icon: "vault",
  desc: vt("Số note, file đính kèm, thư mục, tag và chuỗi ngày có ghi chép"),
  defaultSize: { w: 6, h: 3 },
  category: "personal",
  render(el, _inst, ctx) {
    el.addClass("pdw", "pdw-vs");
    const app = ctx.app;
    const files = app.vault.getFiles();
    const notes = files.filter((f) => f.extension === "md");
    const folders = app.vault.getAllLoadedFiles().filter((f) => f instanceof TFolder && !f.isRoot()).length;
    const tags = Object.keys((app.metadataCache as unknown as { getTags?: () => Record<string, number> }).getTags?.() ?? {}).length;
    const streak = dayStreak(notes.map((f) => f.stat.mtime), Date.now());
    const tiles: Array<[string, number, string]> = [
      ["file-text", notes.length, "Note"], ["paperclip", files.length - notes.length, vt("Đính kèm")],
      ["folder", folders, vt("Thư mục")], ["tag", tags, "Tag"], ["flame", streak, vt("Ngày liên tiếp")],
    ];
    const row = el.createDiv({ cls: "pdw-vs-row" });
    for (const [icon, n, label] of tiles) {
      const t = row.createDiv({ cls: "pdw-vs-tile" });
      setIcon(t.createSpan({ cls: "pdw-vs-ic" }), icon);
      t.createDiv({ cls: "pdw-vs-n", text: fmt(n) });
      t.createDiv({ cls: "pdw-vs-l", text: label });
    }
  },
};

const PERIODIC_DAILY = "periodic-notes:open-daily-note";

const ACTIONS: Array<[string, string, string]> = [
  ["file-plus", vt("Note mới"), "file-explorer:new-file"],
  ["calendar-check", vt("Note hôm nay"), "daily-notes"],
  ["file-search", "Quick switcher", "switcher:open"],
  ["search", vt("Tìm kiếm"), "global-search:open"],
  ["terminal-square", vt("Lệnh"), "command-palette:open"],
];

export const quickActionsWidget: WidgetDef = {
  type: "quick-actions",
  title: vt("Thao tác nhanh"),
  icon: "zap",
  desc: vt("Lưới nút: Note mới, Note hôm nay, Quick switcher, Tìm kiếm, Lệnh, cộng lệnh tuỳ chọn"),
  defaultSize: { w: 6, h: 3 },
  category: "personal",
  fields: [
    // Cấu hình cũ (hideDefaults/extraCommands) vẫn chạy khi chưa có items; sửa lần đầu là chuyển sang danh sách tự do.
    { key: "items", label: vt("Các nút"), type: "link-items", seed: ACTIONS.map(([icon, label, command]) => ({ label, icon, command })) },
  ],
  render(el, inst, ctx) {
    el.addClass("pdw", "pdw-qx");
    const cmds = (ctx.app as unknown as { commands?: { findCommand?: (id: string) => { name: string } | undefined } }).commands;
    const c = inst.config;
    const legacy = (): LinkItem[] => [
      ...(c.hideDefaults === true ? [] : ACTIONS.map(([icon, label, command]) => ({ label, icon, command }))),
      ...str(c.extraCommands, "").split(",").map((s) => s.trim()).filter(Boolean).map((id) => ({ label: cmds?.findCommand?.(id)?.name ?? id, icon: "play", command: id })),
    ];
    const list: LinkItem[] = Array.isArray(c.items) ? (c.items as LinkItem[]) : legacy();
    const grid = el.createDiv({ cls: "pdw-qx-grid" });
    for (const it of list) {
      const label = String(it.label || vt("Nút"));
      const b = grid.createEl("button", { cls: "pdw-qx-btn", attr: { "aria-label": label } });
      setIcon(b.createSpan({ cls: "pdw-qx-ic" }), String(it.icon || "circle"));
      b.createSpan({ cls: "pdw-qx-l", text: label });
      let act = linkAction(it);
      // Vault đã chuyển Daily notes sang Periodic Notes thì lệnh lõi không còn → mở daily note bằng Periodic Notes.
      if (act.kind === "command" && act.value === "daily-notes" && !cmds?.findCommand?.("daily-notes") && cmds?.findCommand?.(PERIODIC_DAILY)) act = { kind: "command", value: PERIODIC_DAILY };
      if (act.kind === "none") b.addClass("is-missing");
      else b.onclick = () => runLinkAction(ctx.app, act);
    }
    if (!list.length) el.createDiv({ cls: "pdw-hm-empty", text: vt("Chưa có nút nào. Bấm Sửa để thêm nút.") });
  },
};

export const homeToolWidgets: WidgetDef[] = [folderWidget, vaultStatsWidget, quickActionsWidget];
