// #20 — màn Nhập design system trong hộp thoại Quản lý Theme: dán/chọn file → Gán vai trò + xem trước → lưu.
// Chỉ vẽ vào `host` (không phải modal riêng). Logic bóc/đoán nằm ở theme-import.ts (hàm thuần).
import { Notice, Setting } from "obsidian";
import { buildImportedTheme, guessRoles, missingRequired, parseTokens, REQUIRED, type RoleMapping, type Token } from "../theme-import";
import type { UserThemeData } from "../theme-file";
import type { RoleKey } from "../theme-roles";
import { vt } from "../i18n";

const MAX_FILE = 1_000_000;
const ROWS: Array<[RoleKey, string]> = [
  ["accent", vt("Nhấn")], ["bg", vt("Nền")], ["card", vt("Mặt thẻ")], ["text", vt("Chữ")], ["muted", vt("Chữ phụ")], ["faint", vt("Chữ mờ")], ["line", vt("Viền")],
  ["t1", vt("Thang 1 (đậm)")], ["t2", vt("Thang 2")], ["t3", vt("Thang 3")], ["t4", vt("Thang 4")], ["t5", vt("Thang 5 (nhạt)")],
  ["over", vt("Vượt")], ["ok", vt("Tốt")], ["warn", vt("Cảnh báo")], ["bad", vt("Xấu")],
  ["c1", vt("Loại 1")], ["c2", vt("Loại 2")], ["c3", vt("Loại 3")], ["c4", vt("Loại 4")], ["c5", vt("Khác")],
];
const REQ = new Set<RoleKey>(REQUIRED.map(([k]) => k));

export interface ImportDeps {
  onSave: (data: UserThemeData) => Promise<void>;
  onCancel: () => void;
}

export function renderThemeImport(host: HTMLElement, deps: ImportDeps): void {
  let text = "";
  let name = "";
  let tokens: Token[] = [];
  let map: RoleMapping = {};
  let step: 1 | 2 = 1;
  let err = "";

  const render = () => {
    host.empty();
    host.createDiv({ cls: "pd-tm-lbl", text: vt("Nhập design system") });
    return step === 1 ? step1() : step2();
  };

  const step1 = () => {
    host.createDiv({ cls: "pd-ap-hint", text: vt("Dán file token JSON (chuẩn DTCG) hoặc chọn file. Chỉ có DESIGN.md? Xem docs/design-system-import/README.md để nhờ AI agent đổi sang JSON.") });
    const ta = host.createEl("textarea", { cls: "pd-ti-text", attr: { rows: "10", placeholder: '{ "color": { "background": { "$value": "#F6F4EF" }, … } }', spellcheck: "false" } });
    ta.value = text;
    ta.oninput = () => (text = ta.value);
    const file = host.createEl("input", { type: "file", attr: { accept: ".json,application/json" } });
    file.onchange = async () => {
      const f = file.files?.[0];
      if (!f) return;
      if (f.size > MAX_FILE) { err = vt("File quá lớn (tối đa 1 MB)."); return render(); }
      text = await f.text();
      if (!name) name = f.name.replace(/\.(tokens\.)?json$/i, "");
      render();
    };
    new Setting(host).setName(vt("Tên Theme")).addText((t) => t.setValue(name).onChange((v) => (name = v)));
    if (err) host.createDiv({ cls: "pd-ti-err", text: err });
    new Setting(host)
      .addButton((b) => b.setButtonText(vt("Huỷ")).onClick(deps.onCancel))
      .addButton((b) => b.setButtonText(vt("Phân tích")).setCta().onClick(() => {
        const r = parseTokens(text);
        if (r.error) { err = r.error; return render(); }
        tokens = r.tokens; map = guessRoles(tokens); err = ""; step = 2; render();
      }));
  };

  const step2 = () => {
    host.createDiv({ cls: "pd-ap-hint", text: vt("Tìm thấy {length} màu. Chọn token cho từng vai trò — bỏ trống thì Pie tự bù. Mode tự khoá theo màu Nền.", { length: tokens.length }) });
    const preview = host.createDiv({ cls: "pd-ti-preview" });
    const status = host.createDiv({ cls: "pd-ti-err" });
    const save = { btn: null as HTMLButtonElement | null };
    const refresh = () => {
      const miss = missingRequired(map);
      const r = buildImportedTheme(name || "x", tokens, map);
      preview.empty();
      if (r.ok) {
        const v = Object.values(r.theme.variants)[0];
        (["bg", "card", "line", "text", "accent", "t1", "t2", "t3", "t4", "t5", "over", "ok", "warn", "bad", "c1", "c2", "c3", "c4", "c5"] as const).forEach((k) => {
          const hex = (v as unknown as Record<string, string | undefined>)[k];
          if (hex) preview.createSpan({ cls: "pd-tm-sw", attr: { title: k } }).style.background = hex;
        });
      }
      status.setText(miss.length ? vt("Còn thiếu vai trò bắt buộc: {v0}.", { v0: miss.join(", ") }) : "");
      if (save.btn) save.btn.disabled = !r.ok;
    };
    ROWS.forEach(([k, label]) => {
      const row = host.createDiv({ cls: "pd-te-row" });
      row.createSpan({ cls: "pd-te-lbl", text: label + (REQ.has(k) ? " *" : "") });
      const dot = row.createSpan({ cls: "pd-tm-sw" });
      const sel = row.createEl("select", { cls: "dropdown" });
      sel.createEl("option", { value: "", text: REQ.has(k) ? vt("— chọn —") : vt("— Pie tự bù —") });
      tokens.forEach((t) => sel.createEl("option", { value: t.path, text: `${t.path}  ${t.hex}` }));
      const paint = () => (dot.style.background = tokens.find((t) => t.path === map[k])?.hex ?? "transparent");
      sel.value = map[k] ?? "";
      paint();
      sel.onchange = () => { if (sel.value) map = { ...map, [k]: sel.value }; else { const { [k]: _drop, ...rest } = map; map = rest; } paint(); refresh(); };
    });
    new Setting(host)
      .addButton((b) => b.setButtonText(vt("Quay lại")).onClick(() => { step = 1; render(); }))
      .addButton((b) => {
        b.setButtonText(vt("Lưu thành Theme của bạn")).setCta().onClick(async () => {
          const r = buildImportedTheme(name, tokens, map);
          if (!r.ok) return void new Notice(r.error);
          try { await deps.onSave(r.theme); } catch (e) { new Notice(vt("Không lưu được Theme: {message}", { message: (e as Error).message })); }
        });
        save.btn = b.buttonEl;
      });
    refresh();
  };

  render();
}
