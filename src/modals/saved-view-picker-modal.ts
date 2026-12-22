// MS — modal chọn 1 saved view có sẵn.
import { App, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { CollectionDef, SavedViewDef } from "../types";
import { vt } from "../i18n";

export class SavedViewPickerModal extends PdModal {
  constructor(
    app: App,
    private views: SavedViewDef[],
    private collections: CollectionDef[],
    private onPick: (viewId: string) => void,
    private title: string = vt("Chọn Saved View")
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-add-modal");
    contentEl.createEl("h3", { text: this.title });
    const grid = contentEl.createDiv({ cls: "pd-add-grid" });
    for (const view of this.views) {
      const collection = this.collections.find((c) => c.id === view.collectionId);
      const card = grid.createDiv({ cls: "pd-add-card" });
      const ic = card.createDiv({ cls: "pd-add-ic" });
      setIcon(ic, "database-zap");
      const t = card.createDiv({ cls: "pd-add-t" });
      t.createDiv({ cls: "pd-add-title", text: view.name });
      t.createDiv({ cls: "pd-add-desc", text: `${collection?.name || "Entity"} · ${view.config.view}` });
      card.onclick = () => {
        this.onPick(view.id);
        this.close();
      };
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
