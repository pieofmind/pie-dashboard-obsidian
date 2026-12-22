// MS — modal thêm widget vào dashboard.
import { App, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { WidgetRegistry } from "../registry";
import { CollectionDef, SavedViewDef } from "../types";
import { SavedViewPickerModal } from "./saved-view-picker-modal";
import { vt } from "../i18n";

/** Modal chọn loại widget để thêm. */
export class AddWidgetModal extends PdModal {
  constructor(
    app: App,
    private registry: WidgetRegistry,
    private onPick: (type: string) => void,
    private onPickSavedView?: (viewId: string) => void,
    private onPickSavedViewKpi?: (viewId: string) => void,
    private savedViews: SavedViewDef[] = [],
    private collections: CollectionDef[] = []
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-add-modal");
    contentEl.createEl("h3", { text: vt("Thêm widget") });
    const grid = contentEl.createDiv({ cls: "pd-add-grid" });

    if (this.savedViews.length && this.onPickSavedView) {
      const card = grid.createDiv({ cls: "pd-add-card" });
      const ic = card.createDiv({ cls: "pd-add-ic" });
      setIcon(ic, "panel-top-open");
      const t = card.createDiv({ cls: "pd-add-t" });
      t.createDiv({ cls: "pd-add-title", text: vt("Collection từ Saved View") });
      t.createDiv({ cls: "pd-add-desc", text: vt("Dùng lại entity + view đã lưu") });
      card.onclick = () => {
        this.close();
        new SavedViewPickerModal(this.app, this.savedViews, this.collections, this.onPickSavedView!).open();
      };
    }

    if (this.savedViews.length && this.onPickSavedViewKpi) {
      const card = grid.createDiv({ cls: "pd-add-card" });
      const ic = card.createDiv({ cls: "pd-add-ic" });
      setIcon(ic, "badge-plus");
      const t = card.createDiv({ cls: "pd-add-t" });
      t.createDiv({ cls: "pd-add-title", text: vt("KPI từ Saved View") });
      t.createDiv({ cls: "pd-add-desc", text: vt("Tạo KPI count từ entity + view đã lưu") });
      card.onclick = () => {
        this.close();
        new SavedViewPickerModal(this.app, this.savedViews, this.collections, this.onPickSavedViewKpi!, "KPI").open();
      };
    }

    for (const def of this.registry.list()) {
      const card = grid.createDiv({ cls: "pd-add-card" });
      const ic = card.createDiv({ cls: "pd-add-ic" });
      setIcon(ic, def.icon);
      const t = card.createDiv({ cls: "pd-add-t" });
      t.createDiv({ cls: "pd-add-title", text: def.title });
      t.createDiv({ cls: "pd-add-desc", text: def.desc || vt("Cấu hình JSON") });
      card.onclick = () => {
        this.onPick(def.type);
        this.close();
      };
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
