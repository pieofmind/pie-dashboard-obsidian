// MS — modal chọn template dashboard.
import { App, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { builtinTemplates, DashboardTemplate } from "../templates/builtin-templates";
import { SavedDashboardTemplate } from "../types";
import { vt } from "../i18n";

/** Modal chọn template khi tạo dashboard mới. */
export class TemplatePickerModal extends PdModal {
  constructor(
    app: App,
    private customTemplates: SavedDashboardTemplate[],
    private onPick: (tpl: DashboardTemplate | SavedDashboardTemplate | null) => void | Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-add-modal");
    contentEl.createEl("h3", { text: vt("Tạo dashboard mới") });
    const grid = contentEl.createDiv({ cls: "pd-add-grid" });

    const blank = grid.createDiv({ cls: "pd-add-card" });
    setIcon(blank.createDiv({ cls: "pd-add-ic" }), "file-plus");
    const bt = blank.createDiv({ cls: "pd-add-t" });
    bt.createDiv({ cls: "pd-add-title", text: vt("Trống") });
    bt.createDiv({ cls: "pd-add-desc", text: vt("Bắt đầu từ số 0") });
    blank.onclick = () => {
      void this.onPick(null);
      this.close();
    };

    for (const category of ["Personal", "Business"] as const) {
      grid.createDiv({ cls: "pd-add-section", text: category });
      for (const tpl of builtinTemplates.filter((t) => t.category === category)) {
        const card = grid.createDiv({ cls: "pd-add-card pd-template-card" });
        card.setAttribute("data-theme", tpl.themeId);
        const ic = card.createDiv({ cls: "pd-add-ic" });
        setIcon(ic, tpl.icon);
        const t = card.createDiv({ cls: "pd-add-t" });
        const title = t.createDiv({ cls: "pd-add-title" });
        title.createSpan({ text: tpl.name });
        title.createSpan({ cls: "pd-template-dot" });
        t.createDiv({ cls: "pd-add-desc", text: tpl.desc });
        t.createDiv({ cls: "pd-template-meta", text: tpl.themeId });
        card.onclick = () => {
          void this.onPick(tpl);
          this.close();
        };
      }
    }

    if (this.customTemplates.length) {
      grid.createDiv({ cls: "pd-add-section", text: "Custom" });
      for (const tpl of this.customTemplates) {
        const card = grid.createDiv({ cls: "pd-add-card pd-template-card" });
        if (tpl.themeId) card.setAttribute("data-theme", tpl.themeId);
        const ic = card.createDiv({ cls: "pd-add-ic" });
        setIcon(ic, tpl.icon || "layout-template");
        const t = card.createDiv({ cls: "pd-add-t" });
        const title = t.createDiv({ cls: "pd-add-title" });
        title.createSpan({ text: tpl.name });
        title.createSpan({ cls: "pd-template-dot" });
        t.createDiv({ cls: "pd-add-desc", text: tpl.desc || vt("Template đã lưu") });
        t.createDiv({ cls: "pd-template-meta", text: tpl.themeId || "custom" });
        card.onclick = () => {
          void this.onPick(tpl);
          this.close();
        };
      }
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
