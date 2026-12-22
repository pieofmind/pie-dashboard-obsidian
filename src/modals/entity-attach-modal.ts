// #73 (màn 16) — hộp "Thêm Entity vào <Dashboard>": Gắn Entity có sẵn (tìm + chọn nhiều) hoặc Tạo Entity mới
// (mở trình kết nối nguồn có sẵn; Entity tạo xong tự gắn — việc của caller qua onCreate).
import { App, Notice, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import type { CollectionDef } from "../types";
import { appendCount, dashMembers, entityDesc, usedElsewhere, type DashEntityStore } from "./data-manager-entities";
import { vt } from "../i18n";

export interface EntityAttachOpts {
  store: DashEntityStore;
  dashboardId: string;
  dashboardName: string;
  mode: "att" | "new";
  /** Gắn xong — Quản lý dữ liệu vẽ lại. */
  onDone(): void;
  /** "Mở trình Thêm Entity". */
  onCreate(): void;
  countOf?: (c: CollectionDef) => Promise<number | undefined>;
}

export class EntityAttachModal extends PdModal {
  private mode: "att" | "new";
  private picked: string[] = [];
  private q = "";
  private footEl?: HTMLElement;

  constructor(app: App, private o: EntityAttachOpts) {
    super(app);
    this.mode = o.mode;
  }

  onOpen(): void {
    this.modalEl.addClass("pd-ea-modal");
    this.render();
  }

  private render(): void {
    const C = this.contentEl;
    C.empty();
    C.addClass("pd-ea");
    const head = C.createDiv({ cls: "pd-ea-head" });
    head.createEl("b", { text: vt("Thêm Entity vào {dashboardName}", { dashboardName: this.o.dashboardName }) });
    head.createDiv({ cls: "pd-ea-sub", text: vt("Entity dùng chung mọi Dashboard. Gắn chỉ thêm vào danh sách của Dashboard này, không sao chép dữ liệu.") });
    const choice = C.createDiv({ cls: "pd-ea-choice" });
    const opt = (mode: "att" | "new", icon: string, title: string, sub: string) => {
      const b = choice.createEl("button", { cls: "pd-ea-opt" + (this.mode === mode ? " is-on" : "") });
      setIcon(b.createSpan({ cls: "pd-ea-opt-ic" }), icon);
      const t = b.createSpan();
      t.createEl("b", { text: title });
      t.createEl("small", { text: sub });
      b.onclick = () => {
        this.mode = mode;
        this.render();
      };
    };
    opt("att", "link", vt("Gắn Entity có sẵn"), vt("Chọn trong {length} Entity đã có", { length: this.o.store.getCollections().length }));
    opt("new", "plus", vt("Tạo Entity mới"), vt("Từ note, thư mục, CSV, Sheets, NocoDB…"));
    if (this.mode === "att") this.renderAttach(C);
    else this.renderNew(C);
  }

  private renderAttach(C: HTMLElement): void {
    const q = C.createEl("input", { cls: "pd-ea-q", attr: { type: "text", placeholder: vt("Tìm Entity theo tên hoặc nguồn") } });
    q.value = this.q;
    const list = C.createDiv({ cls: "pd-ea-list" });
    const ft = (this.footEl = C.createDiv({ cls: "pd-ea-ft" }));
    const draw = () => {
      this.renderList(list);
      this.renderAttachFooter(ft);
    };
    q.addEventListener("input", () => {
      this.q = q.value;
      draw();
    });
    draw();
  }

  private renderList(list: HTMLElement): void {
    list.empty();
    const members = dashMembers(this.o.store, this.o.dashboardId);
    const q = this.q.trim().toLowerCase();
    const items = this.o.store.getCollections().filter((c) => !q || `${c.name} ${entityDesc(c)}`.toLowerCase().includes(q));
    if (!items.length) {
      list.createDiv({ cls: "pd-ea-empty", text: vt("Không có Entity khớp \"{q}\".", { q: this.q }) });
      return;
    }
    for (const c of items) {
      const inD = members.has(c.id);
      const on = this.picked.includes(c.id);
      const row = list.createDiv({ cls: "pd-ea-row" + (on ? " is-on" : "") + (inD ? " is-in" : "") });
      const cb = row.createEl("input", { attr: { type: "checkbox", tabindex: "-1" } });
      cb.checked = on || inD;
      cb.disabled = inD;
      setIcon(row.createSpan({ cls: "pd-ea-ic" }), entityDesc(c).startsWith("Note") ? "file-text" : "table");
      const nm = row.createSpan({ cls: "pd-ea-nm" });
      nm.createEl("b", { text: c.name });
      appendCount(nm.createEl("small", { text: entityDesc(c) }), c, this.o.countOf);
      const used = usedElsewhere(this.o.store, this.o.dashboardId, c.id);
      row.createSpan({ cls: "pd-ea-use", text: inD ? vt("Đã ở Dashboard này") : used.length ? vt("Dùng ở: {v0}", { v0: used.join(", ") }) : vt("Chưa Dashboard nào dùng") });
      if (inD) continue;
      row.onclick = () => {
        this.picked = on ? this.picked.filter((x) => x !== c.id) : [...this.picked, c.id];
        this.renderList(list);
        if (this.footEl) this.renderAttachFooter(this.footEl);
      };
    }
  }

  private renderAttachFooter(ft: HTMLElement): void {
    ft.empty();
    const k = this.picked.length;
    ft.createSpan({ cls: "pd-ea-sel", text: k ? vt("Đã chọn {k}", { k }) : vt("Chọn một hoặc nhiều Entity") });
    ft.createDiv({ cls: "pd-ea-sp" });
    ft.createEl("button", { text: vt("Huỷ") }).onclick = () => this.close();
    const go = ft.createEl("button", { cls: "mod-cta", text: k ? vt("Gắn {k} Entity", { k }) : vt("Gắn Entity") });
    go.disabled = !k;
    go.onclick = () => this.attach();
  }

  private async attach(): Promise<void> {
    const ids = this.picked;
    if (!ids.length) return;
    for (const id of ids) await this.o.store.attachEntity(this.o.dashboardId, id);
    new Notice(vt("Đã gắn {length} Entity vào {dashboardName}.", { length: ids.length, dashboardName: this.o.dashboardName }));
    this.close();
    this.o.onDone();
  }

  private renderNew(C: HTMLElement): void {
    const steps = C.createDiv({ cls: "pd-ea-steps" });
    [vt("1 · Chọn nguồn"), vt("2 · Chọn Field"), vt("3 · Đặt tên")].forEach((t, i) => {
      if (i) setIcon(steps.createSpan({ cls: "pd-ea-step-arrow" }), "arrow-right");
      steps.createSpan({ cls: "pd-ea-step", text: t });
    });
    const note = C.createDiv({ cls: "pd-ea-note" });
    setIcon(note.createSpan({ cls: "pd-ea-note-ic" }), "link");
    const txt = note.createSpan();
    txt.appendText(vt("Mở trình "));
    txt.createEl("b", { text: vt("Thêm Entity") });
    txt.appendText(vt(" hiện có (note, thư mục, task, CSV, Sheets, NocoDB…). Entity tạo xong "));
    txt.createEl("b", { text: vt("tự gắn vào {dashboardName}", { dashboardName: this.o.dashboardName }) });
    txt.appendText(vt(" và hiện trên canvas."));
    const ft = C.createDiv({ cls: "pd-ea-ft" });
    ft.createDiv({ cls: "pd-ea-sp" });
    ft.createEl("button", { text: vt("Huỷ") }).onclick = () => this.close();
    ft.createEl("button", { cls: "mod-cta", text: vt("Mở trình Thêm Entity") }).onclick = () => {
      this.close();
      this.o.onCreate();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
