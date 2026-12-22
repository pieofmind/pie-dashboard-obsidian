// MS — modal đổi tên dashboard.
import { App, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { vt } from "../i18n";

/**
 * S14.22 — đổi tên dashboard. Một ô nhập, Enter để lưu.
 * Chuẩn hoá/validate KHÔNG làm ở đây mà ở normalizeDashboardName (thuần, test được) — modal chỉ
 * thu chuỗi thô rồi trả về cho người gọi.
 */
export class RenameDashboardModal extends PdModal {
  private name: string;

  constructor(app: App, currentName: string, private onSubmit: (raw: string) => void | Promise<void>) {
    super(app);
    this.name = currentName;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: vt("Đổi tên dashboard") });
    new Setting(contentEl).setName(vt("Tên")).addText((t) => {
      t.setValue(this.name).onChange((v) => (this.name = v));
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") this.submit();
      });
      window.setTimeout(() => t.inputEl.select(), 0);
    });
    new Setting(contentEl)
      .addButton((b) => b.setButtonText(vt("Lưu")).setCta().onClick(() => this.submit()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private submit(): void {
    void this.onSubmit(this.name);
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
