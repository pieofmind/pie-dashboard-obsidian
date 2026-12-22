// MS — modal chọn ảnh (FuzzySuggestModal duyệt file ảnh trong vault).
import { App, FuzzySuggestModal, TFile } from "obsidian";
import { vt } from "../i18n";

const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp"];

/** Chọn một file ảnh trong vault. */
export class ImageSuggestModal extends FuzzySuggestModal<TFile> {
  constructor(app: App, private onChoose: (path: string) => void) {
    super(app);
    this.setPlaceholder(vt("Tìm ảnh trong vault…"));
  }
  getItems(): TFile[] {
    return this.app.vault.getFiles().filter((f) => IMAGE_EXT.includes(f.extension.toLowerCase()));
  }
  getItemText(f: TFile): string {
    return f.path;
  }
  onChooseItem(f: TFile): void {
    this.onChoose(f.path);
  }
}
