// #18 — bảng sửa từng Vai trò của một Theme (trong hộp thoại Quản lý Theme). Bản nháp áp lên dashboard ngay
// (qua onPreview), không ghi gì cho tới khi bấm Lưu; Huỷ trả lại. Không phải modal riêng: chỉ vẽ vào `host`.
import { Notice, Setting } from "obsidian";
import { cleanThemeName, mixHex, normHex, type ThemeVariantMode, type UserThemeData, type UserVariant } from "../theme-file";
import type { RoleKey, ThemeDef } from "../theme-roles";
import { DRAFT_ID } from "../theme-store";
import { vt } from "../i18n";

const GROUPS: Array<[string, Array<[RoleKey, string]>]> = [
  [vt("Nền · chữ"), [["bg", vt("Nền")], ["card", vt("Mặt thẻ")], ["line", vt("Viền")], ["text", vt("Chữ chính")], ["muted", vt("Chữ phụ")], ["faint", vt("Chữ mờ")]]],
  [vt("Nhấn"), [["accent", vt("Nhấn")]]],
  [vt("Thang dữ liệu"), [["t1", vt("Bậc 1 (đậm)")], ["t2", vt("Bậc 2")], ["t3", vt("Bậc 3")], ["t4", vt("Bậc 4")], ["t5", vt("Bậc 5 (nhạt)")]]],
  [vt("Trạng thái"), [["over", vt("Vượt")], ["ok", vt("Tốt")], ["warn", vt("Cảnh báo")], ["bad", vt("Xấu")]]],
  [vt("Phân loại"), [["c1", vt("Loại 1")], ["c2", vt("Loại 2")], ["c3", vt("Loại 3")], ["c4", vt("Loại 4")], ["c5", vt("Khác (xám)")]]],
];
const SCALE_PCT = [100, 72, 50, 32, 16];
const SCALE_KEYS = ["t1", "t2", "t3", "t4", "t5"] as const;
const MODE_NAME: Record<ThemeVariantMode, string> = { light: vt("Sáng"), dark: vt("Tối") };

export interface EditorDeps {
  /** Điểm xuất phát (đã là hex thật — với Theo Obsidian là ảnh chụp màu hiện tại). */
  initial: UserThemeData;
  /** Có = đang sửa Theme của bạn này → hiện nút "Cập nhật". */
  editingId?: string;
  onPreview: (draft: ThemeDef | null) => void;
  onSave: (data: UserThemeData, editingId?: string) => Promise<void>;
  onCancel: () => void;
  /** Mode dashboard đang hiện: mở đúng bản đó để sửa thấy ngay. */
  initialMode?: ThemeVariantMode;
  /** Đổi tab Sáng/Tối: dashboard xem trước bản đó. */
  onMode?: (m: ThemeVariantMode) => void;
}

const clone = (d: UserThemeData): UserThemeData => JSON.parse(JSON.stringify(d)) as UserThemeData;
const toDef = (d: UserThemeData): ThemeDef => ({ id: DRAFT_ID, label: d.name, source: vt("Bản nháp"), variants: d.variants });
const generated = (v: UserVariant) => Object.fromEntries(SCALE_KEYS.map((k, i) => [k, SCALE_PCT[i] === 100 ? v.accent : mixHex(v.accent, v.card, SCALE_PCT[i])])) as Pick<UserVariant, "t1" | "t2" | "t3" | "t4" | "t5">;

export function renderThemeEditor(host: HTMLElement, deps: EditorDeps): void {
  const draft = clone(deps.initial);
  const modes = (["light", "dark"] as const).filter((m) => draft.variants[m]);
  let mode: ThemeVariantMode = deps.initialMode && modes.includes(deps.initialMode) ? deps.initialMode : modes.includes("dark") ? "dark" : modes[0];
  const preview = () => deps.onPreview(toDef(draft));

  const render = () => {
    host.empty();
    const v = draft.variants[mode]!;
    host.createDiv({ cls: "pd-tm-lbl", text: deps.editingId ? vt("Sửa Theme của bạn") : vt("Tuỳ chỉnh màu — Theme mới") });

    new Setting(host).setName(vt("Tên Theme")).addText((t) => t.setValue(draft.name).onChange((s) => (draft.name = s)));
    if (modes.length > 1) {
      const seg = host.createDiv({ cls: "pd-te-modes" });
      modes.forEach((m) => {
        const b = seg.createEl("button", { cls: "pd-te-mode" + (m === mode ? " is-on" : ""), text: MODE_NAME[m] });
        b.onclick = () => { mode = m; deps.onMode?.(m); render(); };
      });
    } else host.createDiv({ cls: "pd-ap-hint", text: vt("Chỉ có bản {v0} — Chế độ khoá theo Theme.", { v0: MODE_NAME[mode].toLowerCase() }) });

    const autoScale = !v.t1;
    new Setting(host).setName(vt("Thang dữ liệu tự sinh từ Nhấn")).addToggle((t) =>
      t.setValue(autoScale).onChange((on) => {
        if (on) SCALE_KEYS.forEach((k) => delete v[k]);
        else Object.assign(v, generated(v));
        preview();
        render();
      })
    );

    GROUPS.forEach(([title, rows]) => {
      const shown = rows.filter(([k]) => !(autoScale && SCALE_KEYS.includes(k as (typeof SCALE_KEYS)[number])));
      if (!shown.length) return;
      host.createDiv({ cls: "pd-tm-lbl", text: title });
      shown.forEach(([k, label]) => {
        const row = host.createDiv({ cls: "pd-te-row" });
        row.createSpan({ cls: "pd-te-lbl", text: label });
        const pick = row.createEl("input", { type: "color", cls: "pd-te-pick" });
        const hex = row.createEl("input", { type: "text", cls: "pd-te-hex", attr: { spellcheck: "false", maxlength: "9" } });
        const cur = (v as unknown as Record<string, string>)[k];
        pick.value = cur.slice(0, 7);
        hex.value = cur;
        const set = (raw: string) => {
          const h = normHex(raw);
          hex.toggleClass("is-bad", !h);
          if (!h) return;
          (v as unknown as Record<string, string>)[k] = h;
          pick.value = h.slice(0, 7);
          // Nhấn đổi mà Thang đang tự sinh thì không cần làm gì: Pie sinh lại lúc áp.
          preview();
        };
        pick.oninput = () => { hex.value = pick.value; set(pick.value); };
        hex.onchange = () => set(hex.value);
      });
    });

    const foot = host.createDiv({ cls: "pd-te-foot" });
    const save = async (id?: string) => {
      const name = cleanThemeName(draft.name);
      if (!name) return void new Notice(vt("Đặt tên cho Theme trước khi lưu."));
      const data: UserThemeData = { name, variants: draft.variants };
      try { await deps.onSave(data, id); } catch (err) { new Notice(vt("Không lưu được Theme: {message}", { message: (err as Error).message })); }
    };
    new Setting(foot)
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(() => { deps.onPreview(null); deps.onCancel(); }))
      .addButton((b) => b.setButtonText(vt("Lưu thành Theme mới")).setCta().onClick(() => void save()));
    if (deps.editingId) new Setting(foot).addButton((b) => b.setButtonText(vt("Cập nhật Theme này")).onClick(() => void save(deps.editingId)));
  };
  preview();
  render();
}
