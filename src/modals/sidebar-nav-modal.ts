// MS — modal sửa cấu trúc sidebar nav.
import { App, Setting, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { navConfigToRows, navOps, rowsToNavConfig, sidebarNavModel, type NavGroupCfg, type NavItemCfg } from "../widgets/sidebar-nav";
import { renderLinkItemRow } from "./link-item-row";
import { vt } from "../i18n";

export class SidebarNavModal extends PdModal {
  private groups: NavGroupCfg[];
  private editorEl?: HTMLElement;
  private previewEl?: HTMLElement;

  constructor(
    app: App,
    cfg: NavGroupCfg[] | undefined,
    private dashboards: Array<{ id: string; name: string }>,
    private onSave: (cfg: NavGroupCfg[]) => void | Promise<void>
  ) {
    super(app);
    // Chưa cấu hình → mồi sẵn ĐÚNG những gì sidebar đang hiện (danh sách dashboard tự động),
    // để người dùng THÊM vào chứ không phải dựng lại từ đầu.
    const rows = navConfigToRows(cfg);
    this.groups = rows.length
      ? rowsToNavConfig(rows)
      : [{ label: "Dashboard", items: dashboards.map((d) => ({ label: d.name, dashboard: d.name })) }];
  }

  onOpen(): void {
    // Chiều rộng phải đặt trên KHUNG modal (modalEl), không phải contentEl — đặt nhầm chỗ thì
    // khung vẫn hẹp và nội dung bị cắt (Nguyên gặp 2026-07-23).
    this.modalEl.addClass("pd-navmodal");
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");

    const head = contentEl.createDiv({ cls: "pd-nav-head" });
    head.createEl("h3", { text: "Menu sidebar" });
    head
      .createDiv({ cls: "pd-nav-sub" })
      .setText(vt("Kéo thả chưa có — dùng mũi tên để sắp xếp. Xem trước cập nhật ngay bên phải."));

    const cols = contentEl.createDiv({ cls: "pd-nav-cols" });
    this.editorEl = cols.createDiv({ cls: "pd-nav-editor" });
    const side = cols.createDiv({ cls: "pd-nav-side" });
    side.createDiv({ cls: "pd-nav-sidelbl", text: vt("XEM TRƯỚC") });
    this.previewEl = side.createDiv({ cls: "pd-nav-preview" });

    this.paint();

    new Setting(contentEl)
      .addButton((b) =>
        b
          .setButtonText(vt("Lưu"))
          .setCta()
          .onClick(() => {
            void this.onSave(rowsToNavConfig(navConfigToRows(this.groups)));
            this.close();
          })
      )
      .addButton((b) =>
        b.setButtonText(vt("Dùng mặc định")).onClick(() => {
          void this.onSave([]); // [] → sidebar tự liệt kê dashboard
          this.close();
        })
      )
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
  }

  /** Vẽ lại cả trình sửa + xem trước sau MỌI thay đổi (một nguồn sự thật: this.groups). */
  private paint(): void {
    this.paintEditor();
    this.paintPreview();
  }

  private apply(next: NavGroupCfg[]): void {
    this.groups = next;
    this.paint();
  }

  private paintEditor(): void {
    const host = this.editorEl!;
    host.empty();

    this.groups.forEach((g, gi) => {
      const card = host.createDiv({ cls: "pd-navg" });

      const gh = card.createDiv({ cls: "pd-navg-head" });
      const name = gh.createEl("input", { cls: "pd-navg-name", attr: { type: "text", placeholder: vt("Tên nhóm") } });
      name.value = g.label ?? "";
      name.addEventListener("input", () => {
        // Đổi tên KHÔNG vẽ lại (giữ con trỏ đang gõ); xem trước cập nhật riêng.
        this.groups = navOps.renameGroup(this.groups, gi, name.value);
        this.paintPreview();
      });
      const gtools = gh.createDiv({ cls: "pd-navg-tools" });
      this.iconBtn(gtools, "chevron-up", vt("Đưa nhóm lên"), () => this.apply(navOps.moveGroup(this.groups, gi, -1)));
      this.iconBtn(gtools, "chevron-down", vt("Đưa nhóm xuống"), () => this.apply(navOps.moveGroup(this.groups, gi, 1)));
      this.iconBtn(gtools, "trash-2", vt("Xoá nhóm"), () => this.apply(navOps.removeGroup(this.groups, gi)), "is-danger");

      const items = g.items ?? [];
      if (!items.length) card.createDiv({ cls: "pd-navg-empty", text: vt("Nhóm trống — thêm mục bên dưới.") });
      items.forEach((it, ii) => this.renderItem(card, g, gi, it, ii, items.length));

      const add = card.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
      setIcon(add.createSpan(), "plus");
      add.createSpan({ text: vt("Thêm mục") });
      add.onclick = () =>
        this.apply(navOps.addItem(this.groups, gi, { label: "", dashboard: this.dashboards[0]?.name ?? "" }));
    });

    const addG = host.createDiv({ cls: "pd-navg-addgroup", attr: { role: "button" } });
    setIcon(addG.createSpan(), "folder-plus");
    addG.createSpan({ text: vt("Thêm nhóm") });
    addG.onclick = () => this.apply(navOps.addGroup(this.groups, vt("Nhóm mới")));
  }

  /** Một mục — dùng CHUNG bộ dựng dòng với widget Link list (renderLinkItemRow). */
  private renderItem(
    card: HTMLElement,
    _g: NavGroupCfg,
    gi: number,
    it: NavItemCfg,
    ii: number,
    total: number
  ): void {
    renderLinkItemRow({
      host: card,
      app: this.app,
      item: it,
      index: ii,
      total,
      dashboards: this.dashboards,
      onChange: (next, repaint) => {
        const ops = navOps.updateItem(this.groups, gi, ii, next);
        if (repaint) this.apply(ops);
        else {
          this.groups = ops;
          this.paintPreview();
        }
      },
      onMove: (delta) => this.apply(navOps.moveItem(this.groups, gi, ii, delta)),
      onDelete: () => this.apply(navOps.removeItem(this.groups, gi, ii)),
    });
  }

  /** Xem trước — dựng từ CHÍNH engine sidebar (sidebarNavModel), nên thấy đúng thứ sẽ hiện. */
  private paintPreview(): void {
    const host = this.previewEl;
    if (!host) return;
    host.empty();
    const activeId = this.dashboards[0]?.id ?? "";
    const model = sidebarNavModel(this.groups, this.dashboards, activeId);
    if (!model.length || model.every((g) => !g.items.length)) {
      host.createDiv({ cls: "pd-nav-prevempty", text: vt("Chưa có mục nào.") });
      return;
    }
    model.forEach((g) => {
      const grp = host.createDiv({ cls: "pd-sb-group" });
      if (g.label) grp.createDiv({ cls: "pd-sb-eyebrow", text: g.label });
      g.items.forEach((it) => {
        const nav = grp.createDiv({
          cls: "pd-sb-nav" + (it.active ? " active" : "") + (it.action.kind !== "none" ? " is-clickable" : ""),
        });
        if (it.icon) setIcon(nav.createSpan({ cls: "pd-sb-navic" }), it.icon);
        else nav.createSpan({ cls: "pd-sb-dot" });
        nav.createSpan({ text: it.label || vt("(chưa đặt nhãn)") });
      });
    });
  }

  private iconBtn(host: HTMLElement, icon: string, label: string, onClick: () => void, cls = ""): void {
    const b = host.createDiv({ cls: "pd-navbtn " + cls, attr: { "aria-label": label, role: "button" } });
    setIcon(b, icon);
    b.onclick = onClick;
  }

  /** Danh sách lệnh Obsidian ({id,name}) — dùng cho ô gợi ý loại "Chạy lệnh". */
  private commandList(): Array<{ id: string; name: string }> {
    const cmds = (this.app as unknown as { commands?: { listCommands?(): Array<{ id: string; name: string }> } }).commands;
    return cmds?.listCommands?.() ?? [];
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
