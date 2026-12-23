// MS — modal quản lý danh sách dashboard.
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { DashboardDef } from "../types";
import { vt } from "../i18n";
import { confirmDeleteDashboard } from "./confirm-modal";

export class DashboardManagerModal extends PdModal {
  constructor(
    app: App,
    private dashboards: DashboardDef[],
    private onRename: (id: string, name: string) => Promise<boolean>,
    private onDuplicate: (id: string, name?: string) => Promise<DashboardDef | null>,
    private onDelete: (id: string) => Promise<boolean>,
    private onRefresh: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: "Dashboard Manager" });

    for (const dashboard of this.dashboards) {
      let draft = dashboard.name;
      new Setting(contentEl)
        .setName(dashboard.role || "editor")
        .setDesc(dashboard.locked ? "locked" : "editable")
        .addText((t) => t.setValue(dashboard.name).onChange((v) => (draft = v)))
        .addButton((b) =>
          b.setButtonText(vt("Lưu")).onClick(async () => {
            const ok = await this.onRename(dashboard.id, draft);
            if (!ok) new Notice(vt("Tên dashboard không hợp lệ"));
            else {
              new Notice(vt("Đã lưu dashboard"));
              this.onRefresh();
            }
          })
        )
        .addExtraButton((b) =>
          b.setIcon("copy").setTooltip("Duplicate dashboard").onClick(async () => {
            const duplicated = await this.onDuplicate(dashboard.id);
            if (!duplicated) new Notice(vt("Không thể duplicate dashboard"));
            else {
              new Notice(vt("Đã duplicate: {name}", { name: duplicated.name }));
              this.close();
              this.onRefresh();
            }
          })
        )
        .addExtraButton((b) =>
          b.setIcon("trash-2").setTooltip(vt("Xoá dashboard")).onClick(async () => {
            if (!(await confirmDeleteDashboard(this.app, dashboard.name))) return;
            const ok = await this.onDelete(dashboard.id);
            if (!ok) new Notice(vt("Không thể xoá dashboard này"));
            else {
              new Notice(vt("Đã xoá dashboard"));
              this.close();
              this.onRefresh();
            }
          })
        );
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * S14.6 — Trình sửa menu sidebar. Danh sách PHẲNG (nhóm · nhãn · icon · loại · giá trị) vì
 * thêm/xoá dễ hơn cây lồng nhau; lưu xuống vẫn là nhóm (rowsToNavConfig).
 * Trước đây nav chỉ sửa được bằng cách vá data.json tay (Nguyên 2026-07-23).
 */

/* ============================================================
   S14.12 — Dòng sửa một "link item" (icon · nhãn · hành động), DÙNG CHUNG cho trình sửa menu
   sidebar và widget Link list. Trước đây widget bắt gõ JSON thô — khó dùng (Nguyên 2026-07-23).
   ============================================================ */
