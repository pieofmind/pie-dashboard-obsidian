// Hộp xác nhận dùng chung thay cho `window.confirm` (bot duyệt Obsidian cấm no-alert).
import { App } from "obsidian";
import { PdModal } from "../pd-modal";
import { vt } from "../i18n";

export interface ConfirmOpts {
  /** Chữ nút đồng ý; mặc định "OK". */
  okText?: string;
  /** Nút đồng ý màu cảnh báo (thao tác xoá). */
  warning?: boolean;
}

export class ConfirmModal extends PdModal {
  private ok = false;

  constructor(app: App, private message: string, private opts: ConfirmOpts, private done: (ok: boolean) => void) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    for (const line of this.message.split("\n")) contentEl.createEl("p", { text: line });
    const btns = contentEl.createDiv({ cls: "modal-button-container" });
    btns.createEl("button", { text: vt("Huỷ") }).onclick = () => this.close();
    const ok = btns.createEl("button", { cls: this.opts.warning ? "mod-warning" : "mod-cta", text: this.opts.okText ?? "OK" });
    ok.onclick = () => {
      this.ok = true;
      this.close();
    };
  }

  onClose(): void {
    this.contentEl.empty();
    this.done(this.ok);
  }
}

/** Mở hộp xác nhận; true khi bấm nút đồng ý, false khi Huỷ / Esc / đóng. */
export function confirmModal(app: App, message: string, opts: ConfirmOpts = {}): Promise<boolean> {
  return new Promise((resolve) => new ConfirmModal(app, message, opts, resolve).open());
}

/** Hỏi trước khi xoá dashboard, nói luôn cách lấy lại. */
export function confirmDeleteDashboard(app: App, name: string): Promise<boolean> {
  const how = vt("File của dashboard bị xoá theo cài đặt \"Deleted files\" của Obsidian (mặc định: thùng rác của máy). Muốn lấy lại, đưa file đó về thư mục dashboard. Dữ liệu trong vault không bị xoá.");
  return confirmModal(app, `${vt("Xoá dashboard \"{name}\"?", { name })}\n${how}`, { okText: vt("Xoá"), warning: true });
}
