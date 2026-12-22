// MS — modal chọn 1 entity có sẵn.
import { App, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { CollectionDef } from "../types";
import { describeCollectionSource } from "../data/source-summary";
import { vt } from "../i18n";

/**
 * S21.3 (AC1/AC2, AD-12 R8) — MỘT control chọn nguồn duy nhất (AC1 đã đổi 2026-07-24, xem Dev
 * Agent Record): liệt kê MỌI Entity trong store, mỗi dòng tên + mô tả nguồn đọc được
 * (describeCollectionSource, dùng lại — KHÔNG viết lại, AC2) + số widget đang dùng (usageOf,
 * thường là countWidgetsUsingCollection() trên TOÀN BỘ dashboard). MỤC CUỐI luôn là
 * "+ Tạo nguồn mới…" (AC1b) — một MỤC trong danh sách, không phải nút riêng đứng cạnh: tạo nguồn
 * là việc của Quản lý dữ liệu, đứng ngang hàng với việc CHỌN là đúng thứ gây hiểu nhầm ban đầu.
 * Mục này LUÔN có mặt kể cả `collections` rỗng (AC1c — vault mới 0 Entity không được cụt đường).
 * Mẫu dựng theo SavedViewPickerModal ở trên (Dev Notes story: "mẫu sẵn").
 */
export class EntityPickerModal extends PdModal {
  constructor(
    app: App,
    private collections: CollectionDef[],
    /** Số widget đang dùng 1 Entity — tách hàm để modal không tự đọc store trực tiếp (dễ test/mock). */
    private usageOf: (collectionId: string) => number,
    private onPick: (collectionId: string) => void,
    private title: string = vt("Chọn nguồn dữ liệu")
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-add-modal");
    contentEl.createEl("h3", { text: this.title });
    // Danh sách rỗng vẫn phải nói rõ, không im lặng hiện lưới trống. Đường thoát là nút
    // "Tạo nguồn mới…" bên ngoài picker (luôn hiện) — không cụt đường.
    if (!this.collections.length) {
      contentEl.createEl("p", { cls: "pd-config-hint", text: vt("Chưa có Entity nào — dùng \"Tạo nguồn mới…\" để tạo nguồn đầu tiên.") });
    }
    const grid = contentEl.createDiv({ cls: "pd-add-grid" });
    for (const collection of this.collections) {
      const card = grid.createDiv({ cls: "pd-add-card" });
      const ic = card.createDiv({ cls: "pd-add-ic" });
      setIcon(ic, "database");
      const t = card.createDiv({ cls: "pd-add-t" });
      t.createDiv({ cls: "pd-add-title", text: collection.name });
      t.createDiv({ cls: "pd-add-desc", text: describeCollectionSource(collection) });
      const usageCount = this.usageOf(collection.id);
      t.createDiv({ cls: "pd-add-desc pd-entity-pick-usage", text: vt("{usageCount} widget đang dùng", { usageCount }) });
      card.onclick = () => {
        this.onPick(collection.id);
        this.close();
      };
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
