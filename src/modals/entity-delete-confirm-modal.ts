// #63 màn 14 (Q15) — hỏi xác nhận trước khi xoá Entity có Quan hệ / widget / trường tính toán đang dùng.
import { App, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import type { CollectionDef } from "../types";
import type { DeleteImpact } from "../data/relation-model";
import { vt } from "../i18n";

/** Nhãn khoá phía một: "title" = tên note. */
export const keyLabel = (f: string): string => (f === "title" ? vt("Tên note") : f);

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
    contentEl.createEl("h3", { text: vt("Xoá Entity \"{name}\"?", { name: this.entity.name }) });
    const src = this.entity.source as { kind: string; path?: unknown };
    const where = src.kind === "folder" && typeof src.path === "string" ? vt("thư mục {path}/ và các note", { path: src.path }) : vt("dữ liệu nguồn");
    contentEl.createDiv({ cls: "pd-config-hint", text: vt("Entity chỉ là cách đọc dữ liệu: {where} vẫn giữ nguyên trong vault.", { where }) });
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
    sec(vt("{length} Quan hệ xoá cùng", { length: relations.length }), relations.map((r) => ["git-fork", `${this.nameOf(r.fromEntity)} → ${this.nameOf(r.toEntity)}`, vt("khoá {fromField} → {v1}", { fromField: r.fromField, v1: keyLabel(r.toField) })]));
    sec(vt("{length} widget hiện khối lỗi tới khi sửa", { length: widgets.length }), widgets.map((w) => ["layout-dashboard", w.title, `${w.type} · Dashboard ${w.dashboardName}`]));
    sec(vt("{length} trường tính toán dùng Field qua Quan hệ", { length: calculated.length }), calculated.map((c) => ["hash", c.label, vt("trên {entityName} · dùng {expr}", { entityName: c.entityName, expr: c.expr })]));
    sec(vt("Rời {length} Dashboard đang gắn", { length: dashboards.length }), dashboards.map((d) => ["layout-dashboard", d.dashboardName, ""]));
    const btns = contentEl.createDiv({ cls: "modal-button-container" });
    btns.createEl("button", { text: vt("Huỷ") }).onclick = () => this.close();
    const ok = btns.createEl("button", { cls: "mod-warning", text: relations.length ? vt("Xoá Entity và {length} Quan hệ", { length: relations.length }) : vt("Xoá Entity") });
    ok.onclick = () => {
      this.close();
      this.onConfirm();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
