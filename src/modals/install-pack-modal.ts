import { App, Setting } from "obsidian";
import { PdModal } from "../pd-modal";
import { type PackBundle, type PackInstallPlan, defaultFolders, localizePack, folderProblem, planPackInstall } from "../data/pack-install";
import { packPreview } from "../data/pack-preview";
import { GRID_COLUMNS } from "../types";
import { lang, vt } from "../i18n";

/**
 * ADR-0010 — bộ cài Gói trong plugin, cho người không dùng agent. Modal chỉ thu: Gói nào + thư mục
 * cho từng khoá. Mọi thứ ghi ra do planPackInstall (thuần, có test) quyết và hiện ra trước khi bấm.
 * Nhãn Pro chỉ để thấy; chưa chặn theo bản (đường phát hành chưa chốt — câu hỏi mở trong plan).
 */
export class InstallPackModal extends PdModal {
  private pack: PackBundle;
  private folders: Record<string, string> = {};
  private formEl!: HTMLElement;

  constructor(
    app: App,
    private packs: PackBundle[],
    private dashFolder: string,
    private onInstall: (plan: PackInstallPlan) => void,
    private describe: (type: string) => { title: string; desc: string } | undefined = () => undefined,
    /** Lần đầu: hỏi mục đích bằng thẻ Gói trước, rồi mới tới form. */
    private firstRun = false
  ) {
    super(app);
    // Gói Free lên trước, rồi theo tên.
    this.packs = packs.map((p) => localizePack(p, lang())).sort((a, b) => (a.manifest.tier === b.manifest.tier ? a.manifest.name.localeCompare(b.manifest.name, "vi") : a.manifest.tier === "free" ? -1 : 1));
    this.pack = this.packs[0];
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("pd-config-modal");
    contentEl.createEl("h3", { text: this.firstRun ? vt("Chào anh/chị — dựng dashboard đầu tiên") : vt("Cài Gói dashboard") });
    if (this.firstRun) return this.renderPurpose();
    contentEl.createDiv({
      cls: "pd-hint",
      text: vt("Gói tạo một dashboard, các thư mục dữ liệu và note Hướng dẫn cập nhật. Không có số mẫu: dashboard chạy trên note của anh/chị."),
    });
    new Setting(contentEl).setName(vt("Gói")).addDropdown((d) => {
      this.packs.forEach((p, i) => { d.addOption(String(i), p.manifest.tier === "pro" ? `${p.manifest.name} · Pro` : p.manifest.name); });
      d.onChange((v) => this.choose(this.packs[Number(v)]));
    });
    this.formEl = contentEl.createDiv();
    this.choose(this.pack);
  }

  /** Bước 1 lần đầu: anh/chị mở dashboard để làm gì? Mỗi Gói là một câu trả lời. */
  private renderPurpose(): void {
    const { contentEl } = this;
    contentEl.createDiv({ cls: "pd-hint", text: vt("Anh/chị mở dashboard này để làm gì? Chọn cái gần nhất, cài xong vẫn sửa được.") });
    const grid = contentEl.createDiv({ cls: "pd-wiz-cards" });
    for (const p of this.packs) {
      const card = grid.createDiv({ cls: "pd-wiz-card" });
      card.createDiv({ cls: "pd-wiz-name", text: p.manifest.tier === "pro" ? `${p.manifest.name} · Pro` : p.manifest.name });
      card.createDiv({ cls: "pd-hint", text: p.manifest.desc });
      card.onclick = () => {
        contentEl.empty();
        contentEl.addClass("pd-config-modal");
        contentEl.createEl("h3", { text: p.manifest.name });
        this.formEl = contentEl.createDiv();
        this.choose(p);
      };
    }
    new Setting(contentEl).addButton((b) => b.setButtonText(vt("Để sau")).onClick(() => this.close()));
  }

  /** Bản thu nhỏ + lý do từng widget, để biết sắp cài cái gì trước khi bấm. */
  private renderPreview(el: HTMLElement): void {
    const boxes = packPreview(this.pack, this.describe);
    if (!boxes.length) return;
    const rows = Math.max(...boxes.map((b) => b.y + b.h));
    const mini = el.createDiv({ cls: "pd-wiz-mini" });
    mini.style.gridTemplateColumns = `repeat(${GRID_COLUMNS}, 1fr)`;
    mini.style.gridTemplateRows = `repeat(${rows}, 6px)`;
    boxes.forEach((b, i) => {
      const cell = mini.createDiv({ cls: "pd-wiz-box", text: String(i + 1) });
      cell.style.gridColumn = `${b.x + 1} / span ${b.w}`;
      cell.style.gridRow = `${b.y + 1} / span ${b.h}`;
      cell.title = b.title;
    });
    const list = el.createEl("ol", { cls: "pd-wiz-why" });
    for (const b of boxes) {
      const li = list.createEl("li");
      li.createEl("b", { text: b.title });
      if (b.why) li.appendText(` — ${b.why}`);
    }
  }

  private choose(pack: PackBundle): void {
    this.pack = pack;
    this.folders = defaultFolders(pack.manifest);
    this.renderForm();
  }

  private renderForm(): void {
    const el = this.formEl;
    el.empty();
    el.createDiv({ cls: "pd-hint", text: this.pack.manifest.desc });
    this.renderPreview(el);
    const errors = el.createDiv({ cls: "pd-hint pd-error" });
    for (const [k, f] of Object.entries(this.pack.manifest.folders)) {
      new Setting(el).setName(f.label).setDesc(vt("Thư mục chứa dữ liệu")).addText((t) => {
        t.setValue(this.folders[k]).onChange((v) => {
          this.folders[k] = v;
          this.check(errors, button);
        });
      });
    }
    let button!: HTMLButtonElement;
    const actions = new Setting(el);
    if (this.firstRun) {
      actions.addButton((b) => b.setButtonText(vt("Quay lại")).onClick(() => {
        this.contentEl.empty();
        this.onOpen();
      }));
    }
    actions
      .addButton((b) => {
        button = b.buttonEl;
        b.setButtonText(vt("Cài")).setCta().onClick(() => this.submit());
      })
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => this.close()));
    this.check(errors, button);
  }

  /** Lỗi chặn nút Cài: thư mục không hợp lệ, hoặc đã có dashboard trùng tên (không ghi đè). */
  private problem(): string | null {
    for (const [k, v] of Object.entries(this.folders)) {
      const bad = folderProblem(v);
      if (bad) return `${this.pack.manifest.folders[k].label}: ${bad}`;
    }
    const plan = planPackInstall(this.pack, this.folders, this.dashFolder);
    if (this.app.vault.getAbstractFileByPath(plan.dashboardPath)) {
      return vt("Đã có dashboard \"{dashboardPath}\". Bộ cài không ghi đè — đổi tên hoặc chuyển file đó đi rồi cài lại.", { dashboardPath: plan.dashboardPath });
    }
    return null;
  }

  private check(errors: HTMLElement, button: HTMLButtonElement): void {
    const p = this.problem();
    errors.setText(p ?? "");
    button.disabled = !!p;
  }

  private submit(): void {
    if (this.problem()) return;
    this.onInstall(planPackInstall(this.pack, this.folders, this.dashFolder));
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
