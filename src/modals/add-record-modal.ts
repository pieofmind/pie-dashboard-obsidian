import { App, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import type { NewRecordPlan } from "../data/new-record";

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
    contentEl.createEl("h3", { text: "Thêm bản ghi" });

    const where = this.plan.folder || "gốc vault";
    const props = [...Object.entries(this.plan.seed).map(([k, v]) => (v ? `${k}: ${v}` : k)), ...this.plan.blanks];
    contentEl.createDiv({
      cls: "pd-hint",
      text: `Tạo note trong "${where}"${props.length ? ` với property: ${props.join(", ")}` : ""}.`,
    });

    new Setting(contentEl).setName("Tên").addText((t) => {
      t.setPlaceholder("Tên bản ghi").onChange((v) => (this.title = v));
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") this.submit();
      });
      window.setTimeout(() => t.inputEl.focus(), 0);
    });

    new Setting(contentEl)
      .addButton((b) => b.setButtonText("Tạo").setCta().onClick(() => this.submit()))
      .addButton((b) => b.setButtonText("Huỷ").onClick(() => this.close()));
  }

  private submit(): void {
    this.onSubmit(this.title);
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
