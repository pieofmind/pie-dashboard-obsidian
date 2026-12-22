// MS — modal thêm saved view.
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { CollectionDef, EntitySchema, SavedViewDef } from "../types";
import { inferFamily, isWidgetFamilyCompatible } from "../data/entity-schema";
import { nonEmpty } from "../config-fields";
import { renderViewFormFields, buildViewConfigFromDraft } from "./view-form";
import { vt } from "../i18n";

export class AddViewModal extends PdModal {
  private draft: Record<string, string> = {
    view: "list",
  };
  /** S17.6 (AD-12 R4, AC7/AC8) — Entity DÙNG ĐƯỢC với widget đích: lọc `collections` qua
   * `isWidgetFamilyCompatible()` theo `widgetFamilies`. Widget đích KHÔNG khai `families`
   * (`undefined`/rỗng) → hàm kiểm trả `true` cho mọi family ⇒ danh sách này y hệt `collections`
   * gốc (AC8, tương thích ngược — không làm vỡ widget cũ). `family` của Entity đọc override đã
   * lưu (`collection.schema?.family`) trước, thiếu thì suy từ hình dạng nguồn (`inferFamily`),
   * CÙNG thứ tự ưu tiên với `mergeEntitySchema()` — không cần đọc mẫu item/kho công bố (không có
   * ở đây), chỉ cần đủ để LỌC danh sách, không phải hoà schema đầy đủ. */
  private eligibleCollections: CollectionDef[];

  constructor(
    app: App,
    private collections: CollectionDef[],
    private onSave: (def: SavedViewDef) => void | Promise<void>,
    /** S17.6 (AC7/AC8) — family widget đích khai được (`WidgetDef.data.families`); thiếu = mọi family. */
    private widgetFamilies?: EntitySchema["family"][]
  ) {
    super(app);
    this.eligibleCollections = collections.filter((c) =>
      isWidgetFamilyCompatible(this.widgetFamilies, c.schema?.family ?? inferFamily(c.source))
    );
    this.draft.collectionId = this.eligibleCollections[0]?.id || "";
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: vt("Thêm View") });
    if (!this.eligibleCollections.length) {
      contentEl.createDiv({ cls: "pd-config-hint", text: vt("Chưa có entity nào phù hợp. Tạo Entity trước.") });
      new Setting(contentEl).addButton((b) => b.setButtonText(vt("Đóng")).onClick(() => this.close()));
      return;
    }

    renderViewFormFields(contentEl, this.draft, this.eligibleCollections, "editable");

    new Setting(contentEl)
      .addButton((b) => b.setButtonText(vt("Tạo view")).setCta().onClick(() => this.save()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private save(): void {
    const collection = this.eligibleCollections.find((c) => c.id === this.draft.collectionId);
    if (!collection) {
      new Notice(vt("Cần chọn entity"));
      return;
    }
    const result = buildViewConfigFromDraft(this.draft);
    if ("error" in result) {
      new Notice(result.error);
      return;
    }
    void this.onSave({
      id: "v_" + Math.random().toString(36).slice(2, 9),
      collectionId: collection.id,
      name: nonEmpty(this.draft.name) || `${collection.name} ${result.config.view}`,
      config: result.config,
      query: result.query,
    });
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
