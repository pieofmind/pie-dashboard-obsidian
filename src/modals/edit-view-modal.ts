// MS — modal sửa saved view.
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { CollectionDef, SavedViewDef } from "../types";
import { CollectionQuery, CollectionViewConfig } from "../data/source-types";
import { renderViewFormFields, buildViewConfigFromDraft, draftFromView } from "./view-form";
import { vt } from "../i18n";

/**
 * S22.1 (AC1/AC2/AC4) — sửa CÁCH HIỂN THỊ của một View đã có ngay tại Data Manager. Dùng lại
 * renderViewFormFields()/buildViewConfigFromDraft() y hệt AddViewModal — KHÔNG dựng form thứ hai
 * (AC2). Entity chỉ XEM (readonly) — collectionId của View KHÔNG đổi được (AC4).
 */
export class EditViewModal extends PdModal {
  private draft: Record<string, string>;

  constructor(
    app: App,
    private view: SavedViewDef,
    private collections: CollectionDef[],
    /** Trả `false` (không ném) khi lưu thất bại — giống hợp đồng store.updateViewConfig(). */
    private onSave: (
      viewId: string,
      patch: { config?: Partial<CollectionViewConfig>; query?: CollectionQuery }
    ) => Promise<boolean>
  ) {
    super(app);
    this.draft = draftFromView(view);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: vt("Sửa view") });
    renderViewFormFields(contentEl, this.draft, this.collections, "readonly");
    new Setting(contentEl)
      .addButton((b) => b.setButtonText(vt("Lưu")).setCta().onClick(() => this.save()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private async save(): Promise<void> {
    const result = buildViewConfigFromDraft(this.draft);
    if ("error" in result) {
      new Notice(result.error);
      return;
    }
    const ok = await this.onSave(this.view.id, { config: result.config, query: result.query });
    if (!ok) {
      new Notice(vt("Không lưu được view"));
      return;
    }
    new Notice(vt("Đã lưu view"));
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
