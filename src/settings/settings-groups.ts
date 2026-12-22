// Các màn Chung, Bố cục, Tích hợp, Hiệu năng, Riêng tư của Cài đặt kiểu B.
import { FuzzySuggestModal, Notice, TFile, normalizePath, type App } from "obsidian";
import { setOffline } from "../data/net-gate";
import { toLocalYmd } from "../data/local-date";
import { getPrefs, type OpenNotesIn } from "../prefs";
import { STATE_LABEL, pluginState } from "../widgets/plugin-status";
import { baseTheme, type SettingsCtx } from "./settings-context";
import { badge, button, card, chip, grid, label, miniWindow, toggle } from "./settings-ui";
import { vt } from "../i18n";

export function renderHome(host: HTMLElement, ctx: SettingsCtx): void {
  const s = ctx.settings();
  const accent = baseTheme(s).accent;
  label(host, vt("Dashboard nhà"));
  const home = ctx.store.getAll().find((d) => d.id === s.homeDashboardId);
  const row = host.createDiv({ cls: "pds-homerow" });
  const mm = row.createDiv({ cls: "pds-mm" });
  mm.style.setProperty("--c", accent);
  for (let i = 0; i < 5; i++) mm.createEl("i");
  const txt = row.createDiv();
  txt.createEl("b", { text: home?.name ?? vt("Dashboard đang mở") });
  txt.createEl("small", { text: home ? vt("Luôn mở dashboard này") : vt("Mở lại dashboard xem gần nhất") });
  button(row, vt("Đổi…"), () => new HomePicker(ctx.app, [{ id: undefined, name: vt("Dashboard đang mở") }, ...ctx.store.getAll()], async (id) => {
    await ctx.update({ homeDashboardId: id });
    ctx.rerender();
  }).open());

  label(host, vt("Khi nào mở"));
  const g2 = grid(host, 2);
  const when = (key: "homeOnStartup" | "homeReplaceNewTab", title: string, desc: string) => {
    const on = !!s[key];
    const c = card(g2, { on, cls: "has-tr" });
    miniWindow(c, on ? 6 : 0);
    c.createEl("h4", { text: title });
    c.createEl("p", { text: desc });
    toggle(c.createSpan({ cls: "pds-tr" }), on, async (v) => { await ctx.update({ [key]: v }); ctx.rerender(); }, title);
  };
  when("homeOnStartup", vt("Khi mở Obsidian"), vt("Dashboard nhà hiện ngay khi khởi động."));
  when("homeReplaceNewTab", vt("Khi mở tab mới"), vt("Tab trống thành dashboard nhà. Tắt plugin màn hình nhà khác (vd Hearth) để hai bên không giành tab."));

  label(host, vt("Thư mục lưu"));
  const f = card(host, { cls: "pds-folder" });
  f.createSpan({ cls: "pds-mu", text: "vault /" });
  const input = f.createEl("input", { cls: "pds-in", type: "text", attr: { placeholder: "Pie Dashboard", "aria-label": vt("Thư mục lưu dashboard") } });
  input.value = s.dashboardFolder ?? "";
  input.onchange = () => void ctx.update({ dashboardFolder: input.value.trim() });
  f.createSpan({ cls: "pds-fa", text: vt("{n} dashboard", { n: ctx.store.getAll().length }) });
  host.createEl("p", { cls: "pds-hint", text: vt("Dashboard mới tạo ở thư mục này. File đã có thì di chuyển đi đâu cũng được.") });
}

const OPENS: Array<[OpenNotesIn, string, string]> = [
  ["same", vt("Tab này"), "is-same"], ["tab", vt("Tab mới"), "is-tab"], ["split", vt("Chia đôi"), "is-split"],
];

export function renderLayout(host: HTMLElement, ctx: SettingsCtx): void {
  const p = getPrefs();
  const MAX = 2000;
  label(host, vt("Bề rộng màn hình · kéo hai mốc"));
  const ruler = host.createDiv({ cls: "pds-ruler" });
  const zones = ruler.createDiv({ cls: "pds-zones" });
  const zone = (name: string, sub: string, cols: number) => {
    const z = zones.createDiv({ cls: "pds-z" });
    const gl = z.createSpan({ cls: "pds-gl" });
    for (let i = 0; i < cols; i++) gl.createEl("i");
    z.createEl("b", { text: name });
    if (sub) z.createSpan({ text: sub });
    return z;
  };
  const z1 = zone(vt("Một cột"), "", 1), z2 = zone(vt("Vừa"), vt("thẻ hẹp nới đôi"), 2);
  zone(vt("Đầy đủ"), vt("12 cột"), 4);
  const ticks = ruler.createDiv({ cls: "pds-ticks" });
  const [, t1, t2] = ["0", "", "", `${MAX}px`].map((x) => ticks.createSpan({ text: x }));
  ticks.lastElementChild!.addClass("is-end");
  let narrow = p.narrowPx, medium = p.mediumPx;
  const paint = () => {
    z1.style.width = `${(narrow / MAX) * 100}%`;
    z2.style.width = `${((medium - narrow) / MAX) * 100}%`;
    t1.setText(`${narrow}px`); t1.style.left = `${(narrow / MAX) * 100}%`;
    t2.setText(`${medium}px`); t2.style.left = `${(medium / MAX) * 100}%`;
  };
  const slider = (which: "narrow" | "medium") => {
    const r = ruler.createEl("input", { type: "range", attr: { min: 0, max: MAX, step: 20, "aria-label": which === "narrow" ? vt("Màn hẹp dưới") : vt("Màn vừa dưới") } });
    r.value = String(which === "narrow" ? narrow : medium);
    r.oninput = () => {
      const x = Number(r.value);
      if (which === "narrow") narrow = Math.max(300, Math.min(x, medium - 100));
      else medium = Math.max(narrow + 100, Math.max(600, x));
      r.value = String(which === "narrow" ? narrow : medium);
      paint();
    };
    r.onchange = () => void ctx.update({ narrowPx: narrow, mediumPx: medium });
  };
  slider("narrow");
  slider("medium");
  paint();

  label(host, vt("Mở note từ widget"));
  const g = grid(host, 3);
  for (const [v, name, cls] of OPENS) {
    const c = card(g, { on: p.openNotesIn === v, pick: async () => { await ctx.update({ openNotesIn: v }); ctx.rerender(); } });
    miniWindow(c, v === "split" ? 2 : 1, cls);
    c.createEl("h4", { text: name });
  }
}

export function renderIntegrations(host: HTMLElement, ctx: SettingsCtx): void {
  const byPlugin = new Map<string, { name: string; widgets: string[] }>();
  for (const def of ctx.plugin.widgetDefs()) {
    for (const it of def.integrates ?? []) {
      const row = byPlugin.get(it.id) ?? { name: it.name, widgets: [] };
      row.widgets.push(def.title);
      byPlugin.set(it.id, row);
    }
  }
  if (!byPlugin.size) { host.createEl("p", { cls: "pds-hint", text: vt("Chưa có widget nào đọc plugin khác.") }); return; }
  const g = grid(host, 2);
  for (const [id, row] of byPlugin) {
    const st = pluginState(ctx.app, id);
    const c = card(g, {});
    const head = c.createDiv({ cls: "pds-cn" });
    badge(head, row.name, "var(--pd-accent, var(--interactive-accent))");
    const tx = head.createDiv({ cls: "pds-grow" });
    tx.createEl("h4", { text: row.name });
    chip(tx.createEl("p"), STATE_LABEL[st], st === "on" ? "ok" : "warn");
    const used = c.createDiv({ cls: "pds-used" });
    for (const w of row.widgets) used.createSpan({ text: w });
  }
}

export function renderPerf(host: HTMLElement, ctx: SettingsCtx): void {
  const p = getPrefs();
  const g = grid(host, 2);
  const tile = (key: "liveRefresh" | "pauseAnimHidden", title: string, desc: string, level: number, meterLabel: string) => {
    const on = p[key];
    const c = card(g, { title, desc, on, cls: "has-tr" });
    toggle(c.createSpan({ cls: "pds-tr" }), on, async (v) => { await ctx.update({ [key]: v }); ctx.rerender(); }, title);
    const m = c.createDiv({ cls: "pds-meter" });
    for (let i = 1; i <= 5; i++) m.createEl("i", { cls: i <= level ? "is-f" : "" });
    c.createEl("p", { cls: "pds-fa", text: meterLabel });
  };
  tile("liveRefresh", vt("Tự cập nhật khi note đổi"), vt("Widget vẽ lại ngay khi note nguồn thay đổi. Tắt nếu vault rất lớn, khi đó mở lại dashboard để cập nhật."), 4, vt("Mức dùng máy khi bật"));
  tile("pauseAnimHidden", vt("Dừng hoạt ảnh khi tab ẩn"), vt("Đồng hồ, lịch và các ô tự chạy ngừng khi không nhìn. Bộ đếm giờ vẫn tính đúng."), 1, vt("Mức dùng máy khi bật"));
}

const BLOCKED = [vt("Thời tiết"), vt("Tỷ giá"), "Wikipedia", "NocoDB, Sheets…", vt("Ảnh URL ngoài"), vt("Nhúng web")];

export function renderPrivacy(host: HTMLElement, ctx: SettingsCtx): void {
  const off = ctx.settings().offline === true;
  const sh = card(host, { on: off, cls: "pds-shield" });
  sh.createDiv({ cls: "pds-sh" }).createSpan({ cls: "pds-sh-ic" });
  const tx = sh.createDiv({ cls: "pds-grow" });
  tx.createEl("h4", { text: off ? vt("Đang chặn mọi kết nối mạng") : vt("Không ra mạng") });
  tx.createEl("p", { text: off ? vt("Plugin không gửi gì ra ngoài. Dữ liệu chỉ đọc từ vault.") : vt("Bật để chặn mọi lệnh gọi mạng của plugin. Dữ liệu trong vault vẫn chạy.") });
  const blk = tx.createDiv({ cls: "pds-blk" });
  for (const b of BLOCKED) blk.createSpan({ text: b }).prepend(createEl("i"));
  toggle(sh, off, async (v) => { setOffline(v); await ctx.update({ offline: v }); ctx.rerender(); }, vt("Không ra mạng"));

  label(host, vt("Sao lưu"));
  const bk = card(host, { cls: "pds-backup" });
  const t2 = bk.createDiv({ cls: "pds-grow" });
  t2.createEl("h4", { text: vt("Toàn bộ cài đặt và dashboard") });
  t2.createEl("p", { text: vt("{length} dashboard · {v1} Entity · {v2} View. Không gồm token kết nối.", { length: ctx.store.getAll().length, v1: ctx.store.getCollections().length, v2: ctx.store.getViews().length }) });
  button(bk, vt("Xuất"), () => void exportBackup(ctx), { icon: "download" });
  button(bk, vt("Nhập"), () => new JsonPicker(ctx.app, (f) => void importBackup(ctx, f)).open(), { icon: "upload" });
}

async function exportBackup(ctx: SettingsCtx): Promise<void> {
  try {
    const folder = (ctx.settings().dashboardFolder || "Pie Dashboard").trim();
    if (!ctx.app.vault.getAbstractFileByPath(folder)) await ctx.app.vault.createFolder(folder);
    const day = toLocalYmd(new Date());
    let path = normalizePath(vt("{folder}/Sao lưu Pie Dashboard {day}.json", { folder, day }));
    for (let i = 2; ctx.app.vault.getAbstractFileByPath(path); i++) path = normalizePath(vt("{folder}/Sao lưu Pie Dashboard {day} {i}.json", { folder, day, i }));
    await ctx.app.vault.create(path, JSON.stringify(ctx.store.exportBackup(), null, 2));
    new Notice(vt("Đã sao lưu vào {path}", { path }));
  } catch (e) {
    new Notice(vt("Không sao lưu được: {message}", { message: (e as Error).message }));
  }
}

async function importBackup(ctx: SettingsCtx, f: TFile): Promise<void> {
  try {
    const n = await ctx.store.restoreBackup(JSON.parse(await ctx.app.vault.read(f)));
    new Notice(n ? vt("Đã thêm {n} dashboard từ bản sao lưu", { n }) : vt("Mọi dashboard trong bản sao lưu đã có sẵn, không thêm gì"));
    ctx.rerender();
  } catch (e) {
    new Notice(vt("Không nhập được: {message}", { message: (e as Error).message }));
  }
}

class JsonPicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private onPick: (f: TFile) => void) {
    super(app);
    this.setPlaceholder(vt("Chọn file sao lưu .json…"));
  }
  getItems(): TFile[] { return this.app.vault.getFiles().filter((f) => f.extension === "json"); }
  getItemText(f: TFile): string { return f.path; }
  onChooseItem(f: TFile): void { this.onPick(f); }
}

class HomePicker extends FuzzySuggestModal<{ id?: string; name: string }> {
  constructor(app: App, private items: Array<{ id?: string; name: string }>, private onPick: (id: string | undefined) => void | Promise<void>) {
    super(app);
    this.setPlaceholder(vt("Tìm dashboard…"));
  }
  getItems(): Array<{ id?: string; name: string }> { return this.items; }
  getItemText(d: { name: string }): string { return d.name; }
  onChooseItem(d: { id?: string }): void { void this.onPick(d.id); }
}
