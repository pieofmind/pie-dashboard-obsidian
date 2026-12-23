// Tour cho người mới: làm tối màn, khoét sáng từng nút chính của dashboard, thẻ giải thích đặt cạnh nút.
// Lớp phủ không chặn chuột: người dùng bấm thử nút thật ngay trong lúc xem.
import { vt } from "./i18n";

export interface TourStep {
  title: string;
  body: string;
  /** Selector trong view; thiếu = thẻ giữa màn (mở đầu / kết thúc). */
  target?: string;
}

interface Size { width: number; height: number }
interface Box extends Size { left: number; top: number }

const GAP = 14;
const EDGE = 12;
const POLL_MS = 200;
export const GUIDE_URL = "https://github.com/pieofmind/pie-dashboard-obsidian/blob/main/docs/";

export function tourSteps(): TourStep[] {
  return [
    { title: vt("Chào mừng đến Pie Dashboard"), body: vt("Xem nhanh 5 nút chính, mất chưa đến một phút.") },
    { target: ".pd-ri-dash", title: vt("Đổi dashboard"), body: vt("Có thể tạo nhiều dashboard. Bấm đây để tìm, ghim hoặc chuyển sang dashboard khác.") },
    { target: ".pd-ri-primary", title: vt("Thêm widget"), body: vt("Mở danh sách widget: đồng hồ, việc cần làm, biểu đồ… Bấm một widget để đặt vào dashboard. Cuối danh sách có Gói dựng sẵn.") },
    { target: ".pd-ri-data", title: vt("Dữ liệu"), body: vt("Chọn dữ liệu cho widget đọc: thư mục, tag, file .base, hoặc dịch vụ ngoài như NocoDB, Google Sheets.") },
    { target: ".pd-ri-look", title: vt("Giao diện"), body: vt("Đổi theme, ảnh bìa và độ thưa của lưới cho dashboard này.") },
    { target: ".pd-fab", title: vt("Sửa và Xong"), body: vt("Bấm Sửa để kéo, đổi cỡ, cấu hình hoặc xoá widget. Lỡ tay thì bấm Hoàn tác trên thông báo, hoặc Cmd/Ctrl+Z. Bấm Xong để quay lại chế độ xem.") },
    { title: vt("Sẵn sàng rồi"), body: vt("Muốn xem lại, mở Command Palette và chạy \"Xem hướng dẫn nhanh\".") },
  ];
}

/** Đặt thẻ cạnh nút: phải → trái → trên → dưới, bên đầu tiên đủ chỗ; luôn nằm trọn trong màn. */
export function placeCard(t: Box, card: Size, view: Size): { left: number; top: number } {
  const midX = t.left + t.width / 2 - card.width / 2;
  const midY = t.top + t.height / 2 - card.height / 2;
  const right = t.left + t.width + GAP;
  const left = t.left - GAP - card.width;
  const above = t.top - GAP - card.height;
  const at =
    right + card.width + EDGE <= view.width ? { left: right, top: midY }
    : left >= EDGE ? { left, top: midY }
    : above >= EDGE ? { left: midX, top: above }
    : { left: midX, top: t.top + t.height + GAP };
  const clamp = (v: number, size: number, max: number) => Math.max(EDGE, Math.min(v, max - size - EDGE));
  return { left: clamp(at.left, card.width, view.width), top: clamp(at.top, card.height, view.height) };
}

export class Tour {
  private readonly steps = tourSteps();
  private readonly doc: Document;
  private readonly win: Window;
  private readonly layer: HTMLElement;
  private readonly hole: HTMLElement;
  private readonly card: HTMLElement;
  private readonly timer: number;
  private index = 0;
  private hidden = false;
  running = true;

  /** `onDone`: người dùng xem hết hoặc bỏ qua (đóng view giữa chừng thì không gọi → lần sau hiện lại). */
  constructor(private readonly root: HTMLElement, private readonly guideFile: string, private readonly onDone: () => void) {
    this.doc = root.ownerDocument;
    this.win = this.doc.defaultView ?? window;
    this.layer = this.doc.body.createDiv({ cls: "pd-tour" });
    this.hole = this.layer.createDiv({ cls: "pd-tour-hole" });
    this.card = this.layer.createDiv({ cls: "pd-tour-card", attr: { role: "dialog", "aria-labelledby": "pd-tour-title", "aria-describedby": "pd-tour-body" } });
    this.doc.body.addClass("pd-tour-on");
    this.doc.addEventListener("keydown", this.onKey, true);
    this.render();
    // Dashboard vẽ lại thì nút cũ mất, cửa sổ/hộp thoại cũng đổi bất kỳ lúc nào → tìm lại nút theo nhịp.
    this.timer = this.win.setInterval(() => this.layout(), POLL_MS);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.win.clearInterval(this.timer);
    this.doc.removeEventListener("keydown", this.onKey, true);
    this.doc.body.removeClass("pd-tour-on");
    this.layer.remove();
  }

  private finish(): void {
    this.stop();
    this.onDone();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Escape" || this.hidden) return;
    e.preventDefault();
    e.stopPropagation(); // Esc của tour không được kéo theo thoát chế độ Sửa
    this.finish();
  };

  private anchor(step: TourStep): HTMLElement | null {
    return step.target ? this.root.querySelector<HTMLElement>(step.target) : null;
  }

  /** Sang bước kế theo hướng; bước có nút không còn trên màn thì bỏ qua. */
  private go(dir: 1 | -1): void {
    let i = this.index + dir;
    while (this.steps[i]?.target && !this.anchor(this.steps[i])) i += dir;
    if (i < 0) return;
    if (i >= this.steps.length) return this.finish();
    this.index = i;
    this.render();
  }

  private render(): void {
    const step = this.steps[this.index];
    const last = this.index === this.steps.length - 1;
    this.card.empty();
    if (step.target) this.card.createDiv({ cls: "pd-tour-no", text: `${this.index}/${this.steps.length - 2}` });
    this.card.createDiv({ cls: "pd-tour-title", text: step.title, attr: { id: "pd-tour-title" } });
    const body = this.card.createDiv({ cls: "pd-tour-body", text: step.body, attr: { id: "pd-tour-body" } });
    if (last) body.createEl("a", { cls: "pd-tour-link", text: vt("Mở tài liệu hướng dẫn"), href: GUIDE_URL + this.guideFile });
    const row = this.card.createDiv({ cls: "pd-tour-row" });
    const button = (text: string, run: () => void, cls = ""): HTMLButtonElement => {
      const b = row.createEl("button", { cls, text });
      b.onclick = run;
      return b;
    };
    if (!last) button(vt("Bỏ qua", undefined, "tour"), () => this.finish(), "pd-tour-skip");
    if (step.target) button(vt("Quay lại"), () => this.go(-1));
    const next = button(last ? vt("Xong") : this.index ? vt("Tiếp") : vt("Bắt đầu"), () => this.go(1), "mod-cta");
    this.layout();
    if (!this.hidden) next.focus();
  }

  /** Đặt lại vùng sáng + thẻ. Hộp thoại đang mở hoặc tab dashboard bị che → tạm ẩn, xong thì hiện lại. */
  private layout(): void {
    if (!this.running) return;
    if (!this.root.isConnected) return this.stop();
    this.hidden = this.root.getBoundingClientRect().width === 0 || !!this.doc.querySelector(".modal-container");
    this.layer.toggleClass("is-hidden", this.hidden);
    if (this.hidden) return;
    const step = this.steps[this.index];
    const el = this.anchor(step);
    this.layer.toggleClass("is-center", !el);
    if (!el) return this.card.setCssStyles({ left: "", top: "" });
    const r = el.getBoundingClientRect();
    const view = { width: this.win.innerWidth, height: this.win.innerHeight };
    this.hole.setCssStyles({ left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
    const at = placeCard(r, { width: this.card.offsetWidth, height: this.card.offsetHeight }, view);
    this.card.setCssStyles({ left: `${at.left}px`, top: `${at.top}px` });
  }
}
