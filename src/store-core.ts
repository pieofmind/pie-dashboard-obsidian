import { Notice, Plugin } from "obsidian";
import { setPrefs } from "./prefs";
import { CollectionDef, DashboardDef, DATA_VERSION, DEFAULT_SETTINGS, PluginData, PluginSettings, SavedViewDef, SavedDashboardTemplate, WidgetInstance } from "./types";
import { defaultDashboardSeed } from "./templates/builtin-templates";
import { slotFor } from "./data/label-colors";
import { type EditHistory } from "./edit-history";
import { knownEntityIds } from "./data/dashboard-entities";
import { at } from "./data/json-read";
import { migrate } from "./store-migrate";
import { vt } from "./i18n";

/** ADR-0008 — đầu ghi dashboard ra file `.md`; DashboardFileSync cài. Không gắn = chế độ data.json cũ. */
export interface DashboardFileBackend {
  /** Ghi các dashboard đã đổi ra file, trash file của dashboard đã xoá. */
  flush(data: PluginData): Promise<void>;
}

/** Một dashboard nạp từ file: dashboard + Entity/View đi kèm (file thắng registry khi nạp). */
export interface FileDashboardInput {
  dashboard: DashboardDef;
  collections: CollectionDef[];
  views: SavedViewDef[];
}

/**
 * Store: đọc/ghi layout (data.json) qua Plugin.loadData/saveData.
 * Cập nhật theo kiểu bất biến — luôn trả object mới, không mutate tại chỗ.
 */
export class StoreCore {
  protected data: PluginData;
  /** true khi đã backup data.json → data.json.bak trong phiên hiện tại (tránh copy lặp mỗi persist). */
  protected backedUpThisSession = false;
  /** true khi phát hiện data.json hỏng mà KHÔNG có backup hợp lệ → chặn MỌI ghi đè để bảo toàn file. */
  protected degraded = false;
  /**
   * S15.4 (AD-5) — danh sách widget.type hợp lệ (từ registry đang chạy), dùng để lọc template/
   * dashboard nhập vào tại importTemplate/importDashboard. undefined = chưa được nối (main.ts
   * gọi setValidWidgetTypes() sau khi dựng registry) → KHÔNG lọc theo type, chỉ lọc field lạ/toạ độ
   * (back-compat cho test/caller cũ chưa nối registry).
   */
  protected validWidgetTypes?: Set<string>;
  /** ADR-0008 — đầu ghi file dashboard (chỉ có ở chế độ "files" sau khi sync khởi động). */
  protected files?: DashboardFileBackend;
  /** Nghe thay đổi đến từ NGOÀI UI (file dashboard sửa/xoá trên đĩa) để view render lại. */
  protected listeners = new Set<() => void>();
  /** #67 — ngăn xếp Undo/redo theo dashboard, CHỈ có khi dashboard đang ở Edit mode (chỉ trong bộ nhớ). */
  protected editHistory = new Map<string, EditHistory<WidgetInstance[]>>();

  constructor(protected plugin: Plugin) {
    this.data = StoreCore.empty();
  }

  /** Nối danh sách widget.type hợp lệ (registry đang chạy) — gọi 1 lần từ main.ts sau khi dựng registry. */
  setValidWidgetTypes(types: Iterable<string>): void {
    this.validWidgetTypes = new Set(types);
  }

  static empty(): PluginData {
    return {
      version: DATA_VERSION,
      dashboards: [],
      activeDashboardId: null,
      collections: [],
      views: [],
      customTemplates: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  }

  /** true khi dashboards sống trong file `.md` (ADR-0008). */
  /** Phiên không lưu được xuống đĩa (sao lưu/khôi phục lỗi). */
  isDegraded(): boolean {
    return this.degraded;
  }

  isFileMode(): boolean {
    return this.data.dashboardStorage === "files";
  }

  /** Gắn đầu ghi file — gọi bởi DashboardFileSync. */
  attachFileBackend(backend: DashboardFileBackend): void {
    this.files = backend;
  }

  /** Bật chế độ file sau khi migration đã ghi + đọc lại khớp mọi dashboard; persist làm data.json bỏ mảng dashboards. */
  async enableFileMode(): Promise<void> {
    this.data = { ...this.data, dashboardStorage: "files" };
    await this.persist();
  }

  /** Đăng ký nghe thay đổi từ file; trả hàm huỷ. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * #45 — ô Phân loại của `label` trên dashboard (Màu theo nhãn). Nhãn mới được ghi IM LẶNG: không emitChange
   * (tránh vòng vẽ lại, vì chính lúc vẽ mới gặp nhãn mới); chỉ nhãn mới mới ghi đĩa, vẽ lại nhãn cũ không ghi gì.
   */
  labelSlot(dashboardId: string, label: string): string | undefined {
    const dash = this.data.dashboards.find((d) => d.id === dashboardId);
    if (!dash) return undefined;
    const r = slotFor(dash.labelColors, label);
    if (Object.keys(r.map).length !== Object.keys(dash.labelColors ?? {}).length) {
      this.data = { ...this.data, dashboards: this.data.dashboards.map((d) => (d.id === dashboardId ? { ...d, labelColors: r.map } : d)) };
      this.persist().catch((err) => console.error(vt("[PieDashboard] lưu Màu theo nhãn lỗi"), err));
    }
    return r.slot;
  }

  protected emitChange(): void {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.error("[PieDashboard] change listener failed", err);
      }
    });
  }

  /** Ghi ngay trạng thái hiện tại (data.json + file đã đổi). Dùng sau các thay đổi đến từ file. */
  async save(): Promise<void> {
    await this.persist();
  }

  /**
   * Nạp/cập nhật dashboard từ file (KHÔNG persist — caller gọi save()). Mặc định thêm/thay theo id;
   * `replaceAll` = kết quả quét toàn bộ lúc khởi động. Entity/View trong file ghi đè bản trong registry.
   */
  applyFileDashboards(inputs: FileDashboardInput[], replaceAll = false): void {
    const collections = [...(this.data.collections || [])];
    const views = [...(this.data.views || [])];
    for (const input of inputs) {
      for (const c of input.collections) {
        const idx = collections.findIndex((x) => x.id === c.id);
        if (idx >= 0) collections[idx] = c;
        else collections.push(c);
      }
      for (const v of input.views) {
        const idx = views.findIndex((x) => x.id === v.id);
        if (idx >= 0) views[idx] = v;
        else views.push(v);
      }
    }
    // #72 — id Entity gắn mà registry không có bị bỏ khi nạp (id là hash nguồn: để lại thì Entity tạo lại sẽ tự gắn lại).
    const incoming = inputs.map(({ dashboard: d }) => (d.entityIds === undefined ? d : { ...d, ...knownEntityIds(d.entityIds, collections) }));
    const incomingIds = new Set(incoming.map((d) => d.id));
    const dashboards = replaceAll
      ? incoming
      : [...this.data.dashboards.map((d) => incoming.find((x) => x.id === d.id) ?? d),
         ...incoming.filter((d) => !this.data.dashboards.some((x) => x.id === d.id))];
    const activeOk = dashboards.some((d) => d.id === this.data.activeDashboardId);
    this.data = {
      ...this.data,
      collections,
      views,
      dashboards,
      activeDashboardId: activeOk ? this.data.activeDashboardId : dashboards[0]?.id ?? null,
    };
    // #67 — file đổi từ ngoài (echo của chính mình đã bị sync lọc): bản chụp cũ có thể đè bản sửa đó → bỏ.
    if (replaceAll) this.editHistory.clear();
    else incomingIds.forEach((id) => this.editHistory.delete(id));
    if (incomingIds.size || replaceAll) this.emitChange();
  }

  /** File dashboard bị xoá/ngoài vault → gỡ khỏi bộ nhớ (KHÔNG persist — caller gọi save()). */
  removeFileDashboard(dashboardId: string): void {
    const dashboards = this.data.dashboards.filter((d) => d.id !== dashboardId);
    if (dashboards.length === this.data.dashboards.length) return;
    this.editHistory.delete(dashboardId);
    const activeDashboardId =
      this.data.activeDashboardId === dashboardId ? dashboards[0]?.id ?? null : this.data.activeDashboardId;
    this.data = { ...this.data, dashboards, activeDashboardId };
    this.emitChange();
  }

  getSettings() {
    return this.data.settings ?? DEFAULT_SETTINGS;
  }

  /** Ghi đè một phần settings (immutable) + persist. Dùng cho Settings tab (AD-7 NocoDB). */
  async updateSettings(patch: Partial<PluginSettings>, notify = false): Promise<void> {
    this.data = { ...this.data, settings: { ...this.getSettings(), ...patch } };
    setPrefs(this.getSettings());
    await this.persist();
    if (notify) this.emitChange();
  }

  getCollection(id: string | undefined): CollectionDef | undefined {
    return this.data.collections?.find((c) => c.id === id);
  }

  getCollections(): CollectionDef[] {
    return [...(this.data.collections || [])];
  }

  getView(id: string | undefined): SavedViewDef | undefined {
    return this.data.views?.find((v) => v.id === id);
  }

  getViews(): SavedViewDef[] {
    return [...(this.data.views || [])];
  }

  getCustomTemplates(): SavedDashboardTemplate[] {
    return [...(this.data.customTemplates || [])];
  }

  async load(): Promise<void> {
    // (a) Bọc loadData: parse lỗi KHÔNG được làm onload chết — coi như raw=null.
    let raw: unknown = null;
    try {
      raw = await this.plugin.loadData();
    } catch (err) {
      console.warn("[PieDashboard] loadData failed", err);
      raw = null;
    }
    this.data = migrate(raw);
    const rawVersion = at(raw, "version");
    const needsPersist = !raw || rawVersion !== DATA_VERSION;
    if (typeof rawVersion === "number" && rawVersion < DATA_VERSION && !(await this.backupBeforeMigration())) {
      // Không có bản sao bản cũ kiểm được → chạy bản đã migrate trong bộ nhớ, KHÔNG ghi gì xuống đĩa phiên này.
      this.degraded = true;
      new Notice(vt("Pie Dashboard: không sao lưu được data.json trước khi nâng cấp — phiên này không lưu thay đổi. Xem console."), 10000);
    }

    // (b) migrate ra 0 dashboard: phân biệt DEGRADED (file có nội dung mà hỏng) vs first-run thật.
    // Chế độ file: data.json cố ý không có dashboard — DashboardFileSync nạp từ note sau onLayoutReady.
    if (this.data.dashboards.length === 0 && !this.isFileMode()) {
      const physical = await this.readPhysicalData();
      const backup = await this.readBackup();
      if (physical === null) {
        this.useWithoutWriting(backup);
        return;
      }
      // (c) File hỏng, HOẶC rỗng/mất mà còn .bak tốt (app tắt giữa lúc ghi): không phải cài mới → khôi phục.
      if (backup || this.isDegradedPhysical(physical)) {
        await this.recoverFromBackup(backup, physical);
        return;
      }
      // First-run thật (không file / file rỗng, không có .bak): tạo dashboard mặc định như cũ.
      const seed = defaultDashboardSeed();
      const first: DashboardDef = {
        ...StoreCore.newDashboard(vt("Trung tâm điều hành")),
        widgets: seed.widgets,
      };
      const have = new Set((this.data.collections || []).map((col) => col.id));
      this.data = {
        ...this.data,
        collections: [...(this.data.collections || []), ...seed.collections.filter((col) => !have.has(col.id))],
        dashboards: [first],
        activeDashboardId: first.id,
      };
      await this.persist();
      return;
    }

    if (needsPersist) await this.persist();
    if (!this.data.activeDashboardId && this.data.dashboards.length > 0) {
      this.data = {
        ...this.data,
        activeDashboardId: this.data.dashboards[0].id,
      };
      await this.persist();
    }
  }

  /** Thư mục chứa data.json của plugin trên đĩa (mobile-safe, qua adapter). */
  protected dataDir(): string {
    return `${this.plugin.app.vault.configDir}/plugins/${this.plugin.manifest.id}`;
  }

  /**
   * #32 — data.json bản cũ sắp bị ghi bản đã migrate: chép nguyên văn sang `data.json.pre-v<DATA_VERSION>.bak`
   * (một lần, không ghi đè bản đã có — khác `data.json.bak` bị thay mỗi phiên). Trả false khi không đọc được
   * data.json hoặc bản sao đọc lại không khớp — người gọi KHÔNG được ghi bản đã migrate.
   */
  protected async backupBeforeMigration(): Promise<boolean> {
    try {
      const adapter = this.plugin.app.vault.adapter;
      const path = `${this.dataDir()}/data.json.pre-v${DATA_VERSION}.bak`;
      if (await adapter.exists(path)) return true;
      const content = await adapter.read(`${this.dataDir()}/data.json`);
      if (!content) throw new Error(vt("data.json rỗng hoặc không đọc được"));
      await adapter.write(path, content);
      if ((await adapter.read(path)) !== content) throw new Error(vt("bản sao lưu đọc lại không khớp"));
      return true;
    } catch (err) {
      console.error(vt("[PieDashboard] không sao lưu được data.json trước migration — không ghi bản đã migrate"), err);
      return false;
    }
  }

  /** Đọc nội dung data.json vật lý trên đĩa; không có → "", có mà đọc lỗi → null (dữ liệu có thể còn nguyên). */
  protected async readPhysicalData(): Promise<string | null> {
    try {
      const adapter = this.plugin.app.vault.adapter;
      const dataPath = `${this.dataDir()}/data.json`;
      return (await adapter.exists(dataPath)) ? await adapter.read(dataPath) : "";
    } catch (err) {
      console.warn("[PieDashboard] read physical data.json failed", err);
      return null;
    }
  }

  /** File có nội dung thực (không rỗng, không chỉ {}/[]) = dấu hiệu hỏng khi migrate ra 0 dashboard. */
  protected isDegradedPhysical(physical: string): boolean {
    const t = physical.trim();
    return t.length > 2 && t !== "{}" && t !== "[]";
  }

  /** Nội dung nguồn hợp lệ để làm backup: JSON parse được + có ≥1 dashboard. */
  protected isValidBackupSource(content: string): boolean {
    try {
      const parsed: unknown = JSON.parse(content);
      if (at(parsed, "dashboardStorage") === "files") return Array.isArray(at(parsed, "dashboards"));
      const dashboards = at(parsed, "dashboards");
      return Array.isArray(dashboards) && dashboards.length > 0;
    } catch {
      return false;
    }
  }

  /** Bản .bak dùng được (≥1 dashboard, hoặc chế độ file); không có/hỏng → null. */
  protected async readBackup(): Promise<PluginData | null> {
    try {
      const adapter = this.plugin.app.vault.adapter;
      const bakPath = `${this.dataDir()}/data.json.bak`;
      if (!(await adapter.exists(bakPath))) return null;
      const migrated = migrate(JSON.parse(await adapter.read(bakPath)));
      return migrated.dashboards.length > 0 || migrated.dashboardStorage === "files" ? migrated : null;
    } catch (err) {
      console.warn("[PieDashboard] backup parse failed", err);
      return null;
    }
  }

  /** data.json có trên đĩa mà đọc không được: chạy bằng .bak trong bộ nhớ, KHÔNG ghi gì cả phiên để giữ file gốc. */
  protected useWithoutWriting(backup: PluginData | null): void {
    this.degraded = true;
    this.data = backup ?? StoreCore.empty();
    new Notice(vt("Pie Dashboard: không đọc được data.json. Phiên này không lưu thay đổi để giữ nguyên file — hãy khởi động lại Obsidian."), 0);
  }

  /**
   * DEGRADED recovery: data.json hỏng, rỗng hoặc mất.
   * - Nếu .bak hợp lệ (≥1 dashboard): chép file hỏng sang .corrupt (forensics), nạp .bak, vá lại data.json.
   *   Đặt backedUpThisSession=true để persist KHÔNG chép bản rác đè .bak tốt.
   * - Nếu .bak không hợp lệ/không có: KHÔNG tạo default, KHÔNG persist, đặt cờ degraded để chặn mọi ghi đè.
   */
  protected async recoverFromBackup(recovered: PluginData | null, physical: string): Promise<void> {
    if (recovered) {
      // Giữ file hỏng cho user (forensics); lỗi thì bỏ qua.
      try {
        if (this.isDegradedPhysical(physical)) await this.plugin.app.vault.adapter.write(`${this.dataDir()}/data.json.corrupt`, physical);
      } catch (err) {
        console.warn("[PieDashboard] corrupt snapshot skip", err);
      }
      this.data = recovered;
      this.backedUpThisSession = true; // chặn backupDataFileOnce chép bản rác đè .bak tốt
      await this.persist(); // vá bản tốt trở lại data.json (chỉ saveData)
      new Notice(vt("Pie Dashboard: data.json hỏng — đã khôi phục từ backup (.bak)."), 10000);
      return;
    }

    // Không có backup hợp lệ: bảo toàn file trên đĩa, KHÔNG ghi gì.
    this.degraded = true;
    this.data = StoreCore.empty(); // để render không crash, nhưng KHÔNG persist
    new Notice(
      vt("Pie Dashboard: data.json có vẻ hỏng và không có backup hợp lệ. KHÔNG ghi đè để bảo toàn — kiểm tra Pie Git rồi reload."),
      0
    );
  }

  protected async persist(): Promise<void> {
    if (this.degraded) return; // phiên hỏng không backup hợp lệ: chặn mọi ghi đè
    if (!this.backedUpThisSession) await this.backupDataFileOnce();
    if (!this.isFileMode()) {
      await this.plugin.saveData(this.data);
      return;
    }
    // ADR-0008: dashboard là file — data.json chỉ giữ registry/settings, phần dashboard ghi ra note.
    await this.plugin.saveData({ ...this.data, dashboards: [] });
    await this.files?.flush(this.data);
  }

  /**
   * Bảo hiểm mất dữ liệu: copy nội dung data.json hiện có trên đĩa sang data.json.bak TRƯỚC lần
   * ghi đầu tiên của phiên (persist đầu sau load). Best-effort qua app.vault.adapter (mobile-safe,
   * không dùng Node fs/path). Lỗi bất kỳ (kể cả môi trường test không có app) chỉ log cảnh báo,
   * không chặn persist — cờ backedUpThisSession luôn set trước để không thử lại.
   */
  protected async backupDataFileOnce(): Promise<void> {
    this.backedUpThisSession = true;
    try {
      const adapter = this.plugin.app.vault.adapter;
      const dir = `${this.plugin.app.vault.configDir}/plugins/${this.plugin.manifest.id}`;
      const dataPath = `${dir}/data.json`;
      if (!(await adapter.exists(dataPath))) return;
      const content = await adapter.read(dataPath);
      // (d) Chỉ ghi .bak khi nguồn hợp lệ (parse được + ≥1 dashboard) — đừng để rác/rỗng đè .bak tốt.
      if (!this.isValidBackupSource(content)) {
        console.warn("[PieDashboard] backup skip: source data.json invalid/empty");
        return;
      }
      await adapter.write(`${dir}/data.json.bak`, content);
    } catch (err) {
      console.warn("[PieDashboard] backup skip", err);
    }
  }

  getAll(): DashboardDef[] {
    return this.data.dashboards;
  }

  getActiveId(): string | null {
    return this.data.activeDashboardId;
  }

  getActive(): DashboardDef | null {
    return (
      this.data.dashboards.find((d) => d.id === this.data.activeDashboardId) ??
      this.data.dashboards[0] ??
      null
    );
  }

  async setActive(id: string): Promise<void> {
    this.data = { ...this.data, activeDashboardId: id };
    await this.persist();
  }

  static newId(): string {
    // Không dùng Date.now/Math.random ở nơi cần reproducible; ở đây id runtime là ổn.
    return "w" + Math.random().toString(36).slice(2, 9);
  }

  static newMetaId(prefix: string): string {
    return prefix + Math.random().toString(36).slice(2, 9);
  }

  static newDashboard(name: string): DashboardDef {
    return { id: "d" + Math.random().toString(36).slice(2, 9), name, widgets: [], locked: false, role: "editor" };
  }
}
