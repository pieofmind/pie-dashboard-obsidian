import { App, PluginSettingTab, Setting, Notice, requireApiVersion } from "obsidian";
import type { SettingDefinitionItem } from "obsidian";
import { setOffline } from "./data/net-gate";
import type PieDashboardPlugin from "./main";
import type { Connection } from "./types";
import { CONNECTION_TYPES, ConnectionType, FieldSpec, addableConnectionTypes } from "./data/connection-types";
import { DashboardStore } from "./store";
import type { PluginSettings } from "./types";
import { renderBrand } from "./settings/settings-brand";
import type { SettingsCtx } from "./settings/settings-context";
import { renderBackground, renderLook, renderPresets } from "./settings/settings-look";
import { renderHome, renderIntegrations, renderLayout, renderPerf, renderPrivacy } from "./settings/settings-groups";
import { renderBuildCard, scrollArrows } from "./settings/settings-build";
import { renderSearch } from "./settings/settings-search";
import { renderGoogleGuide } from "./settings/settings-google";
import { agoVi, healthOf, sparkPath, sparkValues } from "./data/connection-health";
import { badge, card, chip, grid, iconButton } from "./settings/settings-ui";
import { confirmModal } from "./modals/confirm-modal";
import { clearGarminCache } from "./data/garmin";
import { renderApiJsonForm } from "./settings/settings-apijson";
import { vt } from "./i18n";

type TabId = "look" | "bg" | "home" | "layout" | "search" | "data" | "plug" | "perf" | "priv";
const TABS: Array<{ id: TabId; name: string; desc: string }> = [
  { id: "look", name: vt("Giao diện"), desc: vt("Mặc định cho dashboard mới. Từng dashboard vẫn chỉnh riêng được trong nút Giao diện của nó.") },
  { id: "bg", name: vt("Nền"), desc: vt("Ảnh trong vault hoặc một nền SVG theo màu nhấn, nằm sau các thẻ của dashboard mới.") },
  { id: "home", name: vt("Chung"), desc: vt("Nơi lưu và màn hình mở đầu.") },
  { id: "layout", name: vt("Bố cục"), desc: vt("Ngưỡng màn hẹp, màn vừa và cách mở note.") },
  { id: "search", name: vt("Tìm kiếm"), desc: vt("Thanh tìm kiếm ở bố cục Tập trung tìm kiếm: ô tìm, trả lời nhanh, nút cạnh ô tìm và bộ lọc loại file.") },
  { id: "data", name: vt("Kết nối"), desc: vt("Kho dữ liệu ngoài: NocoDB, Airtable, Supabase, Notion, Google Sheets, Google Calendar, Google Tasks, Garmin Connect, API JSON.") },
  { id: "plug", name: vt("Tích hợp"), desc: vt("Plugin khác mà widget đọc được.") },
  { id: "perf", name: vt("Hiệu năng"), desc: vt("Cập nhật và hoạt ảnh.") },
  { id: "priv", name: vt("Riêng tư"), desc: vt("Mạng và sao lưu.") },
];
const RENDER: Record<Exclude<TabId, "data">, (host: HTMLElement, ctx: SettingsCtx) => void> = {
  look: renderLook, bg: renderBackground, search: renderSearch, home: renderHome, layout: renderLayout, plug: renderIntegrations, perf: renderPerf, priv: renderPrivacy,
};

const TRACKED = ["defaultTheme", "dashboardFolder", "homeDashboardId", "homeOnStartup", "homeReplaceNewTab", "narrowPx", "mediumPx", "openNotesIn", "liveRefresh", "pauseAnimHidden", "offline", "searchBar"] as const;
type Tracked = Pick<PluginSettings, (typeof TRACKED)[number]>;
function trackedSettings(s: PluginSettings): Tracked {
  return structuredClone(Object.fromEntries(TRACKED.map((k) => [k, s[k]])));
}

/**
 * Settings tab "Pie Dashboard" — quản lý Connection Registry (AD-9), GENERIC theo ConnectionType đã đăng ký.
 * Thêm nguồn mới = đăng ký thêm ConnectionType (src/data/connection-types.ts) — KHÔNG cần sửa file này.
 * Lưu ở settings.connections (endpoint/config) + settings.secrets (token qua secretRef), KHÔNG trong widget.
 */

/** Trạng thái form thêm/sửa 1 connection — sống trong RAM tới khi Lưu/Huỷ. */
interface FormState {
  ct: ConnectionType;
  editingId?: string;
  secretRef?: string;
  label: string;
  config: Record<string, unknown>;
  secret: Record<string, unknown>;
  /**
   * CN7.0 — với ConnectionType OAuth (ct.oauth): bó token JSON do nút "Connect" tạo (KHÔNG dán tay).
   * Lưu thẳng vào secrets[secretRef] khi Lưu; sửa mà không Connect lại thì giữ nguyên bó cũ.
   */
  oauthBundle?: string;
}

export class PieSettingTab extends PluginSettingTab {
  /** Form đang mở (thêm/sửa), hoặc null nếu đang chỉ hiện danh sách. */
  private form: FormState | null = null;
  /** true khi user bấm "+ Thêm kết nối" và cần chọn type trước (khi >1 ConnectionType đăng ký). */
  private choosingType = false;
  private tab: TabId = "look";
  /** Cài đặt lúc mở trang, để "Hoàn tác hết". */
  private snapshot: Tracked | null = null;

  constructor(app: App, private plugin: PieDashboardPlugin) {
    super(app, plugin);
  }

  private connections(): Connection[] {
    return this.plugin.store.getSettings().connections ?? [];
  }

  /** Vẽ lại chỗ đang hiện: cả trang (Obsidian < 1.13, display) hoặc trang con đang mở (1.13+, getSettingDefinitions). */
  private repaint: () => void = () => this.display();

  private makeCtx(): SettingsCtx {
    const store = this.plugin.store;
    return {
      app: this.app,
      plugin: this.plugin,
      store,
      settings: () => store.getSettings(),
      update: (patch) => store.updateSettings(patch, true),
      rerender: () => this.repaint(),
      repaintPreview: () => {},
    };
  }

  /** Logo, thẻ build, dải bộ giao diện. */
  private renderStage(host: HTMLElement, ctx: SettingsCtx): void {
    const stage = host.createDiv({ cls: "pds-stage" });
    renderBrand(stage);
    renderBuildCard(stage, this.plugin, () => (this.app as unknown as { setting?: { close(): void } }).setting?.close());
    stage.createDiv({ cls: "pds-sec-h", text: vt("Bộ giao diện cho dashboard mới") });
    scrollArrows(renderPresets(stage, ctx));
  }

  /** Nội dung một tab + thanh hoàn tác. */
  private renderTabBody(host: HTMLElement, ctx: SettingsCtx): void {
    if (!this.snapshot) this.snapshot = trackedSettings(this.plugin.store.getSettings());
    const wrap = host.createDiv({ cls: "pds-wrap" });
    const cur = TABS.find((t) => t.id === this.tab)!;
    wrap.createEl("p", { cls: "pds-lead", text: cur.desc });
    if (cur.id === "data") this.renderConnections(wrap);
    else RENDER[cur.id](wrap, ctx);
    this.renderUndoBar(host);
  }

  /** Obsidian 1.13+: mỗi tab thành một trang con (tìm được trong ô tìm cài đặt); nội dung vẽ bằng code cũ. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    if (!requireApiVersion("1.13.0")) return [];
    const stage: SettingDefinitionItem = {
      name: vt("Bộ giao diện cho dashboard mới"),
      aliases: ["Pie Dashboard", "preset", "theme"],
      render: (setting) => {
        const paint = (): void => {
          const el = setting.settingEl;
          el.empty();
          el.addClass("pds", "pds-stage-row");
          const ctx = { ...this.makeCtx(), rerender: paint };
          this.renderStage(el, ctx);
        };
        paint();
      },
    };
    return [stage, ...TABS.map((t): SettingDefinitionItem => ({ type: "page", name: t.name, desc: t.desc, items: [this.tabRow(t.id)] }))];
  }

  /** Nội dung một tab, vẽ trong một hàng render của trang con (không dùng lớp SettingPage). */
  private tabRow(id: TabId): SettingDefinitionItem {
    const t = TABS.find((x) => x.id === id)!;
    return {
      name: t.name,
      render: (setting) => {
        const paint = (): void => {
          this.tab = id;
          this.repaint = paint;
          const el = setting.settingEl;
          // Vẽ lại làm hàng co lại chốc lát: giữ chỗ cuộn của trang.
          const scroller = el.closest(".vertical-tab-content");
          const keepScroll = scroller?.scrollTop ?? 0;
          el.empty();
          el.addClass("pds", "pds-page-row");
          this.renderTabBody(el, this.makeCtx());
          if (scroller) scroller.scrollTop = keepScroll;
        };
        paint();
      },
    };
  }

  display(): void {
    this.repaint = () => this.display();
    const el = this.containerEl;
    const keepScroll = el.scrollTop;
    el.empty();
    el.addClass("pds");
    // --pd-main-bg (nền SVG ở tab Nền đọc nó) do module thang lớp nổi trong theme.css khai cho .pds — không đặt inline.
    const ctx = this.makeCtx();
    this.renderStage(el, ctx);

    const tabs = el.createDiv({ cls: "pds-tabs", attr: { role: "tablist" } });
    for (const t of TABS) {
      const b = tabs.createEl("button", { cls: t.id === this.tab ? "is-on" : "", text: t.name, attr: { role: "tab", "aria-selected": String(t.id === this.tab) } });
      b.onclick = () => { this.tab = t.id; this.display(); };
    }
    this.renderTabBody(el, ctx);
    el.scrollTop = keepScroll;
  }

  hide(): void {
    this.snapshot = null;
  }

  /** Thanh nổi "N thay đổi · Hoàn tác hết" so với lúc mở trang Cài đặt. */
  private renderUndoBar(el: HTMLElement): void {
    const snap = this.snapshot!;
    const now = trackedSettings(this.plugin.store.getSettings());
    const changed = (Object.keys(snap) as Array<keyof typeof snap>).filter((k) => JSON.stringify(snap[k] ?? null) !== JSON.stringify(now[k] ?? null));
    if (!changed.length) return;
    const bar = el.createDiv({ cls: "pds-bar" });
    bar.createSpan({ text: vt("{length} thay đổi · đã tự lưu", { length: changed.length }) });
    const b = bar.createEl("button", { cls: "pds-btn is-ghost", text: vt("Hoàn tác hết") });
    b.onclick = async () => {
      setOffline(snap.offline === true);
      await this.plugin.store.updateSettings(structuredClone(snap), true);
      this.repaint();
    };
  }

  /** Màn Kết nối: mỗi kết nối một thẻ + thẻ thêm mới; form thêm/sửa giữ nguyên bên dưới. */
  private renderConnections(container: HTMLElement): void {
    const g = grid(container, 2);
    g.addClass("pds-conns");
    for (const c of this.connections()) {
      const ct = CONNECTION_TYPES.find((t) => t.type === c.type);
      const typeLabel = ct?.label ?? c.type;
      const cd = card(g, {});
      const head = cd.createDiv({ cls: "pds-cn" });
      badge(head, typeLabel, "var(--pd-accent, var(--interactive-accent))");
      const tx = head.createDiv({ cls: "pds-grow" });
      tx.createDiv({ cls: "pds-h4", text: c.label, attr: { role: "heading", "aria-level": "4" } });
      const hp = tx.createEl("p");
      const health = healthOf(this.plugin.history.get(c.id));
      chip(hp, health.status === "ok" ? vt("Đang chạy") : health.status === "error" ? vt("Lỗi") : vt("Chưa chạy"), health.status === "ok" ? "ok" : health.status === "error" ? "err" : "");
      if (c.label !== typeLabel) chip(hp, typeLabel);
      const act = head.createDiv({ cls: "pds-act" });
      iconButton(act, "refresh-cw", vt("Làm mới dữ liệu"), () => {
        if (c.type === "garmin") {
          clearGarminCache(c.id);
        }
        this.plugin.data.refreshRemote?.();
        new Notice(vt("Đã làm mới dữ liệu cho kết nối \"{label}\"", { label: c.label }));
        void this.plugin.store.updateSettings({}, true);
        this.repaint();
      });
      iconButton(act, "pencil", vt("Sửa kết nối"), () => this.startEdit(c));
      iconButton(act, "trash-2", vt("Xoá kết nối"), () => void this.deleteConnection(c), "is-del");
      const host = Object.values(c.config ?? {}).find((v): v is string => typeof v === "string" && /^https?:\/\//.test(v));
      if (health.status !== "none") {
        const stat = cd.createDiv({ cls: "pds-stat" });
        if (health.lastN !== undefined) { stat.createSpan({ text: vt("Đọc ") }).createEl("b", { text: vt("{lastN} bản ghi", { lastN: health.lastN }) }); }
        stat.createSpan({ text: vt("Đồng bộ ") }).createEl("b", { text: agoVi(Date.now(), health.lastAt ?? 0) });
        const path = sparkPath(sparkValues(this.plugin.history.get(c.id)));
        if (path) {
          const svg = cd.createSvg("svg", { cls: "pds-spark", attr: { viewBox: "0 0 100 30", preserveAspectRatio: "none" } });
          svg.createSvg("polygon", { attr: { points: path.area, fill: "currentColor", opacity: "0.12" } });
          svg.createSvg("polyline", { attr: { points: path.line, fill: "none", stroke: "currentColor", "stroke-width": "1.6", "vector-effect": "non-scaling-stroke" } });
        }
      }
      if (host) cd.createDiv({ cls: "pds-meta", text: host.replace(/^https?:\/\//, "").replace(/\/.*$/, "") });
    }
    if (!this.form && !this.choosingType) {
      const add = g.createDiv({ cls: "pds-cd pds-add", attr: { role: "button", tabindex: "0" } });
      add.createSpan({ cls: "pds-plus", text: "+" });
      add.createSpan({ text: vt("Thêm kết nối") });
      add.createSpan({ cls: "pds-fa", text: addableConnectionTypes(CONNECTION_TYPES).map((t) => t.label).join(" · ") });
      add.onclick = () => this.startAdd();
    }
    if (this.form) this.renderForm(container);
    else if (this.choosingType) this.renderTypeChooser(container);
    container.createEl("p", { cls: "pds-hint", text: vt("Token lưu trong data.json của plugin, có thể lộ nếu đồng bộ vault qua Git hay cloud. Nên dùng token chỉ-đọc.") });
  }

  private renderTypeChooser(container: HTMLElement): void {
    const wrap = container.createDiv("pd-settings-form");
    wrap.createDiv({ cls: "pds-h4", text: vt("Chọn loại kết nối"), attr: { role: "heading", "aria-level": "4" } });
    addableConnectionTypes(CONNECTION_TYPES).forEach((ct) => {
      new Setting(wrap).setName(ct.label).addButton((b) =>
        b.setButtonText(vt("Chọn")).onClick(() => this.openAddForm(ct))
      );
    });
    new Setting(wrap).addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.cancelForm()));
  }

  private startAdd(): void {
    const addable = addableConnectionTypes(CONNECTION_TYPES);
    if (addable.length === 0) return;
    if (addable.length === 1) {
      this.openAddForm(addable[0]);
      return;
    }
    this.choosingType = true;
    this.repaint();
  }

  private openAddForm(ct: ConnectionType): void {
    this.choosingType = false;
    this.form = {
      ct,
      label: ct.label,
      config: this.defaultsFor(ct.configFields),
      secret: this.defaultsFor(ct.secretFields),
    };
    this.repaint();
  }

  private startEdit(c: Connection): void {
    const ct = CONNECTION_TYPES.find((t) => t.type === c.type);
    if (!ct) {
      new Notice(vt("Không tìm thấy ConnectionType cho \"{type}\"", { type: c.type }));
      return;
    }
    const secrets = this.plugin.store.getSettings().secrets ?? {};
    const secretVal = c.secretRef ? secrets[c.secretRef] ?? "" : "";
    const secret: Record<string, unknown> = {};
    ct.secretFields.forEach((f, i) => {
      secret[f.key] = i === 0 ? secretVal : "";
    });
    this.form = {
      ct,
      editingId: c.id,
      secretRef: c.secretRef,
      label: c.label,
      config: { ...this.defaultsFor(ct.configFields), ...c.config },
      secret,
      // OAuth: secret hiện tại LÀ bó token (JSON) — nạp để badge hiện trạng thái, giữ khi Lưu.
      oauthBundle: ct.oauth ? secretVal || undefined : undefined,
    };
    this.repaint();
  }

  private defaultsFor(fields: FieldSpec[]): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    fields.forEach((f) => {
      if (f.default !== undefined) out[f.key] = f.default;
    });
    return out;
  }

  private cancelForm(): void {
    this.form = null;
    this.choosingType = false;
    this.repaint();
  }

  private async deleteConnection(c: Connection): Promise<void> {
    const ok = await confirmModal(this.app, vt("Xoá kết nối \"{label}\"? Widget đang dùng nguồn này sẽ lỗi.", { label: c.label }));
    if (!ok) return;
    const s = this.plugin.store.getSettings();
    const connections = (s.connections ?? []).filter((x) => x.id !== c.id);
    const secrets = { ...(s.secrets ?? {}) };
    if (c.secretRef) delete secrets[c.secretRef];
    await this.plugin.store.updateSettings({ connections, secrets });
    this.plugin.history.drop(c.id);
    void this.plugin.data.forgetConnection(c.id); // #78 — số đã lưu của kết nối đã xoá không nằm lại trên đĩa
    this.plugin.data.refreshRemote?.();
    this.repaint();
  }

  private renderForm(container: HTMLElement): void {
    const f = this.form;
    if (!f) return;
    // #79 — API JSON có form riêng (màn 20); token đọc/ghi qua settings/api-json-secret.ts.
    if (f.ct.type === "apijson") {
      renderApiJsonForm(container, f, {
        host: () => this.plugin.store.getSettings(),
        save: async (next) => {
          await this.plugin.store.updateSettings(next);
          this.plugin.data.refreshRemote?.();
          this.form = null;
          this.repaint();
        },
        cancel: () => this.cancelForm(),
      });
      return;
    }
    const wrap = container.createDiv("pd-settings-form");
    wrap.createDiv({
      cls: "pds-h4",
      text: f.editingId ? vt("Sửa kết nối — {label}", { label: f.ct.label }) : vt("Thêm kết nối — {label}", { label: f.ct.label }),
      attr: { role: "heading", "aria-level": "4" },
    });

    new Setting(wrap).setName(vt("Label")).addText((t) =>
      t.setValue(f.label).onChange((v) => (f.label = v))
    );

    f.ct.configFields.forEach((spec) =>
      this.renderField(
        wrap,
        spec,
        () => f.config[spec.key],
        (v) => (f.config[spec.key] = v)
      )
    );
    // CN7.0 — RẼ NHÁNH OAuth: connector có ct.oauth thì token lấy qua nút "Connect" (PKCE + loopback),
    // KHÔNG render ô password (token không dán tay). Connector cũ giữ nguyên: render các secretFields.
    if (f.ct.oauth) {
      this.renderOAuthConnect(wrap, f);
      if (f.ct.type === "google") renderGoogleGuide(wrap);
    } else {
      f.ct.secretFields.forEach((spec) =>
        this.renderField(
          wrap,
          spec,
          () => f.secret[spec.key],
          (v) => (f.secret[spec.key] = v)
        )
      );
    }

    const actions = new Setting(wrap);
    actions.addButton((b) =>
      b
        .setButtonText(vt("Lưu"))
        .setCta()
        .onClick(() => void this.saveForm())
    );
    actions.addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.cancelForm()));
  }

  /**
   * CN7.0 — nhánh OAuth: nút "Connect với Google" (chạy ct.oauth.authorize: PKCE + loopback) + badge
   * trạng thái đọc từ bó token trong form. KHÔNG có ô password.
   */
  private renderOAuthConnect(container: HTMLElement, f: FormState): void {
    const setting = new Setting(container).setName(vt("Đăng nhập")).setDesc(this.oauthStatusText(f.oauthBundle));
    setting.addButton((b) =>
      b
        .setButtonText(f.oauthBundle ? vt("Kết nối lại") : vt("Connect với Google"))
        .setCta()
        .onClick(() => void this.runConnect(f))
    );
  }

  /** Trạng thái người-đọc-được từ bó token (Chưa kết nối / Đã kết nối (hết hạn HH:MM) / Hết hạn — Reconnect). */
  private oauthStatusText(bundleStr: string | undefined): string {
    if (!bundleStr) return vt("Chưa kết nối");
    try {
      const b = JSON.parse(bundleStr) as { refresh?: string; expiry?: number };
      if (!b?.refresh) return vt("Hết hạn — cần kết nối lại");
      const expiry = typeof b.expiry === "number" ? b.expiry : 0;
      const hhmm = new Date(expiry).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return expiry > Date.now() ? vt("Đã kết nối (access hết hạn {hhmm})", { hhmm }) : vt("Đã kết nối — access hết hạn, sẽ tự làm mới");
    } catch {
      return vt("Hết hạn — cần kết nối lại");
    }
  }

  /** Chạy luồng Connect: ct.oauth.authorize → lưu bó token vào form (Lưu mới persist), cập nhật badge. */
  private async runConnect(f: FormState): Promise<void> {
    if (!f.ct.oauth) return;
    try {
      new Notice(vt("Đang mở trình duyệt để đăng nhập Google…"));
      const bundle = await f.ct.oauth.authorize({ config: f.config });
      f.oauthBundle = JSON.stringify(bundle);
      new Notice(vt("Đã kết nối Google. Nhấn Lưu để hoàn tất."));
    } catch (e) {
      new Notice(vt("Kết nối Google thất bại: {v0}", { v0: e instanceof Error ? e.message : String(e) }));
    }
    this.repaint();
  }

  /** Render 1 FieldSpec generic: text/number → addText, password → addText+mask, select → addDropdown. */
  private renderField(
    container: HTMLElement,
    spec: FieldSpec,
    getVal: () => unknown,
    onChange: (v: string) => void
  ): void {
    const setting = new Setting(container).setName(spec.label);
    const raw = getVal();
    const value = raw === undefined || raw === null || raw === "" ? spec.default ?? "" : raw;
    if (spec.type === "select") {
      setting.addDropdown((d) => {
        (spec.options ?? []).forEach((o) => { d.addOption(o, o); });
        d.setValue(`${value as string}`);
        d.onChange((v) => onChange(v));
      });
    } else {
      setting.addText((t) => {
        t.setValue(`${value as string}`);
        if (spec.placeholder) t.setPlaceholder(spec.placeholder);
        t.onChange((v) => onChange(v));
        if (spec.type === "number") t.inputEl.type = "number";
        if (spec.type === "password") t.inputEl.type = "password";
      });
    }
  }

  private async saveForm(): Promise<void> {
    const f = this.form;
    if (!f) return;
    const s = this.plugin.store.getSettings();
    const id = f.editingId ?? DashboardStore.newMetaId("conn_");
    const secretRef = f.secretRef ?? DashboardStore.newMetaId("sec_");

    const config: Record<string, unknown> = {};
    f.ct.configFields.forEach((spec) => {
      const raw = f.config[spec.key];
      config[spec.key] =
        spec.type === "number" ? Number(raw) || spec.default || 0 : `${(raw ?? "") as string}`.trim();
    });

    // CN7.0 — OAuth: secret LÀ bó token do Connect tạo (giữ bó, KHÔNG lấy từ input, đừng ghi đè "").
    // Connector cũ: gom giá trị field secret đầu tiên (giả định 1 secret field "token").
    const secretValue = f.ct.oauth
      ? f.oauthBundle ?? ""
      : f.ct.secretFields.length
        ? `${(f.secret[f.ct.secretFields[0].key] ?? "") as string}`.trim()
        : "";

    const conn: Connection = {
      id,
      type: f.ct.type,
      label: f.label.trim() || f.ct.label,
      config,
      secretRef,
    };
    const connections = [...(s.connections ?? []).filter((c) => c.id !== id), conn];
    const secrets = { ...(s.secrets ?? {}), [secretRef]: secretValue };
    await this.plugin.store.updateSettings({ connections, secrets });
    this.plugin.data.refreshRemote?.();

    this.form = null;
    this.repaint();
  }
}
