// #17 — hộp thoại Quản lý Theme (ADR-0011): xem Theme có sẵn, áp cho một dashboard hoặc làm Theme mặc định.
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { copyThemeSurface } from "../themes";
import { BUILTIN_THEMES, resolveThemeRoles, type RoleKey } from "../theme-roles";
import type { DashboardThemeConfig } from "../types";
import { DRAFT_ID, userThemes } from "../theme-store";
import { renderThemeEditor } from "./theme-editor";
import { renderThemeImport } from "./theme-import-view";
import { confirmModal } from "./confirm-modal";
import { cleanThemeName, fillVariant, normHex, toDtcg, type UserThemeData, type UserVariant } from "../theme-file";
import { findTheme, type ThemeDef } from "../theme-roles";
import { vt } from "../i18n";

/** Đích áp Theme: một dashboard (key = id) hoặc Theme mặc định cho dashboard mới. */
export const DEFAULT_TARGET = "__default";
export interface ThemeTarget { key: string; label: string }

export interface ThemeManagerDeps {
  targets: () => ThemeTarget[];
  initialTarget: string;
  /** Mở thẳng bảng Tuỳ chỉnh màu của Theme đang dùng (nút "Tuỳ chỉnh màu" trong popover). */
  editNow?: boolean;
  themeOf: (key: string) => DashboardThemeConfig;
  apply: (key: string, themeId: string) => Promise<void>;
  /** Xem trước bản nháp trên dashboard (themeId = DRAFT_ID) hoặc trả lại Theme thật (null). Không ghi gì. */
  preview: (key: string, themeId: string | null, mode?: "light" | "dark") => void;
  /** Theme của bạn vừa bị xoá: dashboard đang dùng phải về Theme mặc định. */
  onDeleted: (themeId: string) => Promise<void>;
  obsidianIsDark: () => boolean;
}

const MODE_TXT: Record<string, string> = { light: vt("sáng"), dark: vt("tối"), auto: vt("theo Obsidian") };
const ROLE_ROWS: Array<[string, RoleKey[]]> = [
  [vt("Nền · thẻ · viền"), ["bg", "card", "line"]],
  [vt("Chữ"), ["text", "muted", "faint"]],
  [vt("Nhấn"), ["accent"]],
  [vt("Thang dữ liệu"), ["t1", "t2", "t3", "t4", "t5"]],
  [vt("Trạng thái"), ["over", "ok", "warn", "bad"]],
  [vt("Phân loại"), ["c1", "c2", "c3", "c4", "c5"]],
];

export class ThemeManagerModal extends PdModal {
  private target: string;
  private editor: { initial: UserThemeData; editingId?: string } | null = null;
  private importing = false;
  private editMode: "light" | "dark" = "light";

  constructor(app: App, private deps: ThemeManagerDeps) {
    super(app);
    this.target = deps.initialTarget;
    this.modalEl.addClass("pd-tm");
  }

  onOpen(): void {
    this.contentEl.addClass("pd-config-modal");
    const pending = userThemes.draftFor(this.target);
    if (this.deps.editNow && pending) {
      this.editor = { initial: pending.data, editingId: pending.editingId };
      return this.render();
    }
    if (this.deps.editNow) {
      const cur = this.deps.themeOf(this.target);
      return this.startEdit(findTheme(cur.id) ?? BUILTIN_THEMES[0], cur.id.startsWith("user-") ? cur.id : undefined);
    }
    this.render();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h3", { text: "Theme" });
    if (this.editor) return this.renderEditor();
    if (this.importing) return this.renderImport();

    new Setting(contentEl)
      .setName(vt("Áp cho"))
      .setDesc(vt("Bấm một Theme là áp ngay. Chọn \"Dashboard mới\" để đặt Theme mặc định."))
      .addDropdown((d) => {
        this.deps.targets().forEach((t) => { d.addOption(t.key, t.label); });
        d.setValue(this.target).onChange((v) => {
          this.target = v;
          this.render();
        });
      });

    const cur = this.deps.themeOf(this.target);
    const body = contentEl.createDiv({ cls: "pd-tm-body" });
    const left = body.createDiv({ cls: "pd-tm-list" });

    left.createDiv({ cls: "pd-tm-lbl", text: vt("Theme của bạn · {length}", { length: userThemes.list().length }) });
    const mine = left.createDiv({ cls: "pd-tm-grid" });
    userThemes.list().forEach((e) => {
      const def = findTheme(e.id)!;
      const card = this.themeCard(mine, def, cur.id);
      card.onclick = () => void this.pick(e.id);
      const act = card.createDiv({ cls: "pd-tm-act" });
      this.actBtn(act, vt("Sửa"), () => this.startEdit(def, e.id));
      this.actBtn(act, vt("Nhân bản"), () => void this.duplicate(e.id));
      this.actBtn(act, vt("Xuất JSON"), () => void this.exportJson(e.id));
      this.actBtn(act, vt("Xoá"), () => void this.remove(e.id));
    });
    const pending = userThemes.draftFor(this.target);
    if (pending) {
      const row = left.createDiv({ cls: "pd-tm-draft" });
      row.createSpan({ text: vt("Bản nháp chưa lưu: {name}", { name: pending.data.name }) });
      this.actBtn(row, vt("Sửa tiếp"), () => { this.editor = { initial: pending.data, editingId: pending.editingId }; this.render(); });
      this.actBtn(row, vt("Bỏ", undefined, "draft"), () => this.discardDraft());
    }
    if (!userThemes.list().length && !pending) left.createDiv({ cls: "pd-ap-hint", text: vt("Chưa có Theme nào của bạn.") });
    new Setting(left)
      .addButton((b) => b.setButtonText(vt("+ Tuỳ chỉnh màu")).onClick(() => this.startEdit(findTheme(cur.id) ?? BUILTIN_THEMES[0])))
      .addButton((b) => b.setButtonText(vt("Nhập design system…")).onClick(() => { this.importing = true; this.render(); }));

    left.createDiv({ cls: "pd-tm-lbl", text: vt("Có sẵn · {length}", { length: BUILTIN_THEMES.length }) });
    const grid = left.createDiv({ cls: "pd-tm-grid" });
    BUILTIN_THEMES.forEach((def) => {
      const card = this.themeCard(grid, def, cur.id);
      card.onclick = () => void this.pick(def.id);
    });

    this.renderCurrent(body.createDiv({ cls: "pd-tm-cur" }), cur);

    new Setting(contentEl).addButton((b) => b.setButtonText(vt("Đóng")).onClick(() => this.close()));
  }

  private renderCurrent(host: HTMLElement, cur: DashboardThemeConfig): void {
    const def = BUILTIN_THEMES.find((t) => t.id === cur.id);
    const r = resolveThemeRoles(cur.id, cur.mode, this.deps.obsidianIsDark());
    host.createDiv({ cls: "pd-tm-lbl", text: vt("Đang dùng") });
    host.createDiv({ cls: "pd-tm-curnm", text: def?.label ?? (cur.label || cur.id) });
    host.createDiv({ cls: "pd-ap-hint", text: def?.source ?? vt("Màu tuỳ chỉnh") });
    if (!r) return;
    host.createDiv({
      cls: "pd-ap-hint",
      text: r.locked ? vt("Chỉ có Mode {v0} — Chế độ khoá theo Theme.", { v0: MODE_TXT[r.mode] }) : `Mode ${MODE_TXT[r.mode]}`,
    });
    ROLE_ROWS.forEach(([label, keys]) => {
      const row = host.createDiv({ cls: "pd-tm-roles" });
      row.createSpan({ cls: "pd-tm-rolelbl", text: label });
      const sw = row.createSpan({ cls: "pd-tm-swatches" });
      keys.forEach((k) => {
        const s = sw.createSpan({ cls: "pd-tm-sw", attr: { title: k } });
        s.style.background = r.roles[k];
      });
    });
  }

  private themeCard(grid: HTMLElement, def: ThemeDef, curId: string): HTMLElement {
    const card = grid.createDiv({ cls: "pd-tm-card" + (def.id === curId ? " is-on" : ""), attr: { title: def.source, role: "button", tabindex: "0" } });
    const strips = card.createDiv({ cls: "pd-tm-strips" });
    Object.values(def.variants).forEach((v) => {
      const strip = strips.createDiv({ cls: "pd-tm-strip" });
      strip.style.background = v.bg;
      [v.card, v.accent, v.ok, v.warn, v.bad].forEach((c) => (strip.createSpan().style.background = c));
    });
    const nm = card.createDiv({ cls: "pd-tm-nm" });
    nm.createSpan({ text: def.label });
    nm.createSpan({ cls: "pd-ap-hint", text: Object.keys(def.variants).map((m) => MODE_TXT[m]).join(" · ") });
    return card;
  }

  private actBtn(host: HTMLElement, text: string, fn: () => void): void {
    const b = host.createEl("button", { cls: "pd-tm-actbtn", text });
    b.onclick = (e) => { e.stopPropagation(); fn(); };
  }

  /** Màu CSS (kể cả var(--…) của Obsidian) → hex, để chụp lại màu Theo Obsidian. */
  private toHex(css: string): string {
    const direct = normHex(css);
    if (direct) return direct;
    const probe = activeDocument.body.createDiv();
    probe.style.color = css;
    const m = getComputedStyle(probe).color.match(/[\d.]+/g) ?? ["0", "0", "0"];
    probe.remove();
    return "#" + m.slice(0, 3).map((x) => Math.round(Number(x)).toString(16).padStart(2, "0")).join("");
  }

  /** Mode mà dashboard đích đang hiện (bản sáng hay tối của Theme). */
  private shownMode(): "light" | "dark" {
    const cur = this.deps.themeOf(this.target);
    return resolveThemeRoles(cur.id, cur.mode, this.deps.obsidianIsDark())?.mode ?? (this.deps.obsidianIsDark() ? "dark" : "light");
  }

  private discardDraft(): void {
    userThemes.setDraft(null);
    this.deps.preview(this.target, null);
    this.syncSurface();
    this.render();
  }

  private startEdit(def: ThemeDef, editingId?: string): void {
    const pending = userThemes.draftFor(this.target);
    if (pending && pending.editingId === editingId) {
      this.editor = { initial: pending.data, editingId };
      return this.render();
    }
    if (def.id !== "obsidian") return this.captureEdit(def, editingId);
    void confirmModal(this.app, vt("Theo Obsidian đang đọc màu theme Obsidian đang chạy. Tuỳ chỉnh sẽ CHỤP LẠI màu hiện tại thành Theme riêng — sau đó không đổi theo Obsidian nữa. Tiếp tục?")).then((ok) => {
      if (ok) this.captureEdit(def, editingId);
    });
  }

  /** Chụp màu của `def` thành bản nháp và mở trình sửa. */
  private captureEdit(def: ThemeDef, editingId?: string): void {
    const variants: UserThemeData["variants"] = {};
    for (const [m, v] of Object.entries(def.variants)) {
      const mode = m === "auto" ? (this.deps.obsidianIsDark() ? "dark" : "light") : (m as "light" | "dark");
      const hex = Object.fromEntries(Object.entries(v).map(([k, c]) => [k, this.toHex(String(c))]));
      variants[mode] = fillVariantFrom(hex);
    }
    this.editor = { initial: { name: editingId ? def.label : cleanThemeName(vt("{label} của tôi", { label: def.label })), variants }, editingId };
    this.render();
  }

  private renderImport(): void {
    renderThemeImport(this.contentEl.createDiv({ cls: "pd-te" }), {
      onSave: async (data) => {
        const id = await userThemes.save(data);
        this.importing = false;
        await this.pick(id);
      },
      onCancel: () => { this.importing = false; this.render(); },
    });
  }

  private renderEditor(): void {
    const e = this.editor!;
    renderThemeEditor(this.contentEl.createDiv({ cls: "pd-te" }), {
      initial: e.initial,
      editingId: e.editingId,
      initialMode: (this.editMode = this.shownMode()),
      onMode: (m) => { this.editMode = m; this.deps.preview(this.target, DRAFT_ID, m); this.syncSurface(); },
      onPreview: (d) => {
        userThemes.setDraft(d ? { data: { name: d.label, variants: d.variants }, editingId: e.editingId, target: this.target } : null);
        this.deps.preview(this.target, d ? DRAFT_ID : null, d ? this.editMode : undefined);
        this.syncSurface();
      },
      onSave: async (data, id) => {
        const newId = await userThemes.save(data, id);
        userThemes.setDraft(null);
        this.editor = null;
        await this.pick(newId);
      },
      onCancel: () => { this.editor = null; this.render(); },
    });
  }

  private async duplicate(id: string): Promise<void> {
    const e = userThemes.get(id);
    if (!e) return;
    await userThemes.save({ ...e.data, name: cleanThemeName(vt("{name} (bản sao)", { name: e.data.name })) });
    this.render();
  }

  private async exportJson(id: string): Promise<void> {
    const e = userThemes.get(id);
    if (!e) return;
    await navigator.clipboard.writeText(JSON.stringify(toDtcg(e.data), null, 2));
    new Notice(vt("Đã chép JSON của \"{name}\" vào clipboard.", { name: e.data.name }));
  }

  private async remove(id: string): Promise<void> {
    const e = userThemes.get(id);
    if (!e || !(await confirmModal(this.app, vt("Xoá Theme \"{name}\"? Dashboard đang dùng nó sẽ về Theme mặc định.", { name: e.data.name })))) return;
    await userThemes.remove(id);
    await this.deps.onDeleted(id);
    this.syncSurface();
    this.render();
  }

  /** Dashboard phía sau đã đổi màu: sao lại bề mặt theme sang chính hộp thoại để nó đổi theo. */
  private syncSurface(): void {
    const src = activeDocument.querySelector<HTMLElement>(".pd-root");
    if (src) copyThemeSurface(src, this.modalEl);
  }

  private async pick(themeId: string): Promise<void> {
    if (userThemes.draftFor(this.target)) userThemes.setDraft(null); // chọn Theme khác = bỏ bản nháp
    await this.deps.apply(this.target, themeId);
    this.syncSurface();
    this.render();
  }

  onClose(): void {
    // Đóng bằng ✕/Esc giữa lúc sửa: GIỮ bản nháp trên dashboard để xem (chưa lưu). Lưu/Bỏ ở popover hoặc khi mở lại.
    this.editor = null;
    // Đang xem tab Mode khác lúc đóng → trả dashboard về Mode của chính nó (vẫn giữ bản nháp).
    if (userThemes.draftFor(this.target)) this.deps.preview(this.target, DRAFT_ID);
    this.contentEl.empty();
  }
}

/** Bù vai trò thiếu rồi ép kiểu: nguồn là Theme có sẵn nên luôn đủ 4 vai trò bắt buộc. */
function fillVariantFrom(hex: Record<string, string>): UserVariant {
  return fillVariant(hex);
}
