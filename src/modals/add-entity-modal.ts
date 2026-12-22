// MS — modal thêm nguồn dữ liệu (entity).
import { App, Notice, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { CollectionDef } from "../types";
import { DataSourceDef, DataSourceKind } from "../data/source-types";
import { entityIdOf } from "../data/entity-identity";
import { collectMdFilePaths, ListInputSuggest } from "../views/suggest-utils";
import { nonEmpty } from "../config-fields";
import { vt } from "../i18n";

function buildSourceFromDraft(draft: Record<string, string>): DataSourceDef {
  const kind = (draft.kind || "property") as DataSourceKind;
  if (kind === "folder") {
    return { kind, path: draft.folder || "", recursive: true };
  }
  if (kind === "tag") {
    return { kind, tag: draft.tag || "", includeChildren: true };
  }
  if (kind === "task") {
    return { kind, path: nonEmpty(draft.taskPath), status: (draft.taskStatus as "open" | "done" | "any") || "open" };
  }
  if (kind === "bases") {
    return { kind, file: draft.basesFile || "" };
  }
  if (kind === "dataview") {
    return { kind, query: draft.dataviewQuery || "" };
  }
  return {
    kind: "property",
    property: draft.property || "type",
    equals: nonEmpty(draft.equals),
    folder: nonEmpty(draft.folder),
  };
}

export class AddEntityModal extends PdModal {
  private draft: Record<string, string> = {
    kind: "property",
    taskStatus: "open",
  };

  constructor(app: App, private onSave: (def: CollectionDef) => void | Promise<void>) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: "Add Entity" });

    new Setting(contentEl).setName(vt("Tên")).addText((t) =>
      t.setPlaceholder("Tasks, CRM, SOP...").onChange((v) => (this.draft.name = v))
    );
    new Setting(contentEl).setName(vt("Loại entity")).addText((t) =>
      t.setPlaceholder("Task, Lead, Project...").onChange((v) => (this.draft.entityType = v))
    );
    new Setting(contentEl).setName(vt("Nguồn")).addDropdown((d) => {
      ["property", "folder", "tag", "task", "bases", "dataview"].forEach((kind) => { d.addOption(kind, kind); });
      d.setValue(this.draft.kind).onChange((v) => (this.draft.kind = v));
    });
    new Setting(contentEl).setName("Property").addText((t) =>
      t.setPlaceholder("type").onChange((v) => (this.draft.property = v))
    );
    new Setting(contentEl).setName(vt("Bằng giá trị")).addText((t) =>
      t.setPlaceholder("project, lead, sop...").onChange((v) => (this.draft.equals = v))
    );
    new Setting(contentEl).setName("Folder").addText((t) =>
      t.setPlaceholder(vt("Tên thư mục")).onChange((v) => (this.draft.folder = v))
    );
    new Setting(contentEl).setName("Tag").addText((t) =>
      t.setPlaceholder("#project").onChange((v) => (this.draft.tag = v))
    );
    new Setting(contentEl).setName("Task path").addText((t) => {
      t.setPlaceholder(vt("Tasks.md hoặc tên thư mục")).onChange((v) => (this.draft.taskPath = v));
      // S20.4 (AC2) — cùng picker gợi ý .md như field taskPath ở form Sửa widget (AC4: vẫn gõ tay
      // được cả thư mục, suggest chỉ trợ giúp).
      new ListInputSuggest(this.app, t.inputEl, () => collectMdFilePaths(this.app), (v) => {
        this.draft.taskPath = v;
        t.setValue(v);
      });
    });
    new Setting(contentEl).setName("Task status").addDropdown((d) => {
      ["open", "done", "any"].forEach((status) => { d.addOption(status, status); });
      d.setValue(this.draft.taskStatus).onChange((v) => (this.draft.taskStatus = v));
    });
    new Setting(contentEl).setName(".base file").addText((t) =>
      t.setPlaceholder("Dashboard Projects.base").onChange((v) => (this.draft.basesFile = v))
    );
    new Setting(contentEl).setName("Dataview pages()").addText((t) =>
      t.setPlaceholder("#project").onChange((v) => (this.draft.dataviewQuery = v))
    );

    new Setting(contentEl)
      .addButton((b) => b.setButtonText(vt("Tạo entity")).setCta().onClick(() => this.save()))
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  private save(): void {
    const name = nonEmpty(this.draft.name);
    if (!name) {
      new Notice(vt("Cần nhập tên entity"));
      return;
    }
    const source = buildSourceFromDraft(this.draft);
    void this.onSave({
      // S16.1 (AD-12 R9) — id Entity PHẢI sinh qua entityIdOf(source) (tất định, dùng chung
      // với ensureCollection()/wizard), KHÔNG còn sinh ngẫu nhiên như trước nữa.
      id: entityIdOf(source),
      name,
      entityType: nonEmpty(this.draft.entityType),
      source,
    });
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
