// MS — modal lưu dashboard hiện tại thành template.
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { nonEmpty } from "../config-fields";
import { vt } from "../i18n";

export class SaveTemplateModal extends PdModal {
  private name = "";
  private desc = "";

  constructor(app: App, private dashboardName: string, private onSave: (name: string, desc?: string) => void | Promise<void>) {
    super(app);
    this.name = dashboardName;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: "Save as template" });
    new Setting(contentEl).setName(vt("Tên template")).addText((t) =>
      t.setValue(this.name).onChange((v) => (this.name = v))
    );
    new Setting(contentEl).setName(vt("Mô tả")).addText((t) =>
      t.setPlaceholder(vt("Dashboard cá nhân/doanh nghiệp...")).onChange((v) => (this.desc = v))
    );
    new Setting(contentEl)
      .addButton((b) => b.setButtonText(vt("Lưu template")).setCta().onClick(() => this.save()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private save(): void {
    const name = nonEmpty(this.name);
    if (!name) {
      new Notice(vt("Cần nhập tên template"));
      return;
    }
    void this.onSave(name, nonEmpty(this.desc));
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
