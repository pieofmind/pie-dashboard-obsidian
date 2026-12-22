// ADR-0008 — nối DashboardStore với note `.md` trong vault: migrate data.json cũ → file, quét file lúc
// khởi động, nghe file đổi/xoá/đổi tên, và ghi dashboard đã đổi ra file (DashboardFileBackend).

import { Notice, Plugin, TAbstractFile, TFile, normalizePath } from "obsidian";
import { DATA_VERSION, DEFAULT_SETTINGS, DashboardDef, PluginData } from "./types";
import { DashboardFileBackend, DashboardStore, FileDashboardInput } from "./store";
import { at } from "./data/json-read";
import {
  DASHBOARD_FILE_KEY,
  dashboardFileVersion,
  dashboardLayers,
  hasDashboardFrontmatter,
  mergeFrontmatter,
  parseDashboardFile,
  serializeDashboardFile,
} from "./dashboard-file";
import { vt } from "./i18n";

/** File đã biết của một dashboard. */
interface KnownFile {
  path: string;
  /** Nội dung ta sinh ra cho trạng thái đã lưu — so với bản mới để biết dashboard có đổi không. */
  text: string;
  /** Nội dung thật lần cuối ta ghi/đọc trên đĩa (đã gộp frontmatter lạ) — để nhận ra echo của chính mình. */
  disk: string;
  name: string;
  /** Vài lần ghi gần nhất của chính plugin: sự kiện "changed" của lần ghi trước có thể về SAU lần ghi kế tiếp. */
  recent?: string[];
}

/** Số lần ghi gần nhất còn nhận là tiếng vọng của chính plugin. */
const ECHO_MEMORY = 5;

/** JSON với key đã sắp xếp — so sánh hai object không phụ thuộc thứ tự key. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v
  );
}

/** Tên file an toàn trên mọi nền tảng từ tên dashboard. */
function safeBaseName(name: string): string {
  return name.replace(/[\\/:*?"<>|#^[\]]/g, "-").trim() || "Dashboard";
}

/** Đồng bộ dashboard ↔ file `.md` (ADR-0008). */
export class DashboardFileSync implements DashboardFileBackend {
  /** dashboardId → file. */
  private known = new Map<string, KnownFile>();
  /** Có người ngoài (agent, Sync, sửa tay) đổi file dashboard — plugin kiểm lại dashboard. */
  onExternalChange?: () => void;
  /** Chuỗi ghi tuần tự — hai flush chồng nhau sẽ tạo file trùng. */
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private plugin: Plugin,
    private store: DashboardStore,
    private validWidgetTypes: () => string[]
  ) {}

  private get app() {
    return this.plugin.app;
  }

  /** id dashboard của file ở `path` (nếu là file dashboard đã nạp). */
  dashboardIdForPath(path: string): string | undefined {
    for (const [id, k] of this.known) if (k.path === path) return id;
    return undefined;
  }

  /** Gọi trong onLayoutReady: migrate (nếu cần) → quét file → bắt đầu nghe vault. */
  async start(): Promise<void> {
    if (!this.store.isFileMode() && !(await this.migrateLegacy())) return;
    this.store.attachFileBackend(this);
    await this.scanAll();
    this.plugin.registerEvent(
      this.app.metadataCache.on("changed", (file, data) => void this.guard(() => this.onChanged(file, data)))
    );
    this.plugin.registerEvent(this.app.vault.on("delete", (file) => void this.guard(() => this.onDeleted(file))));
    this.plugin.registerEvent(this.app.vault.on("rename", (file, oldPath) => this.onRenamed(file, oldPath)));
  }

  /** DashboardFileBackend — ghi dashboard đổi, trash file của dashboard đã xoá. Tuần tự hoá qua chain. */
  flush(data: PluginData): Promise<void> {
    const run = this.chain.then(() => this.flushNow(data));
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async guard(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      console.error("[PieDashboard] dashboard file sync failed", err);
    }
  }

  private folder(): string {
    const raw = this.store.getSettings().dashboardFolder ?? DEFAULT_SETTINGS.dashboardFolder ?? "";
    const folder = normalizePath(raw.trim() || "/");
    return folder === "/" ? "" : folder;
  }

  private textFor(dashboard: DashboardDef): string {
    return serializeDashboardFile({
      dashboard,
      ...dashboardLayers(dashboard, this.store.getCollections(), this.store.getViews(), this.store.getRelations()),
    });
  }

  /** Coi trạng thái hiện tại là đã nằm trên đĩa — tránh ghi lại file vừa đọc (không lan sang file khác). */
  private rememberAll(except?: Set<string>): void {
    for (const d of this.store.getAll()) {
      const k = this.known.get(d.id);
      if (!k || except?.has(d.id)) continue;
      k.text = this.textFor(d);
      k.name = d.name;
    }
  }

  private async ensureFolder(dir: string): Promise<void> {
    if (dir && !this.app.vault.getAbstractFileByPath(dir)) await this.app.vault.createFolder(dir);
  }

  /** Đường dẫn chưa ai dùng cho tên dashboard trong `dir`; `own` = file hiện tại được phép giữ tên. */
  private uniquePath(name: string, dir: string, own?: string): string {
    const base = safeBaseName(name);
    for (let n = 1; ; n++) {
      const path = normalizePath(`${dir ? dir + "/" : ""}${base}${n > 1 ? " " + n : ""}.md`);
      const hit = this.app.vault.getAbstractFileByPath(path);
      if (!hit || hit.path === own) return path;
    }
  }

  private fileAt(path: string): TFile | null {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof TFile ? f : null;
  }

  private async flushNow(data: PluginData): Promise<void> {
    for (const d of data.dashboards) {
      const text = this.textFor(d);
      const k = this.known.get(d.id);
      try {
        if (!k) {
          const dir = this.folder();
          await this.ensureFolder(dir);
          const path = this.uniquePath(d.name, dir);
          this.known.set(d.id, { path, text, disk: text, name: d.name });
          await this.app.vault.create(path, text);
          continue;
        }
        if (k.text !== text) {
          const file = this.fileAt(k.path);
          const onDisk = file ? await this.app.vault.read(file) : null;
          // File bị sửa từ ngoài mà onChanged chưa kịp nạp → ghi lúc này sẽ đè mất bản sửa đó; để onChanged nạp.
          if (onDisk !== null && onDisk !== k.disk && onDisk !== k.text) continue;
          const out = onDisk !== null ? mergeFrontmatter(text, onDisk) : text;
          k.text = text;
          k.disk = out; // đặt TRƯỚC khi ghi để sự kiện "changed" của chính mình bị bỏ qua
          k.recent = [out, ...(k.recent ?? [])].slice(0, ECHO_MEMORY);
          if (file) await this.app.vault.modify(file, out);
          else await this.app.vault.create(k.path, out);
        }
        if (k.name !== d.name) {
          k.name = d.name;
          const file = this.fileAt(k.path);
          const dir = file?.parent?.path === "/" ? "" : file?.parent?.path ?? this.folder();
          const target = this.uniquePath(d.name, dir, k.path);
          if (file && target !== k.path) await this.app.fileManager.renameFile(file, target);
        }
      } catch (err) {
        if (k) k.text = ""; // lần flush sau thử ghi lại
        console.error(vt("[PieDashboard] ghi file dashboard lỗi"), d.name, err);
        new Notice(vt("Pie Dashboard: không ghi được file của dashboard \"{name}\".", { name: d.name }));
      }
    }
    const alive = new Set(data.dashboards.map((d) => d.id));
    for (const [id, k] of [...this.known]) {
      if (alive.has(id)) continue;
      this.known.delete(id);
      const file = this.fileAt(k.path);
      if (file) await this.app.fileManager.trashFile(file);
    }
  }

  /** Mọi note là file dashboard: trong thư mục cấu hình, hoặc có frontmatter `pie-dashboard` ở bất kỳ đâu. */
  private candidateFiles(): TFile[] {
    const folder = this.folder();
    return this.app.vault.getMarkdownFiles().filter(
      (f) =>
        (folder && f.path.startsWith(folder + "/")) ||
        this.app.metadataCache.getFileCache(f)?.frontmatter?.[DASHBOARD_FILE_KEY] !== undefined
    );
  }

  private async scanAll(): Promise<void> {
    const inputs: FileDashboardInput[] = [];
    const rewrite = new Set<string>();
    const broken: string[] = [];
    const outdated = new Map<string, { path: string; text: string }>(); // dashboardId → file bản cũ cần ghi lại
    this.known.clear();
    // Không gian id Entity chung: file bản cũ migrate thấy Entity của registry và mọi file đã đọc trước nó (#32).
    let registry = this.store.getCollections();
    for (const file of this.candidateFiles()) {
      const text = await this.app.vault.read(file);
      const bundle = parseDashboardFile(text, this.validWidgetTypes(), registry);
      if (!bundle) {
        if (hasDashboardFrontmatter(text)) broken.push(file.path);
        continue;
      }
      let dashboard = bundle.dashboard;
      // id trống hoặc trùng (file bị copy) → cấp id mới và ghi lại file
      if (!dashboard.id || this.known.has(dashboard.id)) {
        dashboard = { ...dashboard, id: DashboardStore.newDashboard(dashboard.name).id };
        rewrite.add(dashboard.id);
      }
      this.known.set(dashboard.id, { path: file.path, text, disk: text, name: dashboard.name });
      inputs.push({ dashboard, collections: bundle.collections, views: bundle.views });
      const ids = new Set(bundle.collections.map((c) => c.id));
      registry = [...registry.filter((c) => !ids.has(c.id)), ...bundle.collections];
      const version = dashboardFileVersion(text);
      if (version !== undefined && version < DATA_VERSION) outdated.set(dashboard.id, { path: file.path, text });
    }
    // File bản cũ đã migrate trong bộ nhớ → sao lưu nguyên văn rồi mới ghi lại. Sao lưu lỗi → KHÔNG nhận các file đó
    // phiên này (nhận rồi thì lần sửa sau trên giao diện sẽ ghi đè file gốc không có bản sao).
    if (outdated.size) {
      if (await this.backupOutdatedFiles([...outdated.values()])) for (const id of outdated.keys()) rewrite.add(id);
      else {
        for (const id of outdated.keys()) this.known.delete(id);
        inputs.splice(0, inputs.length, ...inputs.filter((i) => !outdated.has(i.dashboard.id)));
      }
    }
    // Thứ tự liệt kê file của vault không ổn định → sắp theo tên cho switcher nhất quán giữa các lần mở.
    inputs.sort((a, b) => a.dashboard.name.localeCompare(b.dashboard.name, "vi"));
    this.store.applyFileDashboards(inputs, true);
    this.rememberAll(rewrite);
    await this.store.save();
    if (broken.length) {
      console.warn(vt("[PieDashboard] file dashboard không đọc được"), broken);
      new Notice(vt("Pie Dashboard: {length} file dashboard hỏng JSON, đã bỏ qua: {v1}", { length: broken.length, v1: broken.join(", ") }), 10000);
    }
  }

  /** Nội dung này là do chính plugin vừa ghi (kể cả lần ghi trước, sự kiện về muộn) → không nạp lại. */
  isOwnEcho(dashboardId: string, data: string): boolean {
    const k = this.known.get(dashboardId);
    return !!k && (k.disk === data || k.text === data || (k.recent ?? []).includes(data));
  }

  private async onChanged(file: TFile, data: string): Promise<void> {
    if (file.extension !== "md") return;
    const ownerId = this.dashboardIdForPath(file.path);
    const owner = ownerId ? this.known.get(ownerId) : undefined;
    if (ownerId && this.isOwnEcho(ownerId, data)) return; // echo của chính mình
    const bundle = parseDashboardFile(data, this.validWidgetTypes(), this.store.getCollections());
    if (!bundle) {
      if (owner && hasDashboardFrontmatter(data)) {
        new Notice(vt("Pie Dashboard: file \"{path}\" hỏng JSON — vẫn giữ bản đang mở. Sửa lại file để cập nhật.", { path: file.path }));
      }
      return;
    }
    // #32 — file bản cũ tới sau khởi động: sao lưu nguyên văn trước khi nhận (nhận = có thể bị ghi lại bản mới).
    const version = dashboardFileVersion(data);
    if (version !== undefined && version < DATA_VERSION && !(await this.backupOutdatedFiles([{ path: file.path, text: data }]))) return;
    let dashboard = bundle.dashboard;
    const rewrite = new Set<string>();
    // File đã thuộc một dashboard mà bản mới thiếu id (bộ cài --force, agent viết lại cả file) → vẫn là
    // dashboard đó; không thì nó bị coi là dashboard mới và dashboard đang mở biến mất.
    if (!dashboard.id && ownerId) {
      dashboard = { ...dashboard, id: ownerId };
      rewrite.add(ownerId);
    } else if (!dashboard.id || (this.known.has(dashboard.id) && dashboard.id !== ownerId)) {
      dashboard = { ...dashboard, id: DashboardStore.newDashboard(dashboard.name).id };
      rewrite.add(dashboard.id);
    }
    if (ownerId && ownerId !== dashboard.id) {
      this.known.delete(ownerId);
      this.store.removeFileDashboard(ownerId);
    }
    this.known.set(dashboard.id, { path: file.path, text: data, disk: data, name: dashboard.name });
    this.store.applyFileDashboards([{ dashboard, collections: bundle.collections, views: bundle.views }]);
    this.rememberAll(rewrite);
    await this.store.save();
    this.onExternalChange?.();
  }

  private async onDeleted(file: TAbstractFile): Promise<void> {
    const id = this.dashboardIdForPath(file.path);
    if (!id) return;
    this.known.delete(id);
    this.store.removeFileDashboard(id);
    await this.store.save();
  }

  private onRenamed(file: TAbstractFile, oldPath: string): void {
    const id = this.dashboardIdForPath(oldPath);
    const k = id ? this.known.get(id) : undefined;
    if (k) k.path = file.path;
  }

  /**
   * Chuyển dashboard trong data.json ra file: ghi từng file, ĐỌC LẠI và so khớp từng cái, rồi mới backup
   * data.json và bật chế độ file. Hỏng bất kỳ bước nào → trash các file vừa tạo, giữ chế độ cũ.
   */
  private async migrateLegacy(): Promise<boolean> {
    const legacy = this.store.getAll();
    const created: TFile[] = [];
    try {
      const dir = this.folder();
      await this.ensureFolder(dir);
      for (const d of legacy) {
        const layers = dashboardLayers(d, this.store.getCollections(), this.store.getViews(), this.store.getRelations());
        const text = serializeDashboardFile({ dashboard: d, ...layers });
        const path = this.uniquePath(d.name, dir);
        const file = await this.app.vault.create(path, text);
        created.push(file);
        const back = parseDashboardFile(await this.app.vault.read(file), this.validWidgetTypes());
        const expected = { dashboard: d, collections: layers.collections, views: layers.views };
        const got = back && { dashboard: back.dashboard, collections: back.collections, views: back.views };
        if (stableStringify(got) !== stableStringify(expected)) {
          throw new Error(vt("đọc lại file không khớp dashboard \"{name}\" ({path})", { name: d.name, path }));
        }
        this.known.set(d.id, { path, text, disk: text, name: d.name });
      }
      await this.backupLegacyData();
      this.store.attachFileBackend(this);
      await this.store.enableFileMode();
      if (legacy.length) {
        new Notice(vt("Pie Dashboard: đã chuyển {length} dashboard thành file trong \"{v1}\".", { length: legacy.length, v1: dir || "/" }), 8000);
      }
      return true;
    } catch (err) {
      console.error(vt("[PieDashboard] migrate dashboard → file thất bại"), err);
      for (const file of created) await this.app.fileManager.trashFile(file).catch(() => undefined);
      this.known.clear();
      new Notice(vt("Pie Dashboard: chưa chuyển được dashboard sang file — vẫn dùng data.json. Xem console."), 10000);
      return false;
    }
  }

  /**
   * #32 — chép nguyên văn file dashboard bản cũ vào `dashboard-files.pre-v<DATA_VERSION>.bak.json` (thư mục plugin,
   * KHÔNG phải `.md` trong vault — bản sao `.md` sẽ bị nhận là dashboard trùng). Không ghi đè mục đã sao lưu.
   * Trả false khi không sao lưu được — người gọi KHÔNG ghi lại file.
   */
  private async backupOutdatedFiles(entries: Array<{ path: string; text: string }>): Promise<boolean> {
    try {
      const adapter = this.app.vault.adapter;
      const path = `${this.app.vault.configDir}/plugins/${this.plugin.manifest.id}/dashboard-files.pre-v${DATA_VERSION}.bak.json`;
      const prev: unknown = (await adapter.exists(path)) ? JSON.parse(await adapter.read(path)) : null;
      const files: Record<string, string> = { ...((at(prev, "files") ?? {}) as Record<string, string>) };
      for (const e of entries) {
        // Cùng đường dẫn mà nội dung khác (file bản cũ tới lại sau) → mục mới `path#n`, không ghi đè mục cũ.
        if (Object.values(files).includes(e.text)) continue;
        let key = e.path;
        for (let n = 2; key in files; n++) key = `${e.path}#${n}`;
        files[key] = e.text;
      }
      await adapter.write(path, JSON.stringify({ version: DATA_VERSION, files }, null, 2));
      return true;
    } catch (err) {
      console.error(vt("[PieDashboard] không sao lưu được file dashboard trước migration — giữ nguyên file"), err);
      new Notice(vt("Pie Dashboard: không sao lưu được file dashboard bản cũ, chưa ghi bản đã chuyển đổi. Xem console."), 10000);
      return false;
    }
  }

  /** Chép data.json gốc sang data.json.pre-files.bak trước khi bỏ mảng dashboards khỏi nó. */
  private async backupLegacyData(): Promise<void> {
    const adapter = this.app.vault.adapter;
    const dir = `${this.app.vault.configDir}/plugins/${this.plugin.manifest.id}`;
    const dataPath = `${dir}/data.json`;
    if (!(await adapter.exists(dataPath))) return;
    await adapter.write(`${dir}/data.json.pre-files.bak`, await adapter.read(dataPath));
  }
}
