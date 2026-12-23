// Phải là import đầu tiên: chốt ngôn ngữ trước khi module khác tính chuỗi ở đầu module.
import "./i18n/detect";
import { Notice, Plugin, WorkspaceLeaf } from "obsidian";
import { setOffline } from "./data/net-gate";
import { setPrefs } from "./prefs";
import { DEFAULT_SETTINGS, VIEW_TYPE_DASHBOARD } from "./types";
import type { PackInstallPlan } from "./data/pack-install";
import { InstallPackModal } from "./modals/install-pack-modal";
import { installPackPlan } from "./pack-install-vault";
import { sourcePlaceholders } from "./data/source-placeholder";
import { BUNDLED_PACKS } from "./packs/bundled";
import { matchPackSource, planSourceFix } from "./data/pack-placeholder-fix";
import { setPlaceholderFix } from "./widgets/widget-error";
import { setDataModelHost } from "./modals/data-model-host";
import { DataModelModal } from "./modals/data-model-modal";
import { DashboardStore } from "./store";
import { WidgetRegistry } from "./registry";
import { builtinWidgets } from "./widgets/builtin-widgets";
import { CollectionService } from "./data/collection-service";
import { RemoteDiskCache } from "./data/remote-cache";
import { DashboardView } from "./view";
import { builtinTemplates } from "./templates/builtin-templates";
import { PieSettingTab } from "./settings-tab";
import { DashboardFileSync } from "./dashboard-file-sync";
import { initUserThemes, migrateLegacyThemes } from "./theme-store";
import { DashboardChecker } from "./dashboard-checker";
import { resolveHomeId, shouldReplaceTab } from "./home-screen";
import { ConnectionHistoryStore } from "./data/connection-history-store";
import { runManualDataMigration } from "./manual-data-sync";
import { LINK_MISSING_DASHBOARD, STATE_LINK_ACTION, parseStateLink } from "./data/state-link";
import { evaluateMeasures, type MeasureStatus } from "./data/measure-alerts";
import { effectiveFields } from "./data/effective-schema";
import { lang, vt } from "./i18n";
import { Tour } from "./tour";

/** Mở/đổi dashboard → kiểm lại CHÍNH nó (người dùng vừa thêm bản ghi thì note kiểm phải mới). */
const DEBOUNCE_AFTER_RENDER = 2000;
/** Dữ liệu vault đổi → chờ lâu hơn, người dùng còn đang gõ. */
const DEBOUNCE_AFTER_DATA = 6000;

export default class PieDashboardPlugin extends Plugin {
  /** Public: cần cho PieSettingTab đọc/ghi settings (Settings › Pie Dashboard). */
  store!: DashboardStore;
  private registry!: WidgetRegistry;
  /** Public: trang cài đặt liệt kê plugin mà các widget tích hợp dùng tới. */
  widgetDefs() {
    return this.registry.list();
  }
  /** Public: cần cho PieSettingTab gọi refreshRemote() khi đổi kết nối NocoDB. */
  data!: CollectionService;
  /**
   * #68 — Public cho Pie Agent (docs/api-contracts.md): mức Trạng thái của mọi Measure có ngưỡng trên một Entity.
   * Đọc được bảng tổng hợp; Entity không tồn tại → `undefined`; lỗi đọc nguồn thì ném để bên gọi biết.
   */
  async evaluateMeasures(entityId: string): Promise<{ entityId: string; entityName: string; measures: MeasureStatus[] } | undefined> {
    const c = this.store.getCollection(entityId);
    if (!c) return undefined;
    const rows = await this.data.load(c.source, undefined, { view: "list" }, { rollup: true });
    return { entityId: c.id, entityName: c.name, measures: evaluateMeasures(effectiveFields(undefined, c), rows) };
  }
  /** Danh sách template dựng sẵn — expose để tái tạo dashboard từ template (UI/eval/lệnh). */
  readonly templates = builtinTemplates;
  /** ADR-0008 — đồng bộ dashboard ↔ note `.md`. */
  private fileSync!: DashboardFileSync;
  /** #66 — xong khi file sync nạp danh sách dashboard lần đầu (link trạng thái chờ cái này). */
  private syncReady: Promise<void> = Promise.resolve();
  /** Tự kiểm dashboard rồi ghi kết quả ra note — mắt của agent (nó ghi file mà không thấy dashboard). */
  private checker!: DashboardChecker;
  private tour?: Tour;
  /** Lịch sử đồng bộ của kết nối (file riêng, không vào settings/sao lưu). */
  history!: ConnectionHistoryStore;

  async onload(): Promise<void> {
    this.store = new DashboardStore(this);
    await this.store.load();
    setOffline(this.store.getSettings().offline === true);
    setPrefs(this.store.getSettings());

    this.registry = new WidgetRegistry();
    builtinWidgets.forEach((w) => this.registry.register(w));
    // S15.4 (AD-5) — nối danh sách widget.type hợp lệ vào store để importTemplate/importDashboard
    // lọc được widget type lạ (biên duy nhất, không validate lẻ ở UI).
    this.store.setValidWidgetTypes(this.registry.list().map((def) => def.type));

    // ADR-0008 — dashboard là file: cần vault + metadataCache sẵn sàng nên chạy sau layout (không await ở onload).
    this.fileSync = new DashboardFileSync(this, this.store, () => this.registry.list().map((def) => def.type));
    const themeStore = initUserThemes(this.app, () => this.store.getSettings().dashboardFolder ?? DEFAULT_SETTINGS.dashboardFolder ?? "");
    // #66 — link trạng thái có thể tới lúc vừa mở vault: chờ file sync nạp xong danh sách dashboard.
    let syncDone: () => void = () => {};
    this.syncReady = new Promise((resolve) => (syncDone = resolve));
    this.app.workspace.onLayoutReady(() => {
      // #18 — Theme của bạn (file trong vault) nạp trước khi dashboard dựng; xong thì báo view vẽ lại màu.
      void themeStore.load().then(() => this.migrateSavedThemes(themeStore)).then(() => this.app.workspace.trigger("css-change")).catch((err) => console.error("[PieDashboard] load themes failed", err));
      void this.fileSync
        .start()
        .then(() => runManualDataMigration(this, this.store).catch((err) => console.error("[PieDashboard] #40 manual data migration failed", err)))
        .then(() => {
          this.checker?.schedule(4000); // chậm hơn lúc khởi động: mở vault xong rồi hãy quét dữ liệu
          void this.maybeFirstRun();
          // Màn hình nhà: chờ file sync xong mới có danh sách dashboard để chọn nhà.
          if (this.store.getSettings().homeOnStartup) void this.openHome();
          this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => void this.maybeReplaceNewTab(leaf)));
        })
        .catch((err) => console.error("[PieDashboard] file sync start failed", err))
        .finally(syncDone);
    });

    this.data = new CollectionService(
      this.app,
      () => {
        const s = this.store.getSettings();
        return { connections: s.connections, secrets: s.secrets };
      },
      // CN7.0 — GHI lại secret sau khi connector OAuth refresh token: tra secretRef của connection
      // rồi merge vào settings.secrets (immutable) + persist. Chỉ Google dùng đường này.
      async (connectionId, secret) => {
        const s = this.store.getSettings();
        const conn = s.connections?.find((c) => c.id === connectionId);
        if (!conn?.secretRef) return;
        await this.store.updateSettings({ secrets: { ...(s.secrets ?? {}), [conn.secretRef]: secret } });
      }
    );
    // #78 — số đã lưu của nguồn ngoài vault: mở lại (kể cả điện thoại) hiện ngay, làm mới ngầm; mất mạng vẫn dùng.
    this.data.diskCache = new RemoteDiskCache(this.app.vault.adapter, `${this.manifest.dir}/remote-cache`);
    this.history = new ConnectionHistoryStore(this.app.vault.adapter, `${this.manifest.dir}/connection-history.json`);
    await this.history.load();
    this.data.onSync = (id, entry) => this.history.record(id, entry);
    this.data.startWatching(this);
    setPlaceholderFix((placeholders) => this.placeholderFix(placeholders));
    this.register(() => setPlaceholderFix(null));
    setDataModelHost({ app: this.app, store: this.store, data: this.data });
    this.register(() => setDataModelHost(null));

    this.checker = new DashboardChecker(this.app, this.store, this.registry, this.data);
    this.fileSync.onExternalChange = () => this.checker.schedule();
    // Dữ liệu trong vault đổi (người dùng vừa thêm Bản ghi) → kiểm lại dashboard ĐANG MỞ, nguồn của
    // nó vừa được nạp nên còn trong cache. Dashboard khác giữ kết quả cũ: quét hết mỗi lần gõ phím là quá nặng.
    this.register(
      this.data.subscribe(() => {
        const id = this.store.getActiveId();
        if (id) this.checker?.schedule(DEBOUNCE_AFTER_DATA, [id]);
      })
    );
    this.register(() => this.checker.dispose());

    this.addSettingTab(new PieSettingTab(this.app, this));

    this.registerView(
      VIEW_TYPE_DASHBOARD,
      (leaf: WorkspaceLeaf) => {
        const view: DashboardView = new DashboardView(leaf, this.store, this.registry, this.data, () => {
          const id = this.store.getActiveId();
          if (id) this.checker?.schedule(DEBOUNCE_AFTER_RENDER, [id]);
          if (this.store.getSettings().tourPending && !this.tour?.running) this.startTour(view);
        }, () => this.openInstallPack());
        return view;
      }
    );

    this.addRibbonIcon("layout-dashboard", vt("Mở Pie Dashboard"), () => void this.activateView());

    this.addCommand({
      id: "open-main",
      name: vt("Mở trang chính"),
      callback: () => void this.activateView(),
    });
    this.addCommand({ id: "open-data-model", name: vt("Mở Mô hình dữ liệu"), callback: () => new DataModelModal({ app: this.app, store: this.store, data: this.data }).open() });
    this.registerObsidianProtocolHandler(STATE_LINK_ACTION, (params) => void this.openStateLink(params));
    this.addCommand({
      id: "copy-state-link",
      name: vt("Sao chép link trạng thái dashboard"),
      callback: () => void this.revealDashboardView().then((view) => view.copyStateLink()),
    });
    this.addCommand({ id: "open-home-dashboard", name: vt("Mở dashboard nhà"), callback: () => void this.openHome() });

    // Utility pack: 3 lệnh Command Palette (mở, chuyển, bật/tắt edit) — tự mở view nếu chưa có.
    this.addCommand({
      id: "open-dashboard",
      name: vt("Mở dashboard"),
      callback: () => void this.activateView(),
    });
    this.addCommand({
      id: "switch-dashboard",
      name: vt("Chuyển dashboard…"),
      callback: () => {
        void this.revealDashboardView().then((view) => view.openSwitcherFromCommand());
      },
    });
    this.addCommand({ id: "tour", name: vt("Xem hướng dẫn nhanh"), callback: () => void this.openTour() });
    this.addCommand({
      id: "install-pack",
      name: vt("Cài Gói dashboard…"),
      callback: () => this.openInstallPack(),
    });
    this.addCommand({
      id: "open-file-as-dashboard",
      name: vt("Mở file này dạng dashboard"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const id = file ? this.fileSync.dashboardIdForPath(file.path) : undefined;
        if (!id) return false;
        if (!checking) void this.openDashboardById(id);
        return true;
      },
    });
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        const id = this.fileSync.dashboardIdForPath(file.path);
        if (!id) return;
        menu.addItem((item) =>
          item
            .setTitle(vt("Mở dạng dashboard"))
            .setIcon("layout-dashboard")
            .onClick(() => void this.openDashboardById(id))
        );
      })
    );
    this.addCommand({
      id: "toggle-phone-preview",
      name: vt("Xem thử bề ngang điện thoại"),
      callback: () => void this.revealDashboardView().then((view) => view.togglePhonePreview()),
    });
    this.addCommand({
      id: "toggle-edit",
      name: vt("Bật/tắt chỉnh sửa"),
      callback: () => {
        void this.revealDashboardView().then((view) => view.toggleEditFromCommand());
      },
    });
  }

  /** #19 — Theme lưu kiểu cũ → file Theme của bạn; chỉ xoá khỏi settings những mục đã có file. */
  private async migrateSavedThemes(themeStore: ReturnType<typeof initUserThemes>): Promise<void> {
    const saved = this.store.getSettings().savedThemes ?? [];
    if (!saved.length) return;
    const left = await migrateLegacyThemes(themeStore, saved);
    if (left.length !== saved.length) await this.store.updateSettings({ savedThemes: left });
  }

  /** Nút "Cài dữ liệu mẫu": Entity còn `{{folder:KEY}}` mà một Gói đóng sẵn khai KEY đó. */
  private placeholderFix(placeholders: string[]): { label: string; run: () => void } | null {
    // Lấy Source của một Entity đang hỏng có đúng các placeholder này để khớp cả property/equals.
    const col = this.store.getCollections().find((c) => sourcePlaceholders(c.source).join() === placeholders.join());
    const match = col && matchPackSource(col.source, BUNDLED_PACKS);
    if (!match) return null;
    return {
      label: vt("Cài dữ liệu mẫu"),
      run: () =>
        void (async () => {
          try {
            const r = await installPackPlan(this.app, planSourceFix(match));
            const n = await this.store.fillCollectionFolder(match.folderKey, match.folder);
            new Notice(
              vt("Đã dùng thư mục \"{folder}\" (Gói {name}): tạo {length} note", { folder: match.folder, name: match.pack.manifest.name, length: r.created.length }) +
                vt("{v0}, cập nhật {n} Entity.", { v0: r.skipped.length ? vt(", giữ nguyên {n} note đã có", { n: r.skipped.length }) : "", n })
            );
          } catch (err) {
            new Notice(vt("Không cài được dữ liệu mẫu: {message}", { message: (err as Error).message }));
          }
        })(),
    };
  }

  onunload(): void {
    this.tour?.stop();
    // Obsidian tự detach view; chỉ cần ghi nốt lịch sử đồng bộ còn trong bộ nhớ.
    void this.history?.flush();
  }

  private async activateView(): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD);
    if (existing.length > 0) {
      void workspace.revealLeaf(existing[0]);
      return;
    }
    const leaf = workspace.getLeaf(true);
    await leaf.setViewState({ type: VIEW_TYPE_DASHBOARD, active: true });
    void workspace.revealLeaf(leaf);
  }

  private homeId(): string | null {
    return resolveHomeId(this.store.getSettings(), this.store.getAll(), this.store.getActive()?.id ?? null);
  }

  /** Mở dashboard nhà: dùng tab trống đang có (khởi động thường có sẵn một tab trống), không thì tab mới. */
  async openHome(leaf?: WorkspaceLeaf): Promise<void> {
    const id = this.homeId();
    if (!id) return;
    await this.store.setActive(id);
    const { workspace } = this.app;
    const target = leaf ?? workspace.getLeavesOfType("empty")[0] ?? workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD)[0] ?? workspace.getLeaf(true);
    // Tab hoãn nạp báo đúng loại nhưng view thật chưa có hàm → nạp trước rồi mới gọi.
    await target.loadIfDeferred();
    if (target.view.getViewType() === VIEW_TYPE_DASHBOARD) (target.view as DashboardView).refreshFromCommand();
    else await target.setViewState({ type: VIEW_TYPE_DASHBOARD, active: true });
    void workspace.revealLeaf(target);
    workspace.setActiveLeaf(target, { focus: true });
  }

  /** Tab mới (view "empty") → dashboard nhà, khi bật tuỳ chọn. */
  private async maybeReplaceNewTab(leaf: WorkspaceLeaf | null): Promise<void> {
    if (!leaf || !shouldReplaceTab(this.store.getSettings(), leaf.view?.getViewType(), this.homeId())) return;
    await this.openHome(leaf);
  }

  /** Chọn dashboard theo id rồi mở/hiện view dashboard. */
  /** ADR-0010 — bộ cài Gói trong plugin (người không dùng agent). */
  openInstallPack(firstRun = false): void {
    const folder = this.store.getSettings().dashboardFolder ?? DEFAULT_SETTINGS.dashboardFolder ?? "";
    const describe = (type: string) => {
      const d = this.registry.get(type);
      return d ? { title: d.title, desc: d.desc ?? "" } : undefined;
    };
    new InstallPackModal(this.app, BUNDLED_PACKS, folder, (plan) => void this.runPackInstall(plan), describe, firstRun).open();
  }

  /** Lần đầu cài plugin (chưa dashboard nào có widget) → hỏi mục đích, dựng từ Gói. Chỉ hỏi một lần. */
  private async maybeFirstRun(): Promise<void> {
    const s = this.store.getSettings();
    if (s.firstRunDone) return;
    await this.store.updateSettings({ firstRunDone: true });
    if (this.store.getAll().some((d) => d.widgets.length > 0)) return;
    // Tour chờ tới khi có dashboard trên màn; cờ chỉ tắt khi xem xong hoặc bỏ qua, nên đóng app giữa chừng không mất.
    await this.store.updateSettings({ tourPending: true });
    this.openInstallPack(true);
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD)[0]?.view;
    if (view instanceof DashboardView) this.startTour(view);
  }

  private startTour(view: DashboardView): void {
    this.tour?.stop();
    this.tour = new Tour(view.contentEl, lang() === "vi" ? "user-guide.vi.md" : "user-guide.md", () => void this.store.updateSettings({ tourPending: false }));
  }

  /** Lệnh / nút "Xem hướng dẫn nhanh": mở dashboard rồi chạy tour. */
  async openTour(): Promise<void> {
    this.startTour(await this.revealDashboardView());
  }

  private async runPackInstall(plan: PackInstallPlan): Promise<void> {
    try {
      const r = await installPackPlan(this.app, plan);
      new Notice(vt("Đã cài Gói: tạo {length} file{v1}.", { length: r.created.length, v1: r.skipped.length ? vt(", bỏ qua {n} file đã có", { n: r.skipped.length }) : "" }));
      // File sync nạp dashboard mới bất đồng bộ — chờ tới khi nó có id rồi mở.
      for (let i = 0; i < 40; i++) {
        const id = this.fileSync.dashboardIdForPath(plan.dashboardPath);
        if (id) return void (await this.openDashboardById(id));
        await new Promise((r) => window.setTimeout(r, 250));
      }
      new Notice(vt("Đã tạo \"{dashboardPath}\" nhưng plugin chưa nạp kịp — mở bằng lệnh \"Mở file này dạng dashboard\".", { dashboardPath: plan.dashboardPath }));
    } catch (err) {
      new Notice(vt("Không cài được Gói: {message}", { message: (err as Error).message }));
    }
  }

  /** #66 — mở `obsidian://pie-dashboard?d=…&s=…`: link là dữ liệu không tin cậy, sai thì báo rõ, không vỡ. */
  private async openStateLink(params: Record<string, unknown>): Promise<void> {
    try {
      await this.syncReady;
      const parsed = parseStateLink(params);
      if (!parsed.ok) return void new Notice(parsed.error);
      if (!this.store.getAll().some((d) => d.id === parsed.state.dashboardId))
        return void new Notice(LINK_MISSING_DASHBOARD);
      if (parsed.broken) new Notice(vt("Phần bộ lọc trong link bị hỏng — mở Dashboard không kèm bộ lọc."));
      await this.store.setActive(parsed.state.dashboardId);
      const view = await this.revealDashboardView();
      view.openLinkState(parsed.state, parsed.dropped);
    } catch (err) {
      console.error("[PieDashboard] open state link failed", err);
      new Notice(vt("Không mở được link trạng thái."));
    }
  }

  private async openDashboardById(id: string): Promise<void> {
    await this.store.setActive(id);
    const view = await this.revealDashboardView();
    view.refreshFromCommand();
  }

  /** Reveal leaf pie-dashboard-view có sẵn (hoặc mở tab mới) rồi trả về instance DashboardView —
   *  dùng cho các lệnh Command Palette cần gọi thẳng method trên view (switch/toggle-edit). */
  private async revealDashboardView(): Promise<DashboardView> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD);
    if (existing.length > 0) {
      void workspace.revealLeaf(existing[0]);
      return existing[0].view as DashboardView;
    }
    const leaf = workspace.getLeaf(true);
    await leaf.setViewState({ type: VIEW_TYPE_DASHBOARD, active: true });
    void workspace.revealLeaf(leaf);
    return leaf.view as DashboardView;
  }
}
