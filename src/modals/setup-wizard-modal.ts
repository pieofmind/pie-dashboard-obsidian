// Wizard "Dựng dashboard mới" 3 bước: Mục đích → Giao diện → Xem trước. Luôn tạo dashboard MỚI.
import { App, setIcon } from "obsidian";
import { PdModal } from "../pd-modal";
import { BG_PATTERNS, bgPatternSvg } from "../data/bg-patterns";
import { FOUND, PURPOSES, pickWidgets, placeWidgets, type Placed } from "../data/setup-wizard";
import { needsSource } from "../widgets/widget-groups";
import { pluginState } from "../widgets/plugin-status";
import type { WidgetDef } from "../registry";
import { vt } from "../i18n";

export type WizardResult = { name: string; widgets: Placed[]; pattern?: string; layout: "data" | "search" };

const STEPS = [vt("Mục đích"), vt("Giao diện"), vt("Xem trước")];

export class SetupWizardModal extends PdModal {
  private step = 0;
  private purposes = new Set<string>(["life"]);
  private found: Set<string>;
  private off = new Set<string>();
  private pattern: string | undefined;
  private layout: "data" | "search" = "data";
  private name = "";
  private readonly foundHere = FOUND.filter((f) => pluginState(this.app, f.plugin) === "on");

  constructor(app: App, private defs: WidgetDef[], private onCreate: (r: WizardResult) => Promise<void>) {
    super(app);
    this.found = new Set(this.foundHere.filter((f) => f.recommended).map((f) => f.plugin));
  }

  onOpen(): void {
    this.modalEl.addClass("pd-wz");
    // Không có dashboard đang mở thì PdModal không chép được token → nền SVG lấy màu theme Obsidian.
    const cs = getComputedStyle(this.modalEl);
    if (!cs.getPropertyValue("--pd-accent").trim()) this.modalEl.addClass("pd-wz-fallback-accent");
    if (!cs.getPropertyValue("--pd-main-bg").trim()) this.modalEl.addClass("pd-wz-fallback-bg");
    this.render();
  }

  private def(type: string): WidgetDef | undefined {
    return this.defs.find((d) => d.type === type);
  }

  private picked(): string[] {
    return pickWidgets([...this.purposes], [...this.found], (t) => !!this.def(t));
  }

  private kept(): string[] {
    return this.picked().filter((t) => !this.off.has(t));
  }

  private render(): void {
    const c = this.contentEl;
    c.empty();
    c.createDiv({ cls: "pd-wz-title", text: vt("Dựng dashboard mới") });
    const steps = c.createDiv({ cls: "pd-wz-steps" });
    STEPS.forEach((n, i) => {
      const s = steps.createDiv({ cls: "pd-wz-st" + (i === this.step ? " is-on" : i < this.step ? " is-done" : "") });
      const num = s.createSpan({ cls: "pd-wz-n" });
      if (i < this.step) setIcon(num, "check");
      else num.setText(String(i + 1));
      s.createSpan({ text: n });
    });
    const body = c.createDiv({ cls: "pd-wz-body" });
    [(b: HTMLElement) => this.renderPurpose(b), (b: HTMLElement) => this.renderLook(b), (b: HTMLElement) => this.renderPreview(b)][this.step](body);
    this.renderFoot(c);
  }

  private renderPurpose(body: HTMLElement): void {
    body.createEl("h3", { text: vt("Bạn mở dashboard này để làm gì?") });
    body.createEl("p", { cls: "pd-wz-q", text: vt("Chọn bao nhiêu tuỳ ý. Pie gom widget từ các mục đã chọn, bước 3 bỏ bớt được.") });
    const cards = body.createDiv({ cls: "pd-wz-cards" });
    for (const p of PURPOSES) {
      const card = cards.createEl("button", { cls: "pd-wz-card" + (this.purposes.has(p.id) ? " is-on" : "") });
      const h = card.createSpan({ cls: "pd-wz-card-h" });
      setIcon(h.createSpan({ cls: "pd-wz-ic" }), p.icon);
      setIcon(h.createSpan({ cls: "pd-wz-chk" }), "check");
      card.createEl("b", { text: p.name });
      card.createSpan({ cls: "pd-wz-d", text: p.desc });
      card.onclick = () => { this.toggle(this.purposes, p.id); this.render(); };
    }
    if (this.foundHere.length) {
      body.createDiv({ cls: "pd-wz-lab", text: vt("Có sẵn trong vault của bạn") });
      body.createEl("p", { cls: "pd-wz-q", text: vt("Bật mục nào thì thêm một widget đọc dữ liệu đó. Pie không cài hay sửa gì ở plugin kia.") });
      const grp = body.createDiv({ cls: "pd-wz-grp" });
      for (const f of this.foundHere) {
        const row = grp.createEl("button", { cls: "pd-wz-row" });
        const tx = row.createSpan({ cls: "pd-wz-tx" });
        const b = tx.createEl("b", { text: f.name });
        if (f.recommended) b.createSpan({ cls: "pd-wz-tag", text: vt("Nên bật") });
        tx.createSpan({ cls: "pd-wz-d", text: f.desc });
        row.createSpan({ cls: "pd-wz-sw" + (this.found.has(f.plugin) ? " is-on" : "") });
        row.onclick = () => { this.toggle(this.found, f.plugin); this.render(); };
      }
    }
    const n = this.picked().length;
    body.createDiv({ cls: "pd-wz-count", text: n ? vt("Đã chọn {n} widget.", { n }) : vt("Chưa chọn gì: sẽ tạo dashboard trống.") });
  }

  private renderLook(body: HTMLElement): void {
    body.createEl("h3", { text: vt("Trông như thế nào?") });
    body.createEl("p", { cls: "pd-wz-q", text: vt("Chỉ áp cho dashboard mới này. Màu và kiểu thẻ lấy từ cài đặt chung.") });
    body.createDiv({ cls: "pd-wz-lab", text: vt("Nền") });
    const tiles = body.createDiv({ cls: "pd-wz-tiles" });
    const none = tiles.createEl("button", { cls: "pd-wz-tile" + (!this.pattern ? " is-on" : ""), attr: { "aria-label": vt("Không nền") } });
    setIcon(none, "ban");
    none.onclick = () => { this.pattern = undefined; this.render(); };
    for (const [k, name] of BG_PATTERNS) {
      const t = tiles.createEl("button", { cls: "pd-wz-tile" + (this.pattern === k ? " is-on" : ""), attr: { "aria-label": name } });
      const art = t.createDiv({ cls: "pd-bg is-pattern" });
      art.appendChild(art.doc.importNode(new DOMParser().parseFromString(bgPatternSvg(k), "image/svg+xml").documentElement, true));
      t.createSpan({ text: name });
      t.onclick = () => { this.pattern = k; this.render(); };
    }
    body.createDiv({ cls: "pd-wz-lab", text: vt("Bố cục") });
    const lay = body.createDiv({ cls: "pd-wz-lay" });
    const opt = (v: "data" | "search", title: string, desc: string, bars: number[][]) => {
      const card = lay.createEl("button", { cls: "pd-wz-card" + (this.layout === v ? " is-on" : "") });
      const mini = card.createDiv({ cls: "pd-wz-mini" + (v === "search" ? " is-search" : "") });
      for (const row of bars) {
        const r = mini.createDiv();
        for (const f of row) r.createEl("i").style.flex = String(f);
      }
      const h = card.createSpan({ cls: "pd-wz-card-h" });
      h.createEl("b", { text: title });
      setIcon(h.createSpan({ cls: "pd-wz-chk" }), "check");
      card.createSpan({ cls: "pd-wz-d", text: desc });
      card.onclick = () => { this.layout = v; this.render(); };
    };
    opt("data", vt("Tập trung số liệu"), vt("Tiêu đề nhỏ, widget lấp đầy trang"), [[1, 1, 1], [2, 1]]);
    opt("search", vt("Tập trung tìm kiếm"), vt("Tên lớn, thanh tìm ở giữa, widget bên dưới"), [[1], [1, 1]]);
  }

  private renderPreview(body: HTMLElement): void {
    if (!this.name) this.name = PURPOSES.find((p) => this.purposes.has(p.id))?.name ?? vt("Dashboard mới");
    body.createEl("h3", { text: vt("Xem trước") });
    body.createEl("p", { cls: "pd-wz-q", text: vt("Bỏ tick widget không cần. Widget cần nguồn sẽ trống tới khi bạn nối dữ liệu.") });
    const pv = body.createDiv({ cls: "pd-wz-pv" });
    const left = pv.createDiv();
    left.createDiv({ cls: "pd-wz-lab", text: vt("Tên") });
    const input = left.createEl("input", { cls: "pd-wz-name", type: "text", attr: { "aria-label": vt("Tên dashboard") } });
    input.value = this.name;
    input.oninput = () => { this.name = input.value; };
    const all = this.picked();
    left.createDiv({ cls: "pd-wz-lab", text: `Widget (${this.kept().length}/${all.length})` });
    const list = left.createDiv({ cls: "pd-wz-grp pd-wz-list" });
    if (!all.length) list.createDiv({ cls: "pd-wz-d pd-wz-empty", text: vt("Dashboard trống, thêm widget sau.") });
    for (const t of all) {
      const d = this.def(t);
      const row = list.createEl("button", { cls: "pd-wz-row" });
      const cb = row.createSpan({ cls: "pd-wz-cb" + (this.off.has(t) ? "" : " is-on") });
      if (!this.off.has(t)) setIcon(cb, "check");
      const tx = row.createSpan({ cls: "pd-wz-tx" });
      tx.createEl("b", { text: d?.title ?? t });
      if (d && needsSource(d)) tx.createSpan({ cls: "pd-wz-d", text: vt("Cần nguồn dữ liệu") });
      row.onclick = () => { this.toggle(this.off, t); this.render(); };
    }
    const board = pv.createDiv({ cls: "pd-wz-board" });
    if (this.layout === "search") board.createDiv({ cls: "pd-wz-hero", text: this.name });
    const grid = board.createDiv({ cls: "pd-wz-grid" });
    for (const p of this.place()) {
      const cell = grid.createDiv({ cls: "pd-wz-cell" });
      cell.style.gridColumn = `${p.x + 1} / span ${p.w}`;
      cell.style.gridRow = `${p.y + 1} / span ${p.h}`;
      cell.createEl("b", { text: this.def(p.type)?.title ?? p.type });
    }
  }

  private place(): Placed[] {
    return placeWidgets(this.kept(), (t) => this.def(t)?.defaultSize ?? { w: 4, h: 3 });
  }

  private renderFoot(c: HTMLElement): void {
    const foot = c.createDiv({ cls: "pd-wz-foot" });
    foot.createSpan({ cls: "pd-wz-note", text: vt("Bước {v0} / {length}", { v0: this.step + 1, length: STEPS.length }) });
    if (this.step > 0) {
      const back = foot.createEl("button", { cls: "pd-wz-btn is-ghost", text: vt("Quay lại") });
      back.onclick = () => { this.step--; this.render(); };
    }
    const last = this.step === STEPS.length - 1;
    const next = foot.createEl("button", { cls: "pd-wz-btn is-pri", text: last ? vt("Tạo dashboard") : vt("Tiếp") });
    next.onclick = async () => {
      if (!last) { this.step++; this.render(); return; }
      next.disabled = true;
      await this.onCreate({ name: this.name.trim() || vt("Dashboard mới"), widgets: this.place(), pattern: this.pattern, layout: this.layout });
      this.close();
    };
  }

  private toggle(set: Set<string>, k: string): void {
    if (set.has(k)) set.delete(k);
    else set.add(k);
  }
}
