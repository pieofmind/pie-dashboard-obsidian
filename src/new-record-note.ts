import { App, Notice, TFile, TFolder, normalizePath } from "obsidian";
import { type NewRecordPlan, recordNoteText, recordPath, safeRecordName } from "./data/new-record";
import { vt } from "./i18n";

/* ADR-0009 — nơi DUY NHẤT plugin tạo file trong vault người dùng (ngoài file dashboard).
   Chỉ TẠO note mới; không sửa, không xoá, không ghi đè note có sẵn. */

/** Tạo thư mục còn thiếu, từng tầng một (vault.createFolder nổ nếu thư mục đã có). */
export async function ensureFolder(app: App, folder: string): Promise<void> {
  const parts = folder.split("/").filter(Boolean);
  let path = "";
  for (const part of parts) {
    path = path ? `${path}/${part}` : part;
    const hit = app.vault.getAbstractFileByPath(normalizePath(path));
    if (hit instanceof TFolder) continue;
    if (hit) throw new Error(vt("\"{path}\" đang là file, không phải thư mục", { path }));
    await app.vault.createFolder(normalizePath(path));
  }
}

/** Tạo note Bản ghi mới rồi mở ra cho người dùng điền. Trả note vừa tạo. */
export async function createRecordNote(app: App, plan: NewRecordPlan, rawTitle: string): Promise<TFile> {
  await ensureFolder(app, plan.folder);
  const path = normalizePath(recordPath(plan.folder, safeRecordName(rawTitle), (p) => !!app.vault.getAbstractFileByPath(normalizePath(p))));
  const file = await app.vault.create(path, recordNoteText(plan));
  await app.workspace.getLeaf(true).openFile(file);
  return file;
}

/** Bọc createRecordNote: lỗi vault (quyền, tên lạ…) báo bằng Notice thay vì nổ trong render. */
export async function createRecordNoteSafe(app: App, plan: NewRecordPlan, rawTitle: string): Promise<TFile | null> {
  try {
    return await createRecordNote(app, plan, rawTitle);
  } catch (err) {
    new Notice(vt("Không tạo được bản ghi: {message}", { message: (err as Error).message }));
    return null;
  }
}
