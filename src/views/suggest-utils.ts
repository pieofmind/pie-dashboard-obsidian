import { AbstractInputSuggest, App, TFile, TFolder } from "obsidian";

/**
 * Tiện ích gợi ý (autocomplete) cho form config widget (E5c).
 * Quét metadataCache/vault để gợi ý property key, giá trị property, tag, folder, file .base —
 * tái dùng pattern `PathSuggest` từ `source-wizard.ts` (AbstractInputSuggest), gom vào 1 class
 * generic để nhiều field type dùng chung.
 */

let cachedKeys: Set<string> | null = null;
let cachedTags: Set<string> | null = null;

/** Xoá cache (gọi khi mở modal mới để tránh dữ liệu cũ). */
export function resetSuggestCache(): void {
  cachedKeys = null;
  cachedTags = null;
}

/** Quét toàn vault → tập tên frontmatter key. Cache 1 lần cho tới khi resetSuggestCache(). */
export function collectPropertyKeys(app: App): Set<string> {
  if (cachedKeys) return cachedKeys;
  const keys = new Set<string>();
  for (const file of app.vault.getMarkdownFiles()) {
    const fm = app.metadataCache.getFileCache(file)?.frontmatter;
    if (!fm) continue;
    for (const k of Object.keys(fm)) {
      if (k === "position") continue;
      keys.add(k);
    }
  }
  cachedKeys = keys;
  return keys;
}

/** Giá trị distinct của 1 property trong toàn vault (giới hạn `limit`, sort alphabet). */
export function collectPropertyValues(app: App, key: string, limit = 50): string[] {
  const prop = key.trim();
  if (!prop) return [];
  const values = new Set<string>();
  for (const file of app.vault.getMarkdownFiles()) {
    if (values.size >= limit) break;
    const fm = app.metadataCache.getFileCache(file)?.frontmatter;
    const v: unknown = fm?.[prop];
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item === undefined || item === null || item === "") continue;
        values.add(String(item));
      }
    } else {
      values.add(`${v as string}`);
    }
  }
  return Array.from(values).sort((a, b) => a.localeCompare(b)).slice(0, limit);
}

/** Toàn bộ tag trong vault (từ metadataCache — cả `#tag` inline lẫn frontmatter `tags`). */
export function collectTags(app: App): Set<string> {
  if (cachedTags) return cachedTags;
  const tags = new Set<string>();
  for (const file of app.vault.getMarkdownFiles()) {
    const cache = app.metadataCache.getFileCache(file);
    (cache?.tags || []).forEach((t) => tags.add(t.tag.replace(/^#/, "")));
    const fmTags: unknown = cache?.frontmatter?.tags;
    if (fmTags) {
      (Array.isArray(fmTags) ? fmTags : [fmTags]).forEach((t) => tags.add(String(t).replace(/^#/, "")));
    }
  }
  cachedTags = tags;
  return tags;
}

/** Đường dẫn mọi folder trong vault (bỏ "/" gốc). */
export function collectFolderPaths(app: App): string[] {
  return app.vault
    .getAllLoadedFiles()
    .filter((f): f is TFolder => f instanceof TFolder)
    .map((f) => f.path)
    .filter((p) => p && p !== "/");
}

/** Đường dẫn mọi file .base trong vault. */
export function collectBaseFilePaths(app: App): string[] {
  return app.vault
    .getFiles()
    .filter((f: TFile) => f.extension === "base")
    .map((f) => f.path);
}

/**
 * S20.4 (AC1/AC2) — đường dẫn mọi file .md trong vault, để gợi ý cho field `taskPath` (nguồn
 * `task` có thể trỏ 1 file quản lý task — plugin Pie Tasks quản lý NHIỀU file như vậy). Dùng
 * `getMarkdownFiles()` thay vì lọc `getFiles()` — sẵn có, nhanh hơn trên vault lớn (4953 file).
 */
export function collectMdFilePaths(app: App): string[] {
  return app.vault.getMarkdownFiles().map((f) => f.path);
}

/**
 * Gợi ý autocomplete generic cho input text — nguồn danh sách lấy động qua `getItems()`
 * (mỗi lần gõ query lại lấy danh sách mới nhất, vd giá trị property phụ thuộc property đang chọn).
 */
export class ListInputSuggest extends AbstractInputSuggest<string> {
  constructor(
    app: App,
    input: HTMLInputElement,
    private getItems: () => Iterable<string>,
    private onPick: (value: string) => void,
    private maxResults = 30
  ) {
    super(app, input);
  }

  getSuggestions(query: string): string[] {
    const q = query.toLowerCase();
    const items = Array.from(this.getItems());
    return items.filter((v) => v.toLowerCase().includes(q)).slice(0, this.maxResults);
  }

  renderSuggestion(value: string, el: HTMLElement): void {
    el.setText(value || "/");
  }

  selectSuggestion(value: string): void {
    this.setValue(value);
    this.onPick(value);
    this.close();
  }
}
