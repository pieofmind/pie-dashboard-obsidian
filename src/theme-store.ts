// #18 — Theme của bạn sống thành file JSON (DTCG) trong vault, cạnh nơi lưu dashboard (ADR-0008, ADR-0011).
import { normalizePath, type App } from "obsidian";
import { fromDtcg, legacyToConvert, legacyToUserTheme, toDtcg, uniqueThemeId, userThemeId, USER_THEME_PREFIX, type UserThemeData } from "./theme-file";
import { setUserThemes, type ThemeDef } from "./theme-roles";
import { vt } from "./i18n";

const SUB = "Themes";
/** id của bản nháp Tuỳ chỉnh màu trong sổ Theme (không bao giờ thành file). */
export const DRAFT_ID = "user-__draft";
export interface ThemeDraft { data: UserThemeData; editingId?: string; target: string }
export type UserThemeEntry = { id: string; data: UserThemeData };

const toDef = (e: UserThemeEntry): ThemeDef => ({ id: e.id, label: e.data.name, source: vt("Theme của bạn"), variants: e.data.variants });

export class UserThemeStore {
  private entries: UserThemeEntry[] = [];
  constructor(private app: App, private baseFolder: () => string) {}

  list(): readonly UserThemeEntry[] { return this.entries; }
  get(id: string): UserThemeEntry | undefined { return this.entries.find((e) => e.id === id); }

  private dir(): string {
    const b = normalizePath(this.baseFolder().trim() || "/");
    return b === "/" ? SUB : `${b}/${SUB}`;
  }
  private path(id: string): string { return `${this.dir()}/${id.slice(USER_THEME_PREFIX.length)}.json`; }
  private publish(): void {
    const d = this.draft ? [{ id: DRAFT_ID, label: this.draft.data.name, source: vt("Bản nháp (chưa lưu)"), variants: this.draft.data.variants }] : [];
    setUserThemes([...this.entries.map(toDef), ...d]);
  }

  /** Đọc mọi file Theme trong thư mục; file hỏng bị bỏ qua (không làm sập plugin). */
  async load(): Promise<void> {
    const ad = this.app.vault.adapter;
    const out: UserThemeEntry[] = [];
    if (await ad.exists(this.dir())) {
      for (const f of (await ad.list(this.dir())).files.filter((p) => p.endsWith(".json")).sort()) {
        try {
          const r = fromDtcg(JSON.parse(await ad.read(f)));
          if (!r.ok) { console.warn(vt("[PieDashboard] bỏ qua file Theme lỗi"), f, r.error); continue; }
          out.push({ id: USER_THEME_PREFIX + f.slice(f.lastIndexOf("/") + 1, -5), data: r.theme });
        } catch (err) { console.warn(vt("[PieDashboard] không đọc được file Theme"), f, err); }
      }
    }
    this.entries = out;
    this.publish();
  }

  /** Lưu Theme mới (id suy từ tên, trùng thì thêm -2) hoặc cập nhật `id` đã có. Ghi lỗi → không đổi gì. */
  async save(data: UserThemeData, id?: string): Promise<string> {
    const parsed = fromDtcg(toDtcg(data)); // một cổng kiểm: ghi gì phải đọc lại được
    if (!parsed.ok) throw new Error(parsed.error);
    const finalId = id ?? uniqueThemeId(userThemeId(parsed.theme.name), this.entries.map((e) => e.id));
    const ad = this.app.vault.adapter;
    if (!(await ad.exists(this.dir()))) await ad.mkdir(this.dir());
    await ad.write(this.path(finalId), JSON.stringify(toDtcg(parsed.theme), null, 2) + "\n");
    this.entries = [...this.entries.filter((e) => e.id !== finalId), { id: finalId, data: parsed.theme }].sort((a, b) => a.id.localeCompare(b.id));
    this.publish();
    return finalId;
  }

  async remove(id: string): Promise<void> {
    const p = this.path(id);
    if (await this.app.vault.adapter.exists(p)) await this.app.vault.adapter.remove(p);
    this.entries = this.entries.filter((e) => e.id !== id);
    this.publish();
  }

  /** Bản nháp Tuỳ chỉnh màu CHƯA LƯU: vẫn áp lên dashboard `target` sau khi đóng hộp thoại để xem;
   *  mất khi Lưu, Bỏ, chọn Theme khác hoặc đóng Obsidian. Không ghi file. */
  draft: ThemeDraft | null = null;
  setDraft(d: ThemeDraft | null): void {
    this.draft = d;
    this.publish();
  }
  draftFor(target: string): ThemeDraft | null { return this.draft && this.draft.target === target ? this.draft : null; }
}

export let userThemes: UserThemeStore;
export const initUserThemes = (app: App, baseFolder: () => string): UserThemeStore => (userThemes = new UserThemeStore(app, baseFolder));

/** #19 — chuyển Theme lưu kiểu cũ thành file. Trả phần CHƯA có file (không chuyển được / ghi lỗi) để giữ lại: không mất dữ liệu. */
export async function migrateLegacyThemes<T extends { name: string; theme: { accent: string; surface: string } }>(store: UserThemeStore, saved: readonly T[]): Promise<T[]> {
  for (const { src, data } of legacyToConvert(saved, store.list().map((e) => e.data))) {
    try { await store.save(data); } catch (err) { console.warn(vt("[PieDashboard] chuyển Theme cũ lỗi"), src.name, err); }
  }
  const have = store.list().map((e) => e.data);
  return saved.filter((s) => legacyToUserTheme(s) === null || legacyToConvert([s], have).length > 0);
}
