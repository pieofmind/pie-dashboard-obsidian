// #63 màn 14 (Q15) — hỏi xác nhận trước khi xoá Entity có Quan hệ / widget / trường tính toán đang dùng.
import { App, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import type { CollectionDef } from "../types";
import type { DeleteImpact } from "../data/relation-model";

/** Nhãn khoá phía một: "title" = tên note. */
export const keyLabel = (f: string): string => (f === "title" ? "Tên note" : f);

/** Hộp "Xoá Entity …?" liệt kê những gì hỏng; `onConfirm` chỉ chạy khi bấm nút xoá. */
export class EntityDeleteConfirmModal extends PdModal {
  constructor(
    app: App,
    private entity: CollectionDef,
    private impact: DeleteImpact,
    private nameOf: (id: string) => string,
    private onConfirm: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    const { relations, widgets, calculated, dashboards } = this.impact;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: `Xoá Entity "${this.entity.name}"?` });
    const src = this.entity.source as { kind: string; path?: unknown };
    const where = src.kind === "folder" && typeof src.path === "string" ? `thư mục ${src.path}/ và các note` : "dữ liệu nguồn";
    contentEl.createDiv({ cls: "pd-config-hint", text: `Entity chỉ là cách đọc dữ liệu: ${where} vẫn giữ nguyên trong vault.` });
    const sec = (label: string, rows: Array<[string, string, string]>) => {
      if (!rows.length) return;
      const el = contentEl.createDiv({ cls: "pd-ap-sec" });
      el.createDiv({ cls: "pd-ap-lbl", text: label });
      for (const [icon, title, sub] of rows) {
        const row = el.createDiv({ cls: "pd-dm-row" });
        setIcon(row.createDiv({ cls: "pd-dm-row-ico" }), icon);
        const nm = row.createDiv({ cls: "pd-dm-row-nm" });
        nm.createEl("b", { text: title });
        if (sub) nm.createSpan({ text: sub });
      }
    };
    sec(`${relations.length} Quan hệ xoá cùng`, relations.map((r) => ["git-fork", `${this.nameOf(r.fromEntity)} → ${this.nameOf(r.toEntity)}`, `khoá ${r.fromField} → ${keyLabel(r.toField)}`]));
    sec(`${widgets.length} widget hiện khối lỗi tới khi sửa`, widgets.map((w) => ["layout-dashboard", w.title, `${w.type} · Dashboard ${w.dashboardName}`]));
    sec(`${calculated.length} trường tính toán dùng Field qua Quan hệ`, calculated.map((c) => ["hash", c.label, `trên ${c.entityName} · dùng ${c.expr}`]));
    sec(`Rời ${dashboards.length} Dashboard đang gắn`, dashboards.map((d) => ["layout-dashboard", d.dashboardName, ""]));
    const btns = contentEl.createDiv({ cls: "modal-button-container" });
    btns.createEl("button", { text: "Huỷ" }).onclick = () => this.close();
    const ok = btns.createEl("button", { cls: "mod-warning", text: relations.length ? `Xoá Entity và ${relations.length} Quan hệ` : "Xoá Entity" });
    ok.onclick = () => {
      this.close();
      this.onConfirm();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
