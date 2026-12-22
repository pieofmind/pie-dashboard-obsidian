// #64 — trình sửa ô Kiểu dáng "Đường tham chiếu" (`config.refLines`): mỗi hàng Loại · Giá trị · Nhãn · Màu.
// Cùng khuôn hàng với renderPairItemsField (`.pd-pairitems` / `.pd-pa-row`, nút `.pd-navbtn`, "Thêm" `.pd-navg-add`).
import { setIcon } from "obsidian";
import type { WidgetField } from "../registry";
import { parseRefLines, REF_COLOR_LABEL, REF_KIND_LABEL, type RefColor, type RefKind, type RefLineCfg } from "../data/ref-lines";
import type { ItemFieldCtx } from "./widget-item-fields";
import { vt } from "../i18n";

const KIND_TEXT: Record<RefKind, string> = { ...REF_KIND_LABEL, const: vt("Hằng số / Mục tiêu") };

export function renderRefLinesField(container: HTMLElement, f: WidgetField, ctx: ItemFieldCtx): void {
  const { cfg } = ctx;
  container.createDiv({ cls: "pd-config-section-label", text: f.label });
  container.createDiv({ cls: "pd-config-hint", text: vt("Tính trên Chỉ số đầu, theo dữ liệu đang lọc. Mục tiêu để trống giá trị thì lấy ngưỡng Tốt của Chỉ số.") });
  const host = container.createDiv({ cls: "pd-pairitems pd-pa-cols-4" });
  const read = (): RefLineCfg[] => parseRefLines(cfg[f.key]);
  const write = (rows: RefLineCfg[]) => {
    cfg[f.key] = rows;
  };
  const patch = (i: number, p: Partial<RefLineCfg>) => write(read().map((r, k) => (k === i ? dropEmpty({ ...r, ...p }) : r)));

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

  const paint = () => {
    host.empty();
    const rows = read();
    if (!rows.length) host.createDiv({ cls: "pd-config-hint", text: vt("Chưa có đường nào.") });
    rows.forEach((row, i) => {
      const rowEl = host.createDiv({ cls: "pd-pa-row" });
      select(cell(rowEl, vt("Loại")), KIND_TEXT, row.kind, (v) => {
        patch(i, { kind: v as RefKind, ...(v === "const" ? {} : { value: undefined }) });
        paint();
      });
      const num = cell(rowEl, vt("Giá trị")).createEl("input", { cls: "pd-pa-in", attr: { type: "number", placeholder: row.kind === "const" ? vt("Ngưỡng Tốt") : vt("Tự tính") } });
      num.value = row.value === undefined ? "" : String(row.value);
      num.disabled = row.kind !== "const";
      num.addEventListener("input", () => patch(i, { value: num.value.trim() === "" ? undefined : Number(num.value) }));
      const lbl = cell(rowEl, vt("Nhãn")).createEl("input", { cls: "pd-pa-in", attr: { type: "text", placeholder: REF_KIND_LABEL[row.kind] } });
      lbl.value = row.label ?? "";
      lbl.addEventListener("input", () => patch(i, { label: lbl.value }));
      select(cell(rowEl, vt("Màu")), REF_COLOR_LABEL, row.color ?? "neutral", (v) => patch(i, { color: v as RefColor }));
      const tools = rowEl.createDiv({ cls: "pd-pa-tools" });
      const del = tools.createDiv({ cls: "pd-navbtn is-danger", attr: { "aria-label": vt("Xoá đường"), role: "button" } });
      setIcon(del, "x");
      del.onclick = () => {
        write(read().filter((_, k) => k !== i));
        paint();
      };
    });
    const add = host.createDiv({ cls: "pd-navg-add", attr: { role: "button" } });
    setIcon(add.createSpan(), "plus");
    add.createSpan({ text: vt("Thêm đường") });
    add.onclick = () => {
      write([...read(), { kind: "average" }]);
      paint();
    };
  };
  paint();
}

/** Bỏ khoá rỗng (nhãn trống, giá trị không phải số, màu mặc định) để config lưu gọn. */
function dropEmpty(r: RefLineCfg): RefLineCfg {
  const out: RefLineCfg = { kind: r.kind };
  if (typeof r.value === "number" && Number.isFinite(r.value)) out.value = r.value;
  if (r.label?.trim()) out.label = r.label.trim();
  if (r.color === "status") out.color = r.color;
  return out;
}
