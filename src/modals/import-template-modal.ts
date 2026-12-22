// MS — modal import template từ JSON.
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { SavedDashboardTemplate } from "../types";
import { at } from "../data/json-read";
import { vt } from "../i18n";

export class ImportTemplateModal extends PdModal {
  private textEl?: HTMLTextAreaElement;

  constructor(app: App, private onImport: (template: SavedDashboardTemplate) => void | Promise<void>) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: "Import template JSON" });
    const ta = contentEl.createEl("textarea", { cls: "pd-config-json" });
    ta.rows = 14;
    ta.placeholder = "{ \"id\": \"tpl_...\", \"name\": \"...\", \"bundle\": { ... } }";
    this.textEl = ta;
    new Setting(contentEl)
      .addButton((b) => b.setButtonText("Import").setCta().onClick(() => this.import()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private import(): void {
    try {
      const parsed: unknown = JSON.parse(this.textEl?.value || "");
      if (!parsed || !at(parsed, "name") || !at(parsed, "bundle") || !Array.isArray(at(parsed, "bundle", "widgets"))) {
        new Notice(vt("Template JSON thiếu name hoặc bundle.widgets"));
        return;
      }
      void this.onImport(parsed as SavedDashboardTemplate);
      this.close();
    } catch (e) {
      new Notice(vt("JSON không hợp lệ: ") + (e as Error).message);
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
