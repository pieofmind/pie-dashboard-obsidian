// #65 — trình sửa "Định dạng có điều kiện": mỗi hàng (Field) · Điều kiện · Giá trị · Màu. Màu chỉ là 4 mức Trạng thái
// (Vai trò, ADR-0011), không có ô màu tự do. Cùng khuôn hàng với ref-lines-field (`.pd-pairitems` / `.pd-pa-row`,
// nút `.pd-navbtn`, "Thêm" `.pd-navg-add`). Dùng ở ô Kiểu dáng của widget (có cột Field) và màn Sửa schema (Field là chủ).
import { setIcon } from "obsidian";
import type { WidgetField } from "../registry";
import { COND_COLOR_LABEL, COND_COLORS, COND_OP_LABEL, parseCondRules, type CondOp, type CondRule } from "../data/cond-format";
import type { StatusLevel } from "../data/status-scale";
import { vt } from "../i18n";

const NO_VALUE = new Set<CondOp>(["empty", "scale"]);
const NUM_OPS = new Set<CondOp>(["gt", "gte", "lt", "lte"]);

/** Bộ sửa danh sách quy tắc. `fields` có = quy tắc của widget (cột Field); không = quy tắc trên một Field. */
export function renderCondRulesEditor(host: HTMLElement, rules: CondRule[], write: (rules: CondRule[]) => void, fields?: string[]): void {
  host.addClass("pd-pairitems");
  host.style.setProperty("--pd-pa-cols", fields ? "4" : "3");
  let rows = rules;
  const save = (next: CondRule[]) => {
    rows = next;
    write(next);
  };
  const cell = (row: HTMLElement, label: string) => {
    const c = row.createDiv({ cls: "pd-pa-cell" });
    c.createSpan({ cls: "pd-pa-cell-lbl", text: label });
    return c;
  };
  const select = (c: HTMLElement, opts: Record<string, string>, value: string, on: (v: string) => void) => {
    const s = c.createEl("select", { cls: "pd-pa-in dropdown" });
    for (const [v, t] of Object.entries(opts)) s.createEl("option", { text: t, attr: { value: v } });
    s.value = value;
    s.addEventListener("change", () => on(s.value));
  };
  // Hàng đang gõ dở có thể chưa hợp lệ (vd ô Giá trị trống) — giữ nguyên trong bộ sửa, chỉ phần hợp lệ được đọc khi vẽ.
  const patch = (i: number, p: Partial<CondRule>, repaint = false) => {
    save(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
    if (repaint) paint();
  };

  const paint = () => {
    host.empty();
    if (!rows.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có quy tắc nào.") });
    rows.forEach((row, i) => {
      const rowEl = host.createDiv({ cls: "pd-pa-row" });
      if (fields) select(cell(rowEl, "Field"), Object.fromEntries([...new Set([row.prop ?? "", ...fields])].filter(Boolean).map((k) => [k, k])), row.prop ?? "", (v) => patch(i, { prop: v }));
      select(cell(rowEl, vt("Điều kiện")), COND_OP_LABEL, row.op, (v) => {
        const op = v as CondOp;
        patch(i, { op, ...(NO_VALUE.has(op) ? { value: undefined } : {}), ...(op === "scale" ? { color: undefined } : { color: row.color ?? "bad" }) }, true);
      });
      const num = NUM_OPS.has(row.op);
      const val = cell(rowEl, vt("Giá trị")).createEl("input", { cls: "pd-pa-in", attr: { type: num ? "number" : "text", placeholder: NO_VALUE.has(row.op) ? "—" : num ? "0" : vt("chữ cần tìm") } });
      val.value = row.value === undefined ? "" : String(row.value);
      val.disabled = NO_VALUE.has(row.op);
      val.addEventListener("input", () => patch(i, { value: val.value.trim() === "" ? undefined : num ? Number(val.value) : val.value }));
      if (row.op === "scale") cell(rowEl, vt("Màu")).createSpan({ cls: "pd-config-hint", text: vt("Thang dữ liệu") });
      else select(cell(rowEl, vt("Màu")), Object.fromEntries(COND_COLORS.map((c) => [c, COND_COLOR_LABEL[c]])), row.color ?? "bad", (v) => patch(i, { color: v as StatusLevel }));
      const tools = rowEl.createDiv({ cls: "pd-pa-tools" });
      const del = tools.createDiv({ cls: "pd-navbtn is-danger", attr: { "aria-label": vt("Xoá quy tắc"), role: "button" } });
      setIcon(del, "x");
      del.onclick = () => {
        save(rows.filter((_, k) => k !== i));
        paint();
      };
    });
    const add = host.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: vt("Thêm quy tắc") });
    add.onclick = () => {
      save([...rows, { ...(fields ? { prop: rows[rows.length - 1]?.prop ?? fields[0] ?? "" } : {}), op: "lt", value: 0, color: "bad" }]);
      paint();
    };
  };
  paint();
}

/** Ô Kiểu dáng `condRules` của widget: quy tắc theo Field, ghi đè quy tắc khai trên Field của Entity. */
export function renderCondRulesField(container: HTMLElement, f: WidgetField, ctx: { cfg: Record<string, unknown>; suggestFieldKeys: () => Set<string> }): void {
  const { cfg } = ctx;
  container.createDiv({ cls: "pd-config-section-label", text: f.label });
  container.createDiv({ cls: "pd-config-hint", text: vt("Quy tắc ở đây thay quy tắc khai trên Field cùng tên (Sửa schema). Quy tắc đầu tiên khớp được tô; màu theo Theme.") });
  const raw = Array.isArray(cfg[f.key]) ? (cfg[f.key] as CondRule[]) : parseCondRules(cfg[f.key], true);
  renderCondRulesEditor(container.createDiv(), raw, (rules) => (cfg[f.key] = rules), [...ctx.suggestFieldKeys()].sort());
}
