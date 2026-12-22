// MS — modal import dashboard từ JSON.
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { DashboardDef, SavedDashboardBundle } from "../types";
import { at } from "../data/json-read";
import { vt } from "../i18n";

export class ImportDashboardModal extends PdModal {
  private textEl?: HTMLTextAreaElement;

  constructor(app: App, private onImport: (dashboard: SavedDashboardBundle | DashboardDef) => void | Promise<void>) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: "Import dashboard JSON" });
    const ta = contentEl.createEl("textarea", { cls: "pd-config-json" });
    ta.rows = 14;
    ta.placeholder = '{ "name": "Ops Dashboard", "dashboard": { ... }, "collections": [ ... ], "views": [ ... ] }';
    this.textEl = ta;
    new Setting(contentEl)
      .addButton((b) => b.setButtonText("Import").setCta().onClick(() => this.import()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private import(): void {
    try {
      const parsed: unknown = JSON.parse(this.textEl?.value || "");
      const isBundle = Array.isArray(at(parsed, "dashboard", "widgets"));
      const isLegacyDashboard = !!at(parsed, "name") && Array.isArray(at(parsed, "widgets"));
      if (!parsed || (!isBundle && !isLegacyDashboard)) {
        new Notice(vt("Dashboard JSON thiếu dashboard/widgets hợp lệ"));
        return;
      }
      void this.onImport(parsed as SavedDashboardBundle | DashboardDef);
      this.close();
    } catch (e) {
      new Notice(vt("JSON không hợp lệ: ") + (e as Error).message);
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
