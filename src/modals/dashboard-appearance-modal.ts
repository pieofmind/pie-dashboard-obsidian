// MS — modal chỉnh giao diện (theme/cover) dashboard.
import { App, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { DashboardCoverConfig, DashboardDef, DashboardThemeConfig, DashboardThemeId } from "../types";
import { THEME_PRESETS, getThemePreset } from "../themes";
import { ImageSuggestModal } from "./image-suggest-modal";
import { nonEmpty } from "../config-fields";
import { vt } from "../i18n";

export class DashboardAppearanceModal extends PdModal {
  private themeId: string;
  private coverKind: DashboardCoverConfig["kind"];
  private coverSrc: string;
  private coverPosition: string;
  private coverHeight: string;
  private role: "editor" | "viewer";

  constructor(
    app: App,
    dashboard: DashboardDef,
    theme: DashboardThemeConfig | undefined,
    cover: DashboardCoverConfig | undefined,
    private onSave: (patch: { theme: DashboardThemeConfig; cover: DashboardCoverConfig; role: "editor" | "viewer" }) => void | Promise<void>
  ) {
    super(app);
    const resolved = getThemePreset(theme?.id);
    this.themeId = resolved.id;
    this.coverKind = cover?.kind || "gradient";
    this.coverSrc = cover?.src || "";
    this.coverPosition = cover?.position || "center";
    this.coverHeight = String(cover?.height || 140);
    this.role = dashboard.role || "editor";
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: "Theme & Cover" });

    new Setting(contentEl).setName("Theme preset").addDropdown((d) => {
      Object.values(THEME_PRESETS).forEach((preset) => { d.addOption(preset.id, preset.label); });
      d.setValue(this.themeId).onChange((v) => (this.themeId = v));
    });

    new Setting(contentEl).setName("Dashboard role").addDropdown((d) => {
      d.addOption("editor", "editor").addOption("viewer", "viewer");
      d.setValue(this.role).onChange((v) => (this.role = v as "editor" | "viewer"));
    });

    new Setting(contentEl).setName("Cover kind").addDropdown((d) => {
      ["gradient", "image", "url", "none"].forEach((kind) => { d.addOption(kind, kind); });
      d.setValue(this.coverKind).onChange((v) => (this.coverKind = v as DashboardCoverConfig["kind"]));
    });

    let srcInput: import("obsidian").TextComponent | undefined;
    const srcSetting = new Setting(contentEl).setName("Cover src");
    srcSetting.addText((t) => {
      srcInput = t;
      t.setPlaceholder(vt("vault path hoặc https://..."));
      t.setValue(this.coverSrc).onChange((v) => (this.coverSrc = v));
    });
    srcSetting.addExtraButton((b) =>
      b
        .setIcon("image")
        .setTooltip(vt("Chọn ảnh trong vault"))
        .onClick(() =>
          new ImageSuggestModal(this.app, (path) => {
            this.coverSrc = path;
            srcInput?.setValue(path);
          }).open()
        )
    );

    new Setting(contentEl).setName("Cover position").addDropdown((d) => {
      ["center", "top", "bottom", "left", "right"].forEach((pos) => { d.addOption(pos, pos); });
      d.setValue(this.coverPosition).onChange((v) => (this.coverPosition = v));
    });

    new Setting(contentEl).setName("Cover height").addText((t) => {
      t.inputEl.type = "number";
      t.setValue(this.coverHeight).onChange((v) => (this.coverHeight = v));
    });

    new Setting(contentEl)
      .addButton((b) => b.setButtonText(vt("Lưu giao diện")).setCta().onClick(() => this.save()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private save(): void {
    const theme = getThemePreset(this.themeId as DashboardThemeId);
    const height = Number(this.coverHeight);
    void this.onSave({
      theme,
      role: this.role,
      cover: {
        kind: this.coverKind,
        src: nonEmpty(this.coverSrc),
        position: nonEmpty(this.coverPosition),
        height: Number.isFinite(height) && height > 0 ? height : 140,
      },
    });
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
