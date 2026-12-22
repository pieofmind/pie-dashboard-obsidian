import { App, MarkdownRenderer, Notice, TFile, TFolder, normalizePath, setIcon } from "obsidian"; import { openNote } from "../prefs";
import { LIFE_DATA, lifeConfig } from "../data/life-data-spec";
import type { WidgetDef } from "../registry";
import { h, lifeCard, str } from "./life-kit";
import { pluginViewWidget } from "./plugin-view";
import { bindItems, empty, sourceFields } from "./life-tracker-pack";
import { itemDay, readNum } from "../data/day-series";
import { todayLocalYmd } from "../data/local-date";
import { pluginState } from "./plugin-status";
import { BLOCK_NO_QUERY, BLOCK_PLUGINS, newNoteName, parseTemplateButtons, COMMAND_PLUGINS, codeBlock, commandLabel, commandsOf, excerptText, fallbackSearch, heatEntries } from "./integration-models";
import { str as toText } from "../data/json-read";
import { vt } from "../i18n";

/* Widget tích hợp plugin cộng đồng: Omnisearch, Tasks, Dataview, Heatmap Calendar, Vault Pet,
   Periodic Notes, Templater. Plugin đích tắt/chưa cài → widget vẫn chạy (dự phòng) hoặc nói rõ
   cần bật plugin nào; không bao giờ vỡ dashboard. */

type AnyApp = App & {
  plugins?: { enabledPlugins?: Set<string> };
  internalPlugins?: { getEnabledPluginById?(id: string): unknown };
  commands?: { listCommands(): { id: string; name: string }[]; executeCommandById(id: string): boolean };
  setting?: { open(): void; openTabById(id: string): void };
};

const pluginOn = (app: App, id: string): boolean => pluginState(app, id) === "on";

/** Trạng thái "chưa bật plugin X" + nút mở trang Plugin cộng đồng. */
function needPlugin(body: HTMLElement, app: App, name: string): void {
  const box = h(body, "div", "display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 0;text-align:center;font-size:12px;color:var(--pd-muted)");
  box.appendText(vt("Cần cài và bật plugin {name}.", { name }));
  const btn = h(box, "button", "font-size:12px", vt("Mở cài đặt plugin"));
  btn.onclick = () => {
    const s = (app as AnyApp).setting;
    s?.open();
    s?.openTabById("community-plugins");
  };
}

function openPath(app: App, path: string): void {
  const f = app.vault.getAbstractFileByPath(path);
  if (f instanceof TFile) openNote(app, f.path);
}

/* ---------- Tìm kiếm (Omnisearch) ---------- */
export const pluginSearchWidget: WidgetDef = {
  type: "plugin-search",
  title: vt("Tìm kiếm"),
  icon: "search",
  desc: vt("Ô tìm note — dùng Omnisearch nếu bật, không thì tìm theo tên note"),
  defaultSize: { w: 6, h: 4 },
  category: "personal",
  integrates: [{ id: "omnisearch", name: "Omnisearch" }],
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: vt("Tìm kiếm") },
    { key: "limit", label: vt("Số kết quả"), type: "number", placeholder: "8" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const omni = (window as { omnisearch?: { search(q: string): Promise<{ path: string; basename: string; excerpt?: string }[]> } }).omnisearch;
    const body = lifeCard(el, { title: str(c.title, vt("Tìm kiếm")), icon: "search", type: omni ? "Omnisearch" : vt("Tìm kiếm"), sub: "", cls: "pdw-psearch" });
    const input = h(body, "input", "width:100%;margin-bottom:10px");
    input.type = "search";
    input.placeholder = omni ? vt("Tìm trong nội dung note (Omnisearch)…") : vt("Tìm theo tên note…");
    const list = h(body, "div", "display:flex;flex-direction:column;gap:2px;overflow:auto");
    const limit = Math.max(1, Number(c.limit) || 8);
    let seq = 0;
    const show = (rows: { path: string; title: string; excerpt?: string }[]) => {
      list.empty();
      if (!rows.length && input.value.trim()) empty(list, vt("Không thấy note nào"));
      for (const r of rows) {
        const row = h(list, "div", "padding:6px 8px;border-radius:calc(6 * var(--pd-ru));cursor:pointer", undefined, "pdw-psearch-row");
        h(row, "div", "font-size:12.5px;font-weight:600;color:var(--pd-accent)", r.title);
        if (r.excerpt) h(row, "div", "font-size:11px;color:var(--pd-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap", excerptText(r.excerpt));
        row.onclick = () => openPath(ctx.app, r.path);
      }
    };
    let timer: number | undefined;
    input.oninput = () => {
      window.clearTimeout(timer);
      const run = async () => {
        const q = input.value.trim();
        const mine = ++seq;
        if (!q) return show([]);
        if (omni) {
          try {
            const res = await omni.search(q);
            if (mine === seq) show(res.slice(0, limit).map((r) => ({ path: r.path, title: r.basename, excerpt: r.excerpt })));
            return;
          } catch {
            /* Omnisearch lỗi → rơi về tìm theo tên bên dưới */
          }
        }
        const paths = ctx.app.vault.getMarkdownFiles().map((f) => f.path);
        if (mine === seq) show(fallbackSearch(paths, q, limit).map((p) => ({ path: p, title: (p.split("/").pop() || p).replace(/\.md$/, "") })));
      };
      timer = window.setTimeout(() => void run(), 250);
    };
    return () => window.clearTimeout(timer);
  },
};

/* ---------- Khối mã plugin (Tasks, Dataview) ---------- */
export const pluginBlockWidget: WidgetDef = {
  type: "plugin-block",
  title: vt("Khối mã plugin"),
  icon: "code",
  desc: vt("Hiện truy vấn ```tasks``` / ```dataview``` ngay trên dashboard"),
  defaultSize: { w: 6, h: 5 },
  category: "data",
  // Plugin cần tuỳ theo `lang` — kiểm lúc vẽ (needPlugin); ở đây chỉ để nhãn "Dùng X" + trang Tích hợp.
  integrates: [{ id: "dataview", name: "Dataview" }, { id: "vault-pet", name: "Vault Pet" }],
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "lang", label: vt("Loại khối"), type: "select", options: ["dataview", "dataviewjs", "tasks", "vault-pet"] },
    { key: "query", label: vt("Truy vấn"), type: "textarea", placeholder: "not done\ndue before tomorrow" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const lang = str(c.lang, "dataview");
    const need = BLOCK_PLUGINS[lang];
    const body = lifeCard(el, { title: str(c.title, need ? need.name : vt("Khối mã")), icon: lang === "tasks" ? "list-checks" : lang === "vault-pet" ? "cat" : "database", type: lang, sub: "", cls: "pdw-pblock" });
    if (need && !pluginOn(ctx.app, need.id)) return needPlugin(body, ctx.app, need.name);
    if (!BLOCK_NO_QUERY.has(lang) && !toText(c.query || "").trim()) return empty(body, vt("Chưa có truy vấn — bấm Sửa để nhập"));
    const host = h(body, "div", "overflow:auto", undefined, "markdown-rendered");
    void MarkdownRenderer.render(ctx.app, codeBlock(lang, c.query as string), host, "", ctx.component);
  },
};

/* ---------- Heatmap (Heatmap Calendar) ---------- */
function paintGrid(body: HTMLElement, entries: { date: string; intensity: number }[], year: number): void {
  const by = new Map(entries.map((e) => [e.date, e.intensity]));
  const max = Math.max(1, ...entries.map((e) => e.intensity));
  const grid = h(body, "div", "display:grid;grid-auto-flow:column;grid-template-rows:repeat(7,1fr);gap:2px;overflow-x:auto");
  const start = new Date(year, 0, 1);
  for (let i = 0; i < (start.getDay() + 6) % 7; i++) h(grid, "div", "aspect-ratio:1");
  for (const d = new Date(start); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    const ymd = `${year}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const v = by.get(ymd) ?? 0;
    const pct = v ? 25 + Math.round((v / max) * 75) : 0;
    const cell = h(grid, "div", `aspect-ratio:1;min-width:8px;border-radius:calc(2 * var(--pd-ru));background:${v ? `color-mix(in srgb,var(--pd-accent) ${pct}%,transparent)` : "var(--pd-card-2)"}`);
    cell.title = `${ymd}: ${v}`;
  }
}

export const heatmapCalWidget: WidgetDef = {
  type: "heatmap-cal",
  title: vt("Heatmap năm"),
  icon: "grid-3x3",
  desc: vt("Lịch nhiệt cả năm từ note/task có ngày — dùng Heatmap Calendar nếu bật"),
  defaultSize: { w: 12, h: 4 },
  category: "data",
  integrates: [{ id: "heatmap-calendar", name: "Heatmap Calendar" }],
  switchGroup: "special",
  data: LIFE_DATA["heatmap-cal"].cap,
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "year", label: vt("Năm (trống = năm nay)"), type: "number" },
    // #48 — Field số + Field ngày nằm ở Ô dữ liệu.
    ...sourceFields().filter((f) => f.key !== "dateProp"),
  ],
  render(el, inst, ctx) {
    const c = lifeConfig("heatmap-cal", inst.config);
    const year = Number(c.year) || new Date().getFullYear();
    const render = (window as { renderHeatmapCalendar?: (el: HTMLElement, data: unknown) => void }).renderHeatmapCalendar;
    const body = lifeCard(el, { title: str(c.title, vt("Hoạt động {year}", { year })), icon: "layout-grid", type: render ? "Heatmap Calendar" : vt("Bản đồ nhiệt"), sub: "", cls: "pdw-pheat" });
    const draw = (entries: { date: string; intensity: number }[]) => {
      if (!entries.length) return empty(body, vt("Chưa có bản ghi nào có ngày"));
      if (render) {
        try {
          render(body, { year, entries });
          return;
        } catch {
          body.empty(); // plugin lỗi → tự vẽ
        }
      }
      paintGrid(body, entries, year);
    };
    return bindItems(body, "heatmap-cal", c, ctx, () => empty(body, vt("Chưa gắn nguồn — bấm Sửa để chọn")), (items) => {
      const vp = toText(c.valueProp || "").trim();
      const dp = str(c.dateProp, "date");
      draw(heatEntries(items.map((it) => ({ day: itemDay(it, dp), value: vp ? readNum(it, vp) ?? undefined : undefined }))).filter((e) => e.date.startsWith(String(year))));
    });
  },
};

/* ---------- Nút lệnh plugin (Vault Pet, Periodic Notes, Templater, Daily notes) ---------- */
export const pluginCommandsWidget: WidgetDef = {
  type: "plugin-commands",
  title: vt("Nút lệnh plugin"),
  icon: "square-terminal",
  desc: vt("Nút bấm chạy lệnh của một plugin (Vault Pet, Periodic Notes, Templater…)"),
  defaultSize: { w: 3, h: 4 },
  category: "personal",
  integrates: Object.entries(COMMAND_PLUGINS).map(([id, name]) => ({ id, name })),
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text" },
    { key: "pluginId", label: "Plugin (id)", type: "select", options: Object.keys(COMMAND_PLUGINS) },
    { key: "only", label: vt("Chỉ hiện lệnh chứa chữ (phân cách phẩy, trống = tất cả)"), type: "text", placeholder: "open, today" },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const id = str(c.pluginId, "periodic-notes");
    const name = COMMAND_PLUGINS[id] || id;
    const body = lifeCard(el, { title: str(c.title, name), icon: "square-terminal", type: vt("Lệnh"), sub: "", cls: "pdw-pcmd" });
    if (!pluginOn(ctx.app, id)) return needPlugin(body, ctx.app, name);
    const cmds = (ctx.app as AnyApp).commands;
    const words = toText(c.only || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const list = commandsOf(cmds?.listCommands() ?? [], id).filter((x) => !words.length || words.some((w) => x.name.toLowerCase().includes(w)));
    if (!list.length) return empty(body, vt("Plugin chưa có lệnh nào khớp"));
    for (const cmd of list) {
      const row = h(body, "div", "display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:12.5px;cursor:pointer;border-radius:calc(6 * var(--pd-ru))", undefined, "pdw-pcmd-row");
      setIcon(h(row, "span", "display:inline-flex;color:var(--pd-accent)"), "play");
      row.appendText(commandLabel(cmd.name));
      row.onclick = () => cmds?.executeCommandById(cmd.id);
    }
  },
};

/* ---------- Tạo note từ mẫu (Templater) ---------- */
type TemplaterCore = { create_new_note_from_template?(t: TFile, folder?: TFolder | string, name?: string, open?: boolean): Promise<TFile | undefined> };

async function createFromTemplate(app: App, b: { label: string; template: string; folder: string }): Promise<void> {
  const tpl = app.vault.getAbstractFileByPath(normalizePath(b.template));
  if (!(tpl instanceof TFile)) return void new Notice(vt("Không thấy mẫu: {template}", { template: b.template }));
  const name = newNoteName(b.label, todayLocalYmd());
  const core = (app as AnyApp & { plugins?: { plugins?: Record<string, { templater?: TemplaterCore }> } }).plugins?.plugins?.["templater-obsidian"]?.templater;
  let file: TFile | undefined;
  if (pluginState(app, "templater-obsidian") === "on" && core?.create_new_note_from_template) {
    // open=false: để Templater tự mở thì nó thay chính tab dashboard (Hearth gặp đúng lỗi này).
    file = await core.create_new_note_from_template(tpl, b.folder || undefined, name, false);
  } else {
    const folder = b.folder ? normalizePath(b.folder) : "";
    if (folder && !app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
    const base = folder ? `${folder}/${name}` : name;
    let path = `${base}.md`;
    for (let i = 1; app.vault.getAbstractFileByPath(path); i++) path = `${base} ${i}.md`; // không đè note đã có
    file = await app.vault.create(path, await app.vault.cachedRead(tpl));
  }
  if (file) await app.workspace.getLeaf("tab").openFile(file);
}

export const templateButtonsWidget: WidgetDef = {
  type: "template-buttons",
  title: vt("Tạo note từ mẫu"),
  icon: "file-plus",
  desc: vt("Mỗi nút tạo một note từ một mẫu cố định — dùng Templater nếu bật, không thì chép nội dung mẫu"),
  defaultSize: { w: 3, h: 3 },
  category: "personal",
  integrates: [{ id: "templater-obsidian", name: "Templater" }],
  fields: [
    { key: "title", label: vt("Tiêu đề"), type: "text", placeholder: vt("Tạo nhanh") },
    { key: "buttons", label: vt("Mỗi dòng: Nhãn | đường/dẫn/mẫu.md | Thư mục đích"), type: "textarea", placeholder: vt("Họp | Templates/hop.md | Meetings") },
  ],
  render(el, inst, ctx) {
    const c = inst.config;
    const templater = pluginState(ctx.app, "templater-obsidian") === "on";
    const body = lifeCard(el, { title: str(c.title, vt("Tạo nhanh")), icon: "file-plus", type: templater ? "Templater" : "Template", sub: "", cls: "pdw-ptpl" });
    const buttons = parseTemplateButtons(c.buttons);
    if (!buttons.length) return empty(body, vt("Chưa có mẫu — bấm Sửa để thêm"));
    for (const b of buttons) {
      const row = h(body, "div", "display:flex;align-items:center;gap:8px;padding:6px 4px;font-size:12.5px;cursor:pointer;border-radius:calc(6 * var(--pd-ru))", undefined, "pdw-pcmd-row");
      setIcon(h(row, "span", "display:inline-flex;color:var(--pd-accent)"), "plus");
      row.appendText(b.label);
      row.onclick = () => void createFromTemplate(ctx.app, b).catch((e) => {
        console.error("[PieDashboard] template-buttons", e);
        new Notice(vt("Tạo note từ mẫu lỗi — xem console"));
      });
    }
  },
};

export const integrationPackWidgets: WidgetDef[] = [pluginSearchWidget, pluginBlockWidget, heatmapCalWidget, pluginCommandsWidget, templateButtonsWidget, pluginViewWidget];
