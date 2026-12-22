import { App, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import type { NewRecordPlan } from "../data/new-record";
import { vt } from "../i18n";

/**
 * ADR-0009 — hỏi tên rồi tạo Bản ghi mới. Modal CHỈ thu tên; nơi đặt và property do
 * planNewRecord (thuần, có test) quyết, hiện ra đây để người dùng thấy trước khi bấm.
 */
export class AddRecordModal extends PdModal {
  private title = "";

  constructor(app: App, private plan: NewRecordPlan, private onSubmit: (title: string) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: vt("Thêm bản ghi") });

    const where = this.plan.folder || vt("gốc vault");
    const props = [...Object.entries(this.plan.seed).map(([k, v]) => (v ? `${k}: ${v}` : k)), ...this.plan.blanks];
    contentEl.createDiv({
      cls: "pd-hint",
      text: vt("Tạo note trong \"{where}\"{v1}.", { where, v1: props.length ? vt(" với property: {v0}", { v0: props.join(", ") }) : "" }),
    });

    new Setting(contentEl).setName(vt("Tên")).addText((t) => {
      t.setPlaceholder(vt("Tên bản ghi")).onChange((v) => (this.title = v));
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") this.submit();
      });
      window.setTimeout(() => t.inputEl.focus(), 0);
    });

    new Setting(contentEl)
      .addButton((b) => b.setButtonText(vt("Tạo")).setCta().onClick(() => this.submit()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private submit(): void {
    this.onSubmit(this.title);
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
